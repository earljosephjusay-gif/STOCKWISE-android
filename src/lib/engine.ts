import { and, asc, eq, gt, gte, inArray, sql } from "drizzle-orm";
import { getOfflineDatabase } from "@/db/offline";
import * as s from "@/db/schema";
import { AppError, type Shortage } from "./errors";
import {
  COST4,
  MONEY,
  QTY,
  costOf,
  costPerBase,
  divRound,
  formatFixed,
  lineMoney,
  lineMoneyFromCost4,
  parseFixed,
  pow10,
  toBase,
  trimZeros,
  UC,
  weightedAverage,
} from "./fixed";
import { businessToday } from "./settings";
import { unitFactor } from "./units";

/**
 * STOCKWISE inventory engine.
 *
 * Rules enforced here (not in the UI):
 *  - Every stock change goes through changeStock(), which writes an inventory movement.
 *  - Every operation runs inside ONE database transaction (all-or-nothing).
 *  - Stock can never go below zero (guarded in SQL and by a CHECK constraint).
 *  - Costing = weighted average cost (per base unit). FEFO only decides WHICH BATCH is reduced.
 */

type OfflineDb = Awaited<ReturnType<typeof getOfflineDatabase>>["db"];
export type Tx = Parameters<Parameters<OfflineDb["transaction"]>[0]>[0];
export type Product = typeof s.products.$inferSelect;

const f3 = (v: string) => parseFixed(v, QTY);
const str3 = (v: bigint) => formatFixed(v, QTY);
const money = (v: bigint) => formatFixed(v, MONEY);

export function productLabel(p: { name: string; brand: string | null; variant: string | null }): string {
  return `${p.name}${p.brand ? ` – ${p.brand}` : ""}${p.variant ? ` (${p.variant})` : ""}`;
}

async function lockProducts(tx: Tx, ids: number[]): Promise<Map<number, Product>> {
  const uniq = [...new Set(ids)].sort((a, b) => a - b);
  const rows = await tx
    .select()
    .from(s.products)
    .where(inArray(s.products.id, uniq))
    .orderBy(asc(s.products.id))
    .for("update");
  const map = new Map(rows.map((r) => [r.id, r]));
  for (const id of uniq) if (!map.has(id)) throw new AppError(`Product #${id} does not exist`);
  return map;
}

type MoveMeta = { type: string; batchId?: number | null; refType: string; refId: number; reason?: string | null };

/** The ONLY function that changes products.stock. Writes the matching inventory movement. */
async function changeStock(tx: Tx, p: Product, delta: bigint, m: MoveMeta): Promise<void> {
  const d = str3(delta);
  const res = await tx
    .update(s.products)
    .set({ stock: sql`${s.products.stock} + ${d}::numeric`, updatedAt: new Date() })
    .where(and(eq(s.products.id, p.id), sql`${s.products.stock} + ${d}::numeric >= 0`))
    .returning({ stock: s.products.stock });
  if (!res.length) throw new AppError(`Stock of ${productLabel(p)} cannot go below zero`);
  const newQty = f3(res[0].stock);
  await tx.insert(s.inventoryMovements).values({
    productId: p.id,
    batchId: m.batchId ?? null,
    type: m.type,
    qtyChange: d,
    prevQty: str3(newQty - delta),
    newQty: str3(newQty),
    refType: m.refType,
    refId: m.refId,
    reason: m.reason ?? null,
  });
}

async function changeBatch(tx: Tx, batchId: number, delta: bigint): Promise<void> {
  const d = str3(delta);
  const res = await tx
    .update(s.batches)
    .set({ qtyRemaining: sql`${s.batches.qtyRemaining} + ${d}::numeric` })
    .where(
      and(
        eq(s.batches.id, batchId),
        sql`${s.batches.qtyRemaining} + ${d}::numeric >= 0`,
        sql`${s.batches.qtyRemaining} + ${d}::numeric <= ${s.batches.qtyReceived}`,
      ),
    )
    .returning({ id: s.batches.id });
  if (!res.length) throw new AppError(`Batch #${batchId} quantity would become invalid`);
}

type Chunk = { batchId: number | null; qty: bigint };

