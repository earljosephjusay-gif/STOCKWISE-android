/**
 * STOCKWISE acceptance tests (engine level).
 * Runs ONLY against a throw-away database whose name contains "stockwise_test".
 *   DATABASE_URL=postgresql://.../stockwise_test npx tsx scripts/acceptance.ts
 */
import { sql } from "drizzle-orm";
import { closeOfflineDatabase, getOfflineDatabase } from "../src/db/offline";
type TestDb = Awaited<ReturnType<typeof getOfflineDatabase>>["db"];
let db: TestDb;
import * as engine from "../src/lib/engine";
import * as catalog from "../src/lib/catalog";
import { exportBackup, restoreBackup } from "../src/lib/backup";
import { financialSummary } from "../src/lib/queries";
import { AppError } from "../src/lib/errors";
import { toCsv } from "../src/lib/csv";
import { countSchema, parseInput, productSchema, saleSchema } from "../src/lib/validation";
import { ensureSeed, resetSeedFlag, todayInTz } from "../src/lib/settings";


let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, extra = "") {
  if (cond) {
    passed++;
    console.log(`  ok   ${name}`);
  } else {
    failed++;
    console.log(`  FAIL ${name} ${extra}`);
  }
}
async function rejects(name: string, fn: () => Promise<unknown>, contains?: string) {
  try {
    await fn();
    check(name, false, "(did not throw)");
  } catch (e) {
    const msg = (e as Error).message;
    check(name, !contains || msg.includes(contains) || (e instanceof AppError && msg.toLowerCase().includes(contains.toLowerCase())), `(got: ${msg})`);
  }
}

const stockOf = async (id: number) => (await db.execute(sql`select stock::text as s from products where id = ${id}`)).rows[0].s as string;
const count = async (t: string) => Number((await db.execute(sql.raw(`select count(*)::int as n from ${t}`))).rows[0].n);

const base = {
  family: "count" as const,
  categoryId: null,
  brand: null,
  variant: null,
  sku: null,
  purchaseFactor: null,
  sellingFactor: null,
  purchaseCost: "0",
  sellingPrice: "0",
  minStock: "0",
  trackExpiry: false,
  isSupply: false,
  notes: null,
  active: true,
};