/** FEFO: take stock from the earliest-expiring batches first. Remainder (if any) comes from un-batched stock. */
async function deductBatches(
  tx: Tx,
  p: Product,
  qty: bigint,
  opts: { today: string; includeExpired: boolean },
): Promise<Chunk[]> {
  if (!p.trackExpiry) return [{ batchId: null, qty }];
  const unb = await tx.execute(
    sql`select (select stock from products where id = ${p.id}) - coalesce((select sum(qty_remaining) from batches where product_id = ${p.id}), 0) as unbatched`,
  );
  const unbatched = f3(String((unb.rows[0] as { unbatched: string }).unbatched));
  const cond = opts.includeExpired
    ? and(eq(s.batches.productId, p.id), gt(s.batches.qtyRemaining, "0"))
    : and(eq(s.batches.productId, p.id), gt(s.batches.qtyRemaining, "0"), gte(s.batches.expiryDate, opts.today));
  const rows = await tx.select().from(s.batches).where(cond).orderBy(asc(s.batches.expiryDate), asc(s.batches.id)).for("update");
  let left = qty;
  const chunks: Chunk[] = [];
  for (const b of rows) {
    if (left <= 0n) break;
    const avail = f3(b.qtyRemaining);
    const take = avail < left ? avail : left;
    await changeBatch(tx, b.id, -take);
    chunks.push({ batchId: b.id, qty: take });
    left -= take;
  }
  if (left > 0n) {
    if (left > unbatched) throw new AppError(`Not enough usable stock for ${productLabel(p)}`);
    chunks.push({ batchId: null, qty: left });
  }
  return chunks;
}

/**
 * Centralized inventory validation. Returns the list of shortages (empty = OK).
 * For expiry-tracked products, expired batches are NOT sellable stock.
 */
export async function validateInventory(
  tx: Tx,
  prods: Map<number, Product>,
  reqs: { productId: number; baseQty: bigint }[],
  today: string,
): Promise<Shortage[]> {
  const need = new Map<number, bigint>();
  for (const r of reqs) {
    if (r.baseQty <= 0n) throw new AppError("Quantities must be greater than zero");
    need.set(r.productId, (need.get(r.productId) ?? 0n) + r.baseQty);
  }
  const ids = [...need.keys()];
  const sums = await tx
    .select({
      productId: s.batches.productId,
      total: sql<string>`coalesce(sum(${s.batches.qtyRemaining}),0)`,
      fresh: sql<string>`coalesce(sum(case when ${s.batches.expiryDate} >= ${today} then ${s.batches.qtyRemaining} else 0 end),0)`,
    })
    .from(s.batches)
    .where(and(inArray(s.batches.productId, ids), gt(s.batches.qtyRemaining, "0")))
    .groupBy(s.batches.productId);
  const sumMap = new Map(sums.map((r) => [r.productId, r]));
  const shortages: Shortage[] = [];
  for (const [pid, required] of need) {
    const p = prods.get(pid);
    if (!p) throw new AppError(`Product #${pid} does not exist`);
    const stock = f3(p.stock);
    let available = stock;
    let note: string | undefined;
    if (p.trackExpiry) {
      const b = sumMap.get(pid);
      const total = b ? f3(b.total) : 0n;
      const fresh = b ? f3(b.fresh) : 0n;
      const unbatched = stock - total > 0n ? stock - total : 0n;
      available = fresh + unbatched;
      if (total > fresh) note = `${trimZeros(str3(total - fresh))} ${p.baseUnit} expired and cannot be sold`;
    }
    if (required > available) {
      shortages.push({
        productId: pid,
        name: productLabel(p),
        required: trimZeros(str3(required)),
        available: trimZeros(str3(available)),
        shortage: trimZeros(str3(required - available)),
        unit: p.baseUnit,
        note,
      });
    }
  }
  return shortages;
}

function checkExpiry(v: string | null, label: string, receivedOn: string): string {
  if (!v) throw new AppError(`${label} tracks expiry: enter an expiration date`);
  if (v < receivedOn) throw new AppError(`Expiration date for ${label} is before the purchase date`);
  return v;
}

// ---------------------------------------------------------------------------
// PURCHASES
// ---------------------------------------------------------------------------

export type PurchaseInput = {
  purchaseDate: string;
  supplierId: number | null;
  notes: string | null;
  lines: { productId: number; qty: string; unit: string; unitCost: string; expiryDate: string | null }[];
};

export async function createPurchase(input: PurchaseInput): Promise<{ id: number; total: string }> {
  const { db } = await getOfflineDatabase();
  return db.transaction(async (tx) => {
    if (input.supplierId) {
      const sup = await tx.select().from(s.suppliers).where(eq(s.suppliers.id, input.supplierId));
      if (!sup.length) throw new AppError("Supplier does not exist");
    }
    const prods = await lockProducts(tx, input.lines.map((l) => l.productId));
    const [purchase] = await tx
      .insert(s.purchases)
      .values({ purchaseDate: input.purchaseDate, supplierId: input.supplierId, notes: input.notes, total: "0" })
      .returning();
    // running state per product so repeated lines are costed correctly
    const run = new Map<number, { stock: bigint; avg: bigint }>();
    for (const p of prods.values()) run.set(p.id, { stock: f3(p.stock), avg: parseFixed(p.avgCost, UC) });
    let total = 0n;
    for (const l of input.lines) {
      const p = prods.get(l.productId)!;
      const label = productLabel(p);
      if (!p.active) throw new AppError(`${label} is inactive`);
      const factor = f3(unitFactor(p, l.unit));
      const qty3 = f3(l.qty);
      const baseQty = toBase(qty3, factor);
      if (baseQty <= 0n) throw new AppError(`Quantity for ${label} is too small to convert to ${p.baseUnit}`);
      const cost4 = parseFixed(l.unitCost, COST4);
      const lineTotal = lineMoneyFromCost4(qty3, cost4);
      const costBase = lineTotal === 0n ? 0n : costPerBase(lineTotal, baseQty);
      let batchId: number | null = null;
      let expiry: string | null = null;
      if (p.trackExpiry) {
        expiry = checkExpiry(l.expiryDate, label, input.purchaseDate);
        const [b] = await tx
          .insert(s.batches)
          .values({
            productId: p.id,
            purchaseId: purchase.id,
            qtyReceived: str3(baseQty),
            qtyRemaining: str3(baseQty),
            dateReceived: input.purchaseDate,
            expiryDate: expiry,
            unitCost: formatFixed(costBase, UC),
          })
          .returning({ id: s.batches.id });
        batchId = b.id;
      }
      const st = run.get(p.id)!;
      const newAvg = weightedAverage(st.stock, st.avg, baseQty, costBase);
      st.stock += baseQty;
      st.avg = newAvg;
      await changeStock(tx, p, baseQty, {
        type: "purchase",
        batchId,
        refType: "purchase",
        refId: purchase.id,
        reason: `Purchased ${trimZeros(l.qty)} ${l.unit}`,
      });
      // reference cost per purchase unit = cost per base x purchase factor
      const refCost4 = divRound(costBase * f3(p.purchaseFactor), pow10(UC + QTY - COST4));
      await tx
        .update(s.products)
        .set({ avgCost: formatFixed(newAvg, UC), purchaseCost: formatFixed(refCost4, COST4) })
        .where(eq(s.products.id, p.id));
      await tx.insert(s.purchaseItems).values({
        purchaseId: purchase.id,
        productId: p.id,
        qtyEntered: str3(qty3),
        unitEntered: l.unit,
        baseQty: str3(baseQty),
        unitCostEntered: formatFixed(cost4, COST4),
        lineTotal: money(lineTotal),
        unitCostBase: formatFixed(costBase, UC),
        expiryDate: expiry,
        batchId,
      });
      total += lineTotal;
    }
    await tx.update(s.purchases).set({ total: money(total) }).where(eq(s.purchases.id, purchase.id));
    return { id: purchase.id, total: money(total) };
  });
}