async function main() {
  process.env.NODE_ENV = "test";
  db = (await getOfflineDatabase()).db;
  await db.execute(sql`truncate table settings, categories, packaging_units, suppliers, products, purchases, batches, purchase_items, sales, sale_items, batch_allocations, sale_returns, expenses, waste_records, stock_adjustments, inventory_movements restart identity cascade`);
  resetSeedFlag();
  await ensureSeed();
  const today = todayInTz("Asia/Manila");
  const day = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

  console.log("Test 1 - packaged product (carton of 24 bottles)");
  const water = await catalog.createProduct({ ...base, name: "Bottled Water", brand: "AquaA", variant: "500 mL", purchaseUnit: "carton", purchaseFactor: "24", sellingUnit: "pcs", sellingPrice: "25", minStock: "6" });
  await engine.createPurchase({ purchaseDate: today, supplierId: null, notes: null, lines: [{ productId: water.id, qty: "1", unit: "carton", unitCost: "360", expiryDate: null }] });
  check("1 carton => 24 bottles", (await stockOf(water.id)) === "24.000");
  await engine.createSale({ saleDate: today, notes: null, lines: [{ productId: water.id, qty: "3", unit: "pcs", price: "25", discount: "0" }] });
  check("sell 3 => 21 remain", (await stockOf(water.id)) === "21.000");

  console.log("Test 2 - weight-based (rice)");
  const rice = await catalog.createProduct({ ...base, name: "Rice", family: "weight", purchaseUnit: "kg", sellingUnit: "kg", sellingPrice: "60" });
  await engine.createPurchase({ purchaseDate: today, supplierId: null, notes: null, lines: [{ productId: rice.id, qty: "5", unit: "kg", unitCost: "50", expiryDate: null }] });
  check("5 kg => 5000 g", (await stockOf(rice.id)) === "5000.000");
  await engine.createSale({ saleDate: today, notes: null, lines: [{ productId: rice.id, qty: "500", unit: "g", price: "0.06", discount: "0" }] });
  check("sell 500 g => 4500 g (4.5 kg)", (await stockOf(rice.id)) === "4500.000");
  await engine.createSale({ saleDate: today, notes: null, lines: [{ productId: rice.id, qty: "0.25", unit: "kg", price: "60", discount: "0" }] });
  check("sell 0.25 kg => 4250 g", (await stockOf(rice.id)) === "4250.000");
  await rejects("kg cannot convert to pcs product", () => engine.createSale({ saleDate: today, notes: null, lines: [{ productId: water.id, qty: "1", unit: "kg", price: "1", discount: "0" }] }), "Cannot convert");

  console.log("Test 3 - variants keep separate stock");
  const w1000 = await catalog.createProduct({ ...base, name: "Bottled Water", brand: "AquaA", variant: "1 L", purchaseUnit: "carton", purchaseFactor: "12", sellingUnit: "pcs" });
  await engine.createPurchase({ purchaseDate: today, supplierId: null, notes: null, lines: [{ productId: w1000.id, qty: "2", unit: "carton", unitCost: "200", expiryDate: null }] });
  check("variant stock separate", (await stockOf(w1000.id)) === "24.000" && (await stockOf(water.id)) === "21.000");
  await rejects("exact duplicate product rejected", () => catalog.createProduct({ ...base, name: "bottled water", brand: "aquaa", variant: "1 L", purchaseUnit: "pcs", sellingUnit: "pcs" }), "already exists");

  console.log("Test 4 - expiry batches / FEFO");
  const milk = await catalog.createProduct({ ...base, name: "Fresh Milk", variant: "1 L", trackExpiry: true, purchaseUnit: "pcs", sellingUnit: "pcs", sellingPrice: "90" });
  await engine.createPurchase({ purchaseDate: today, supplierId: null, notes: null, lines: [{ productId: milk.id, qty: "10", unit: "pcs", unitCost: "60", expiryDate: day(20) }] });
  await engine.createPurchase({ purchaseDate: today, supplierId: null, notes: null, lines: [{ productId: milk.id, qty: "10", unit: "pcs", unitCost: "70", expiryDate: day(5) }] });
  await rejects("expiry required for tracked product", () => engine.createPurchase({ purchaseDate: today, supplierId: null, notes: null, lines: [{ productId: milk.id, qty: "1", unit: "pcs", unitCost: "60", expiryDate: null }] }), "expiration");
  const sale = await engine.createSale({ saleDate: today, notes: null, lines: [{ productId: milk.id, qty: "12", unit: "pcs", price: "90", discount: "0" }] });
  const batches = (await db.execute(sql`select expiry_date::text as e, qty_remaining::text as r from batches where product_id = ${milk.id} order by expiry_date`)).rows as { e: string; r: string }[];
  check("two batches stay distinct", batches.length === 2);
  check("FEFO: earliest batch emptied first", batches[0].r === "0.000" && batches[1].r === "8.000", JSON.stringify(batches));
  check("stock = 8", (await stockOf(milk.id)) === "8.000");
  // expired batch is not sellable
  const old = await catalog.createProduct({ ...base, name: "Old Yogurt", trackExpiry: true, purchaseUnit: "pcs", sellingUnit: "pcs", sellingPrice: "30" });
  await db.execute(sql`insert into batches (product_id, qty_received, qty_remaining, date_received, expiry_date, unit_cost) values (${old.id}, 5, 5, ${day(-30)}, ${day(-1)}, 10)`);
  await db.execute(sql`update products set stock = 5, avg_cost = 10 where id = ${old.id}`);
  await rejects("expired stock cannot be sold", () => engine.createSale({ saleDate: today, notes: null, lines: [{ productId: old.id, qty: "1", unit: "pcs", price: "30", discount: "0" }] }), "insufficient");
  const w = await engine.recordWaste({ productId: old.id, qty: "5", unit: "pcs", reason: "expired", wasteDate: today, batchId: null, notes: null });
  check("Test 7 - waste decreases stock", (await stockOf(old.id)) === "0.000" && w.ids.length === 1 && w.cost === "50.00");
  check("waste movement recorded", (await count("inventory_movements where type = 'waste'")) === 1);

  console.log("Test 5 - insufficient stock => nothing deducted");
  const before = { w: await stockOf(water.id), r: await stockOf(rice.id), sales: await count("sales"), mv: await count("inventory_movements") };
  try {
    await engine.createSale({
      saleDate: today,
      notes: null,
      lines: [
        { productId: water.id, qty: "2", unit: "pcs", price: "25", discount: "0" },
        { productId: rice.id, qty: "100", unit: "kg", price: "60", discount: "0" },
      ],
    });
    check("sale rejected", false);
  } catch (e) {
    const sh = (e as AppError).shortages ?? [];
    check("sale rejected with shortage details", sh.length === 1 && sh[0].required === "100000" && sh[0].available === "4250" && sh[0].shortage === "95750", JSON.stringify(sh));
  }
  check("no partial deduction / records", (await stockOf(water.id)) === before.w && (await stockOf(rice.id)) === before.r && (await count("sales")) === before.sales && (await count("inventory_movements")) === before.mv);

  console.log("Test 6 - stock count");
  await rejects("count needs confirmation", async () => parseInput(countSchema, { reason: "monthly", confirmed: false, lines: [{ productId: water.id, countedQty: "20", unit: "pcs", expectedBase: "21" }] }));
  await rejects("stale expected quantity rejected", () => engine.applyStockCount({ reason: "monthly", lines: [{ productId: water.id, countedQty: "20", unit: "pcs", expectedBase: "99" }] }), "changed");
  const mvBefore = await count("inventory_movements");
  const r = await engine.applyStockCount({ reason: "monthly count", lines: [{ productId: water.id, countedQty: "20", unit: "pcs", expectedBase: "21" }, { productId: rice.id, countedQty: "4.25", unit: "kg", expectedBase: "4250" }] });
  check("1 adjusted, 1 unchanged", r.adjusted === 1 && r.unchanged === 1);
  check("stock now 20 and movement + adjustment created", (await stockOf(water.id)) === "20.000" && (await count("inventory_movements")) === mvBefore + 1 && (await count("stock_adjustments")) === 1);
  const mv = (await db.execute(sql`select prev_qty::text p, new_qty::text n, qty_change::text c from inventory_movements where type = 'adjustment'`)).rows[0] as { p: string; n: string; c: string };
  check("movement has previous/new/change", mv.p === "21.000" && mv.n === "20.000" && mv.c === "-1.000");

  console.log("Returns & voids");
  const ret = await engine.createReturn({ saleItemId: 1, qty: "1", unit: "pcs", resalable: true, reason: "customer changed mind", returnDate: today });
  check("resalable return restocks (+1)", (await stockOf(water.id)) === "21.000" && ret.refund === "25.00");
  const ret2 = await engine.createReturn({ saleItemId: 1, qty: "1", unit: "pcs", resalable: false, reason: "leaking", returnDate: today });
  check("damaged return refunds, does not restock", (await stockOf(water.id)) === "21.000" && ret2.refund === "25.00");
  await rejects("cannot return more than sold", () => engine.createReturn({ saleItemId: 1, qty: "5", unit: "pcs", resalable: true, reason: "x", returnDate: today }), "Cannot return more");
  await rejects("sale with returns cannot be voided", () => engine.voidSale(1, "oops"), "returns");
  const milkSale = sale.id;
  await engine.voidSale(milkSale, "entered by mistake");
  const b2 = (await db.execute(sql`select qty_remaining::text r from batches where product_id = ${milk.id} order by expiry_date`)).rows as { r: string }[];
  check("void sale restores batches + stock", (await stockOf(milk.id)) === "20.000" && b2[0].r === "10.000" && b2[1].r === "10.000");

  console.log("Test 8 - financial accuracy");
  await db.execute(sql`truncate table sale_returns, batch_allocations, sale_items, sales, purchase_items, purchases, batches, waste_records, stock_adjustments, inventory_movements, expenses, products restart identity cascade`);
  const p1 = await catalog.createProduct({ ...base, name: "Sugar", family: "weight", purchaseUnit: "kg", sellingUnit: "kg", sellingPrice: "80" });
  await engine.createPurchase({ purchaseDate: today, supplierId: null, notes: null, lines: [{ productId: p1.id, qty: "10", unit: "kg", unitCost: "50", expiryDate: null }] }); // cost 500
  await engine.createPurchase({ purchaseDate: today, supplierId: null, notes: null, lines: [{ productId: p1.id, qty: "10", unit: "kg", unitCost: "70", expiryDate: null }] }); // cost 700 -> avg 60/kg
  const avg = (await db.execute(sql`select avg_cost::text a from products where id = ${p1.id}`)).rows[0].a as string;
  check("weighted average cost = 0.060000 per g", avg === "0.060000", avg);
  await engine.createSale({ saleDate: today, notes: null, lines: [{ productId: p1.id, qty: "5", unit: "kg", price: "80", discount: "10" }] }); // revenue 390, cogs 300
  await engine.createExpense({ category: "Electricity", amount: "50", expenseDate: today, description: "Power", notes: null });
  const f = await financialSummary(today, today);
  check("revenue 390.00", f.revenue === "390.00", f.revenue);
  check("COGS 300.00", f.cogs === "300.00", f.cogs);
  check("gross profit 90.00", f.grossProfit === "90.00", f.grossProfit);
  check("opex 50.00 (purchases not double-counted)", f.opex === "50.00" && f.purchases === "1200.00");
  check("net profit 40.00", f.netProfit === "40.00", f.netProfit);
  const inv = (await db.execute(sql`select round(stock * avg_cost, 2)::text v from products where id = ${p1.id}`)).rows[0].v as string;
  check("inventory value 900.00", inv === "900.00", inv);

  console.log("Test 11 - transaction failure rolls back");
  const tracked = await catalog.createProduct({ ...base, name: "Eggs", trackExpiry: true, purchaseUnit: "pcs", sellingUnit: "pcs" });
  const pre = { st: await stockOf(p1.id), pu: await count("purchases"), mv: await count("inventory_movements"), bt: await count("batches") };
  await rejects("purchase fails on 2nd line", () => engine.createPurchase({ purchaseDate: today, supplierId: null, notes: null, lines: [{ productId: p1.id, qty: "3", unit: "kg", unitCost: "50", expiryDate: null }, { productId: tracked.id, qty: "3", unit: "pcs", unitCost: "5", expiryDate: null }] }), "expiration");
  check("everything rolled back", (await stockOf(p1.id)) === pre.st && (await count("purchases")) === pre.pu && (await count("inventory_movements")) === pre.mv && (await count("batches")) === pre.bt);

  console.log("Test 12 - input validation");
  await rejects("negative quantity", async () => parseInput(saleSchema, { saleDate: today, lines: [{ productId: 1, qty: "-1", unit: "pcs", price: "1" }] }));
  await rejects("zero quantity", async () => parseInput(saleSchema, { saleDate: today, lines: [{ productId: 1, qty: "0", unit: "pcs", price: "1" }] }));
  await rejects("text quantity", async () => parseInput(saleSchema, { saleDate: today, lines: [{ productId: 1, qty: "abc", unit: "pcs", price: "1" }] }));
  await rejects("bad date", async () => parseInput(saleSchema, { saleDate: "2026-02-30", lines: [{ productId: 1, qty: "1", unit: "pcs", price: "1" }] }));
  await rejects("empty product name", async () => parseInput(productSchema, { ...base, name: "  ", purchaseUnit: "pcs", sellingUnit: "pcs" }));
  await rejects("kg unit on count product rejected", () => catalog.createProduct({ ...base, name: "Bad", purchaseUnit: "kg", sellingUnit: "pcs" }), "cannot be used");
  await rejects("packaging unit needs a factor", () => catalog.createProduct({ ...base, name: "Bad2", purchaseUnit: "carton", sellingUnit: "pcs" }), "Enter how many");
  await rejects("sub-milli quantity rejected", async () => parseInput(saleSchema, { saleDate: today, lines: [{ productId: 1, qty: "1.0001", unit: "pcs", price: "1" }] }));
  const csv = toCsv(["a"], [["=HYPERLINK(\"x\")"], ["-5"], ["+cmd|' /C calc'!A0"], ["@SUM(1)"], ["ok, with comma"]]);
  check("CSV formula injection neutralised", csv.includes(`'=HYPERLINK`) && csv.includes(`'+cmd`) && csv.includes(`'@SUM`) && csv.includes("\r\n-5\r\n") && csv.includes(`"ok, with comma"`), csv);

  console.log("Test 10 - backup & restore");
  const backup = await exportBackup();
  const snapshot = { products: await count("products"), movements: await count("inventory_movements"), sugar: await stockOf(p1.id) };
  await engine.createSale({ saleDate: today, notes: null, lines: [{ productId: p1.id, qty: "1", unit: "kg", price: "80", discount: "0" }] });
  check("state changed after backup", (await stockOf(p1.id)) !== snapshot.sugar);
  await rejects("tampered backup rejected", () => restoreBackup({ ...backup, data: { ...backup.data, products: [] } }), "checksum");
  await rejects("garbage rejected", () => restoreBackup({ hello: "world" }), "not a STOCKWISE");
  await rejects("newer schema rejected", () => restoreBackup({ ...backup, schemaVersion: 99 }), "newer version");
  await restoreBackup(JSON.parse(JSON.stringify(backup)));
  check("restore returns records & quantities", (await count("products")) === snapshot.products && (await count("inventory_movements")) === snapshot.movements && (await stockOf(p1.id)) === snapshot.sugar);
  await rejects("duplicate import prevented", () => restoreBackup(JSON.parse(JSON.stringify(backup))), "identical");
  const again = await engine.createSale({ saleDate: today, notes: null, lines: [{ productId: p1.id, qty: "1", unit: "kg", price: "80", discount: "0" }] });
  check("new records get fresh IDs after restore (sequences reset)", again.id > 0);

  console.log(`\n${passed} passed, ${failed} failed`);
  await closeOfflineDatabase();
  process.exitCode = failed ? 1 : 0;
}

main().catch(async (e) => {
  console.error(e);
  await closeOfflineDatabase().catch(() => undefined);
  process.exitCode = 1;
});