/** Reverses a purchase (traceable correction). Refused if its stock has already been used. */
export async function voidPurchase(id: number, reason: string): Promise<void> {
  const { db } = await getOfflineDatabase();
  await db.transaction(async (tx) => {
    const [pu] = await tx.select().from(s.purchases).where(eq(s.purchases.id, id)).for("update");
    if (!pu) throw new AppError("Purchase not found");
    if (pu.status !== "confirmed") throw new AppError("Purchase is already voided");
    const items = await tx.select().from(s.purchaseItems).where(eq(s.purchaseItems.purchaseId, id)).orderBy(asc(s.purchaseItems.id));
    const prods = await lockProducts(tx, items.map((i) => i.productId));
    for (const it of items) {
      const p = prods.get(it.productId)!;
      const base = f3(it.baseQty);
      if (it.batchId) {
        const [b] = await tx.select().from(s.batches).where(eq(s.batches.id, it.batchId)).for("update");
        if (!b || f3(b.qtyRemaining) !== f3(b.qtyReceived)) {
          throw new AppError(`Cannot void: part of the ${productLabel(p)} batch has already been sold, wasted or adjusted. Record a stock adjustment instead.`);
        }
        await changeBatch(tx, b.id, -base);
      }
      await changeStock(tx, p, -base, { type: "purchase_void", batchId: it.batchId, refType: "purchase", refId: id, reason });
    }
    await tx.update(s.purchases).set({ status: "voided", voidReason: reason, voidedAt: new Date() }).where(eq(s.purchases.id, id));
  });
}

// ---------------------------------------------------------------------------
// SALES
// ---------------------------------------------------------------------------

export type SaleInput = {
  saleDate: string;
  notes: string | null;
  lines: { productId: number; qty: string; unit: string; price: string; discount: string }[];
};

export async function createSale(input: SaleInput): Promise<{ id: number; total: string; cogs: string }> {
  const today = await businessToday();
  const { db } = await getOfflineDatabase();
  return db.transaction(async (tx) => {
    const prods = await lockProducts(tx, input.lines.map((l) => l.productId));
    const prepared = input.lines.map((l) => {
      const p = prods.get(l.productId)!;
      const label = productLabel(p);
      if (!p.active) throw new AppError(`${label} is inactive and cannot be sold`);
      if (p.isSupply) throw new AppError(`${label} is a store supply and cannot be sold`);
      const qty3 = f3(l.qty);
      const baseQty = toBase(qty3, f3(unitFactor(p, l.unit)));
      if (baseQty <= 0n) throw new AppError(`Quantity for ${label} is too small to convert to ${p.baseUnit}`);
      const price2 = parseFixed(l.price, MONEY);
      const disc2 = parseFixed(l.discount, MONEY);
      const gross = lineMoney(qty3, price2);
      if (disc2 > gross) throw new AppError(`Discount is larger than the line amount for ${label}`);
      return { l, p, qty3, baseQty, price2, disc2, lineTotal: gross - disc2 };
    });
    // Centralized validation: reject the WHOLE sale before anything is deducted.
    const shortages = await validateInventory(tx, prods, prepared.map((x) => ({ productId: x.p.id, baseQty: x.baseQty })), today);
    if (shortages.length) throw new AppError("Sale cannot be completed: insufficient stock", shortages);

    const [sale] = await tx.insert(s.sales).values({ saleDate: input.saleDate, notes: input.notes }).returning();
    let total = 0n;
    let disc = 0n;
    let cogsTotal = 0n;
    for (const x of prepared) {
      const avg = parseFixed(x.p.avgCost, UC);
      const cogs = costOf(x.baseQty, avg);
      const [item] = await tx
        .insert(s.saleItems)
        .values({
          saleId: sale.id,
          productId: x.p.id,
          qtyEntered: str3(x.qty3),
          unitEntered: x.l.unit,
          baseQty: str3(x.baseQty),
          unitPrice: money(x.price2),
          discount: money(x.disc2),
          lineTotal: money(x.lineTotal),
          unitCostBase: formatFixed(avg, UC),
          cogs: money(cogs),
        })
        .returning({ id: s.saleItems.id });
      const chunks = await deductBatches(tx, x.p, x.baseQty, { today, includeExpired: false });
      for (const c of chunks) {
        if (c.batchId) await tx.insert(s.batchAllocations).values({ saleItemId: item.id, batchId: c.batchId, baseQty: str3(c.qty) });
        await changeStock(tx, x.p, -c.qty, { type: "sale", batchId: c.batchId, refType: "sale", refId: sale.id, reason: `Sold ${trimZeros(x.l.qty)} ${x.l.unit}` });
      }
      total += x.lineTotal;
      disc += x.disc2;
      cogsTotal += cogs;
    }
    await tx.update(s.sales).set({ total: money(total), discountTotal: money(disc), cogs: money(cogsTotal) }).where(eq(s.sales.id, sale.id));
    return { id: sale.id, total: money(total), cogs: money(cogsTotal) };
  });
}

/** Reverses a completed sale and restores stock to the batches it came from. */
export async function voidSale(id: number, reason: string): Promise<void> {
  const { db } = await getOfflineDatabase();
  await db.transaction(async (tx) => {
    const [sale] = await tx.select().from(s.sales).where(eq(s.sales.id, id)).for("update");
    if (!sale) throw new AppError("Sale not found");
    if (sale.status !== "completed") throw new AppError("Sale is already voided");
    const ret = await tx.select({ id: s.saleReturns.id }).from(s.saleReturns).where(eq(s.saleReturns.saleId, id)).limit(1);
    if (ret.length) throw new AppError("This sale has returns recorded and cannot be voided");
    const items = await tx.select().from(s.saleItems).where(eq(s.saleItems.saleId, id)).orderBy(asc(s.saleItems.id));
    const prods = await lockProducts(tx, items.map((i) => i.productId));
    for (const it of items) {
      const p = prods.get(it.productId)!;
      const allocs = await tx.select().from(s.batchAllocations).where(eq(s.batchAllocations.saleItemId, it.id)).orderBy(asc(s.batchAllocations.id));
      let allocated = 0n;
      for (const a of allocs) {
        const q = f3(a.baseQty);
        allocated += q;
        await changeBatch(tx, a.batchId, q);
        await changeStock(tx, p, q, { type: "sale_void", batchId: a.batchId, refType: "sale", refId: id, reason });
      }
      const rest = f3(it.baseQty) - allocated;
      if (rest > 0n) await changeStock(tx, p, rest, { type: "sale_void", refType: "sale", refId: id, reason });
    }
    await tx.update(s.sales).set({ status: "voided", voidReason: reason, voidedAt: new Date() }).where(eq(s.sales.id, id));
  });
}

export type ReturnInput = { saleItemId: number; qty: string; unit: string; resalable: boolean; reason: string; returnDate: string };

export async function createReturn(input: ReturnInput): Promise<{ id: number; refund: string }> {
  const { db } = await getOfflineDatabase();
  return db.transaction(async (tx) => {
    const [item] = await tx.select().from(s.saleItems).where(eq(s.saleItems.id, input.saleItemId)).for("update");
    if (!item) throw new AppError("Sale line not found");
    const [sale] = await tx.select().from(s.sales).where(eq(s.sales.id, item.saleId));
    if (sale.status !== "completed") throw new AppError("Returns can only be recorded for completed sales");
    const prods = await lockProducts(tx, [item.productId]);
    const p = prods.get(item.productId)!;
    const baseQty = toBase(f3(input.qty), f3(unitFactor(p, input.unit)));
    if (baseQty <= 0n) throw new AppError("Return quantity is too small");
    const sold = f3(item.baseQty);
    const already = f3(item.returnedBaseQty);
    const remaining = sold - already;
    if (baseQty > remaining) {
      throw new AppError(`Cannot return more than was sold: only ${trimZeros(str3(remaining))} ${p.baseUnit} of this line can still be returned`);
    }
    const prev = await tx.select().from(s.saleReturns).where(eq(s.saleReturns.saleItemId, item.id));
    const refundedSoFar = prev.reduce((a, r) => a + parseFixed(r.refund, MONEY), 0n);
    const cogsSoFar = prev.reduce((a, r) => a + parseFixed(r.cogsReversed, MONEY), 0n);
    const lineTotal = parseFixed(item.lineTotal, MONEY);
    const final = baseQty === remaining;
    // the last return of a line takes the remainder so no cents are lost to rounding
    const refund = final ? lineTotal - refundedSoFar : divRound(lineTotal * baseQty, sold);
    const resalableAlready = prev.filter((r) => r.resalable).reduce((a, r) => a + f3(r.baseQty), 0n);
    const lineCogs = parseFixed(item.cogs, MONEY);
    const cogsRev = input.resalable
      ? final && resalableAlready + baseQty === sold
        ? lineCogs - cogsSoFar
        : divRound(lineCogs * baseQty, sold)
      : 0n;
    const [ret] = await tx
      .insert(s.saleReturns)
      .values({
        saleId: item.saleId,
        saleItemId: item.id,
        productId: p.id,
        baseQty: str3(baseQty),
        resalable: input.resalable,
        refund: money(refund),
        cogsReversed: money(cogsRev),
        reason: input.reason,
        returnDate: input.returnDate,
      })
      .returning({ id: s.saleReturns.id });
    if (input.resalable) {
      const allocs = await tx.select().from(s.batchAllocations).where(eq(s.batchAllocations.saleItemId, item.id)).orderBy(asc(s.batchAllocations.id)).for("update");
      let left = baseQty;
      for (const a of allocs) {
        if (left <= 0n) break;
        const room = f3(a.baseQty) - f3(a.restoredQty);
        const q = room < left ? room : left;
        if (q <= 0n) continue;
        await changeBatch(tx, a.batchId, q);
        await tx.update(s.batchAllocations).set({ restoredQty: str3(f3(a.restoredQty) + q) }).where(eq(s.batchAllocations.id, a.id));
        await changeStock(tx, p, q, { type: "return_resalable", batchId: a.batchId, refType: "return", refId: ret.id, reason: input.reason });
        left -= q;
      }
      if (left > 0n) await changeStock(tx, p, left, { type: "return_resalable", refType: "return", refId: ret.id, reason: input.reason });
    } else {
      // damaged/unsuitable goods do not re-enter stock; traceable zero-quantity movement
      await changeStock(tx, p, 0n, { type: "return_damaged", refType: "return", refId: ret.id, reason: `${input.reason} (${trimZeros(str3(baseQty))} ${p.baseUnit} not restocked)` });
    }
    await tx.update(s.saleItems).set({ returnedBaseQty: str3(already + baseQty) }).where(eq(s.saleItems.id, item.id));
    return { id: ret.id, refund: money(refund) };
  });
}

// ---------------------------------------------------------------------------
// WASTE
// ---------------------------------------------------------------------------

export type WasteInput = {
  productId: number;
  qty: string;
  unit: string;
  reason: string;
  wasteDate: string;
  batchId: number | null;
  notes: string | null;
};

export async function recordWaste(input: WasteInput): Promise<{ ids: number[]; cost: string }> {
  const today = await businessToday();
  const { db } = await getOfflineDatabase();
  return db.transaction(async (tx) => {
    const prods = await lockProducts(tx, [input.productId]);
    const p = prods.get(input.productId)!;
    const label = productLabel(p);
    const baseQty = toBase(f3(input.qty), f3(unitFactor(p, input.unit)));
    if (baseQty <= 0n) throw new AppError("Quantity is too small");
    if (baseQty > f3(p.stock)) {
      throw new AppError(`Cannot record more waste than stock on hand for ${label} (on hand: ${trimZeros(p.stock)} ${p.baseUnit})`);
    }
    let chunks: Chunk[];
    if (input.batchId) {
      const [b] = await tx.select().from(s.batches).where(and(eq(s.batches.id, input.batchId), eq(s.batches.productId, p.id))).for("update");
      if (!b) throw new AppError("Selected batch does not belong to this product");
      if (f3(b.qtyRemaining) < baseQty) throw new AppError(`Batch #${b.id} only has ${trimZeros(b.qtyRemaining)} ${p.baseUnit} remaining`);
      await changeBatch(tx, b.id, -baseQty);
      chunks = [{ batchId: b.id, qty: baseQty }];
    } else {
      chunks = await deductBatches(tx, p, baseQty, { today, includeExpired: true });
    }
    const avg = parseFixed(p.avgCost, UC);
    let totalCost = 0n;
    const ids: number[] = [];
    for (const c of chunks) {
      const cost = costOf(c.qty, avg);
      const [w] = await tx
        .insert(s.wasteRecords)
        .values({ productId: p.id, batchId: c.batchId, baseQty: str3(c.qty), reason: input.reason, cost: money(cost), wasteDate: input.wasteDate, notes: input.notes })
        .returning({ id: s.wasteRecords.id });
      ids.push(w.id);
      await changeStock(tx, p, -c.qty, { type: "waste", batchId: c.batchId, refType: "waste", refId: w.id, reason: input.reason });
      totalCost += cost;
    }
    return { ids, cost: money(totalCost) };
  });
}

export async function voidWaste(id: number, reason: string): Promise<void> {
  const { db } = await getOfflineDatabase();
  await db.transaction(async (tx) => {
    const [w] = await tx.select().from(s.wasteRecords).where(eq(s.wasteRecords.id, id)).for("update");
    if (!w) throw new AppError("Waste record not found");
    if (w.status !== "active") throw new AppError("Waste record is already voided");
    const prods = await lockProducts(tx, [w.productId]);
    const p = prods.get(w.productId)!;
    const q = f3(w.baseQty);
    if (w.batchId) await changeBatch(tx, w.batchId, q);
    await changeStock(tx, p, q, { type: "waste_void", batchId: w.batchId, refType: "waste", refId: id, reason });
    await tx.update(s.wasteRecords).set({ status: "voided", voidReason: reason, voidedAt: new Date() }).where(eq(s.wasteRecords.id, id));
  });
}

// ---------------------------------------------------------------------------
// STOCK COUNT / ADJUSTMENT
// ---------------------------------------------------------------------------

export type CountInput = {
  reason: string;
  lines: { productId: number; countedQty: string; unit: string; expectedBase: string }[];
};

export async function applyStockCount(input: CountInput): Promise<{ adjusted: number; unchanged: number; groupRef: string }> {
  const today = await businessToday();
  const { db } = await getOfflineDatabase();
  return db.transaction(async (tx) => {
    const ids = input.lines.map((l) => l.productId);
    if (new Set(ids).size !== ids.length) throw new AppError("A product appears more than once in the count");
    const prods = await lockProducts(tx, ids);
    const groupRef = crypto.randomUUID();
    let adjusted = 0;
    let unchanged = 0;
    for (const l of input.lines) {
      const p = prods.get(l.productId)!;
      if (f3(l.expectedBase) !== f3(p.stock)) {
        throw new AppError(`Recorded stock of ${productLabel(p)} changed while you were counting (now ${trimZeros(p.stock)} ${p.baseUnit}). Reload the count and try again.`);
      }
      const counted = toBase(f3(l.countedQty), f3(unitFactor(p, l.unit)));
      const diff = counted - f3(p.stock);
      if (diff === 0n) {
        unchanged++;
        continue;
      }
      const [adj] = await tx
        .insert(s.stockAdjustments)
        .values({ groupRef, productId: p.id, previousQty: p.stock, countedQty: str3(counted), difference: str3(diff), reason: input.reason })
        .returning({ id: s.stockAdjustments.id });
      const chunks: Chunk[] = diff < 0n ? await deductBatches(tx, p, -diff, { today, includeExpired: true }) : [{ batchId: null, qty: diff }];
      for (const c of chunks) {
        await changeStock(tx, p, diff < 0n ? -c.qty : c.qty, { type: "adjustment", batchId: c.batchId, refType: "adjustment", refId: adj.id, reason: input.reason });
      }
      adjusted++;
    }
    return { adjusted, unchanged, groupRef };
  });
}

// ---------------------------------------------------------------------------
// EXPENSES
// ---------------------------------------------------------------------------

export async function createExpense(input: { category: string; amount: string; expenseDate: string; description: string; notes: string | null }) {
  const { db } = await getOfflineDatabase();
  const [e] = await db
    .insert(s.expenses)
    .values({ category: input.category, amount: money(parseFixed(input.amount, MONEY)), expenseDate: input.expenseDate, description: input.description, notes: input.notes })
    .returning({ id: s.expenses.id });
  return e;
}

export async function voidExpense(id: number, reason: string): Promise<void> {
  const { db } = await getOfflineDatabase();
  const r = await db
    .update(s.expenses)
    .set({ status: "voided", voidReason: reason, voidedAt: new Date() })
    .where(and(eq(s.expenses.id, id), eq(s.expenses.status, "active")))
    .returning({ id: s.expenses.id });
  if (!r.length) throw new AppError("Expense not found or already voided");
}
