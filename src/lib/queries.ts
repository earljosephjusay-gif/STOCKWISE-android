import { sql, type SQL } from "drizzle-orm";
import { getOfflineDatabase } from "@/db/offline";
import { allowedUnits } from "./units";
import { MONEY, QTY, parseFixed, formatFixed } from "./fixed";
import { addDays, getSettings, monthStart, weekStart, todayInTz } from "./settings";

export async function rows<T>(q: SQL): Promise<T[]> {
  const { db } = await getOfflineDatabase();
  const r = await db.execute(q);
  return r.rows as T[];
}

export const iso = (col: string) => sql.raw(`to_char(${col} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`);

// ---------------------------------------------------------------- products

export type ProductRow = {
  id: number;
  name: string;
  brand: string | null;
  variant: string | null;
  sku: string | null;
  categoryId: number | null;
  categoryName: string | null;
  family: string;
  baseUnit: string;
  purchaseUnit: string;
  purchaseFactor: string;
  sellingUnit: string;
  sellingFactor: string;
  stock: string;
  minStock: string;
  avgCost: string;
  purchaseCost: string;
  sellingPrice: string;
  trackExpiry: boolean;
  isSupply: boolean;
  active: boolean;
  notes: string | null;
  value: string;
  nearestExpiry: string | null;
  expiredQty: string;
  nearQty: string;
};

export type StockStatus = "ok" | "low" | "out";
export function stockStatus(p: { stock: string; minStock: string }): StockStatus {
  const st = parseFixed(p.stock, QTY);
  const min = parseFixed(p.minStock, QTY);
  if (st <= 0n) return "out";
  if (min > 0n && st <= min) return "low";
  return "ok";
}

export type ProductFilter = { q?: string; categoryId?: number; status?: string; sort?: string };

export async function listProducts(f: ProductFilter, today: string, nearDays: number): Promise<ProductRow[]> {
  const conds: SQL[] = [];
  if (f.status === "inactive") conds.push(sql`not p.active`);
  else conds.push(sql`p.active`);
  if (f.q) {
    const like = `%${f.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conds.push(sql`(p.name ilike ${like} or p.brand ilike ${like} or p.variant ilike ${like} or p.sku ilike ${like})`);
  }
  if (f.categoryId) conds.push(sql`p.category_id = ${f.categoryId}`);
  if (f.status === "out") conds.push(sql`p.stock <= 0`);
  if (f.status === "low") conds.push(sql`p.stock > 0 and p.min_stock > 0 and p.stock <= p.min_stock`);
  if (f.status === "near")
    conds.push(sql`exists (select 1 from batches b where b.product_id = p.id and b.qty_remaining > 0 and b.expiry_date >= ${today}::date and b.expiry_date <= ${today}::date + ${nearDays}::int)`);
  if (f.status === "expired")
    conds.push(sql`exists (select 1 from batches b where b.product_id = p.id and b.qty_remaining > 0 and b.expiry_date < ${today}::date)`);
  const order =
    f.sort === "stock"
      ? sql`p.stock asc, p.name`
      : f.sort === "value"
        ? sql`(p.stock * p.avg_cost) desc, p.name`
        : f.sort === "expiry"
          ? sql`"nearestExpiry" asc nulls last, p.name`
          : f.sort === "category"
            ? sql`c.name nulls last, p.name`
            : sql`p.name, p.brand, p.variant`;
  return rows<ProductRow>(sql`
    select p.id, p.name, p.brand, p.variant, p.sku, p.category_id as "categoryId", c.name as "categoryName",
      p.family, p.base_unit as "baseUnit", p.purchase_unit as "purchaseUnit", p.purchase_factor::text as "purchaseFactor",
      p.selling_unit as "sellingUnit", p.selling_factor::text as "sellingFactor", p.stock::text as stock,
      p.min_stock::text as "minStock", p.avg_cost::text as "avgCost", p.purchase_cost::text as "purchaseCost",
      p.selling_price::text as "sellingPrice", p.track_expiry as "trackExpiry", p.is_supply as "isSupply",
      p.active, p.notes, round(p.stock * p.avg_cost, 2)::text as value,
      (select min(b.expiry_date)::text from batches b where b.product_id = p.id and b.qty_remaining > 0) as "nearestExpiry",
      coalesce((select sum(b.qty_remaining) from batches b where b.product_id = p.id and b.qty_remaining > 0 and b.expiry_date < ${today}::date), 0)::text as "expiredQty",
      coalesce((select sum(b.qty_remaining) from batches b where b.product_id = p.id and b.qty_remaining > 0 and b.expiry_date >= ${today}::date and b.expiry_date <= ${today}::date + ${nearDays}::int), 0)::text as "nearQty"
    from products p left join categories c on c.id = p.category_id
    where ${sql.join(conds, sql` and `)}
    order by ${order}
    limit 1000`);
}

export async function getProductRow(id: number, today: string, nearDays: number): Promise<ProductRow | null> {
  const r = await rows<ProductRow>(sql`
    select p.id, p.name, p.brand, p.variant, p.sku, p.category_id as "categoryId", c.name as "categoryName",
      p.family, p.base_unit as "baseUnit", p.purchase_unit as "purchaseUnit", p.purchase_factor::text as "purchaseFactor",
      p.selling_unit as "sellingUnit", p.selling_factor::text as "sellingFactor", p.stock::text as stock,
      p.min_stock::text as "minStock", p.avg_cost::text as "avgCost", p.purchase_cost::text as "purchaseCost",
      p.selling_price::text as "sellingPrice", p.track_expiry as "trackExpiry", p.is_supply as "isSupply",
      p.active, p.notes, round(p.stock * p.avg_cost, 2)::text as value,
      (select min(b.expiry_date)::text from batches b where b.product_id = p.id and b.qty_remaining > 0) as "nearestExpiry",
      '0' as "expiredQty", '0' as "nearQty"
    from products p left join categories c on c.id = p.category_id where p.id = ${id}`);
  void today;
  void nearDays;
  return r[0] ?? null;
}

export type ProductOption = {
  id: number;
  label: string;
  family: string;
  baseUnit: string;
  stock: string;
  sellingUnit: string;
  purchaseUnit: string;
  sellingPrice: string;
  purchaseCost: string;
  trackExpiry: boolean;
  isSupply: boolean;
  units: { code: string; factor: string }[];
};

export function toOption(p: ProductRow): ProductOption {
  return {
    id: p.id,
    label: `${p.name}${p.brand ? ` – ${p.brand}` : ""}${p.variant ? ` (${p.variant})` : ""}`,
    family: p.family,
    baseUnit: p.baseUnit,
    stock: p.stock,
    sellingUnit: p.sellingUnit,
    purchaseUnit: p.purchaseUnit,
    sellingPrice: p.sellingPrice,
    purchaseCost: p.purchaseCost,
    trackExpiry: p.trackExpiry,
    isSupply: p.isSupply,
    units: allowedUnits(p),
  };
}

export async function productOptions(today: string, nearDays: number): Promise<ProductOption[]> {
  return (await listProducts({}, today, nearDays)).map(toOption);
}

export async function listCategories() {
  return rows<{ id: number; name: string; products: number }>(
    sql`select c.id, c.name, (select count(*)::int from products p where p.category_id = c.id) as products from categories c order by c.name`,
  );
}

export async function listSuppliers() {
  return rows<{ id: number; name: string; contact: string | null; phone: string | null; notes: string | null; active: boolean }>(
    sql`select id, name, contact, phone, notes, active from suppliers order by active desc, name`,
  );
}

export async function listPackagingUnits() {
  return rows<{ code: string; label: string }>(sql`select code, label from packaging_units order by label`);
}

export async function productBatches(productId: number) {
  return rows<{ id: number; qtyReceived: string; qtyRemaining: string; dateReceived: string; expiryDate: string; unitCost: string; purchaseId: number | null }>(
    sql`select id, qty_received::text as "qtyReceived", qty_remaining::text as "qtyRemaining", date_received::text as "dateReceived",
      expiry_date::text as "expiryDate", unit_cost::text as "unitCost", purchase_id as "purchaseId"
      from batches where product_id = ${productId} order by expiry_date, id`,
  );
}

export type MovementRow = {
  id: number;
  at: string;
  productId: number;
  product: string;
  baseUnit: string;
  type: string;
  batchId: number | null;
  qtyChange: string;
  prevQty: string;
  newQty: string;
  refType: string | null;
  refId: number | null;
  reason: string | null;
};

export async function listMovements(o: { productId?: number; type?: string; from?: string; to?: string; limit?: number }, tz: string): Promise<MovementRow[]> {
  const conds: SQL[] = [sql`true`];
  if (o.productId) conds.push(sql`m.product_id = ${o.productId}`);
  if (o.type) conds.push(sql`m.type = ${o.type}`);
  if (o.from) conds.push(sql`(m.created_at at time zone ${tz})::date >= ${o.from}::date`);
  if (o.to) conds.push(sql`(m.created_at at time zone ${tz})::date <= ${o.to}::date`);
  return rows<MovementRow>(sql`
    select m.id, ${iso("m.created_at")} as at, m.product_id as "productId",
      p.name || coalesce(' – ' || p.brand, '') || coalesce(' (' || p.variant || ')', '') as product, p.base_unit as "baseUnit",
      m.type, m.batch_id as "batchId", m.qty_change::text as "qtyChange", m.prev_qty::text as "prevQty", m.new_qty::text as "newQty",
      m.ref_type as "refType", m.ref_id as "refId", m.reason
    from inventory_movements m join products p on p.id = m.product_id
    where ${sql.join(conds, sql` and `)} order by m.id desc limit ${o.limit ?? 300}`);
}

// ---------------------------------------------------------------- finance

export type Summary = {
  revenue: string;
  refunds: string;
  netRevenue: string;
  cogs: string;
  grossProfit: string;
  opex: string;
  netProfit: string;
  purchases: string;
  waste: string;
};

/**
 * ONE place for financial formulas:
 *   net revenue  = completed sales - refunds
 *   COGS         = COGS of completed sales - COGS reversed by resalable returns (weighted-average cost)
 *   gross profit = net revenue - COGS
 *   net profit   = gross profit - operating expenses
 * Inventory purchases are NOT operating expenses (they become inventory, then COGS when sold).
 * Waste cost is reported separately as a memo item.
 */
export async function financialSummary(from: string, to: string): Promise<Summary> {
  const [r] = await rows<Record<string, string>>(sql`
    select
      (select coalesce(sum(total),0) from sales where status = 'completed' and sale_date between ${from}::date and ${to}::date)::text as revenue,
      (select coalesce(sum(cogs),0) from sales where status = 'completed' and sale_date between ${from}::date and ${to}::date)::text as cogs,
      (select coalesce(sum(refund),0) from sale_returns where return_date between ${from}::date and ${to}::date)::text as refunds,
      (select coalesce(sum(cogs_reversed),0) from sale_returns where return_date between ${from}::date and ${to}::date)::text as cogs_rev,
      (select coalesce(sum(amount),0) from expenses where status = 'active' and expense_date between ${from}::date and ${to}::date)::text as opex,
      (select coalesce(sum(total),0) from purchases where status = 'confirmed' and purchase_date between ${from}::date and ${to}::date)::text as purchases,
      (select coalesce(sum(cost),0) from waste_records where status = 'active' and waste_date between ${from}::date and ${to}::date)::text as waste`);
  const p = (v: string) => parseFixed(v, MONEY);
  const net = p(r.revenue) - p(r.refunds);
  const cogs = p(r.cogs) - p(r.cogs_rev);
  const gross = net - cogs;
  const f = (v: bigint) => formatFixed(v, MONEY);
  return {
    revenue: r.revenue,
    refunds: r.refunds,
    netRevenue: f(net),
    cogs: f(cogs),
    grossProfit: f(gross),
    opex: r.opex,
    netProfit: f(gross - p(r.opex)),
    purchases: r.purchases,
    waste: r.waste,
  };
}

// ---------------------------------------------------------------- dashboard

export async function getDashboard() {
  const st = await getSettings();
  const today = todayInTz(st.timezone);
  const periods = {
    today: { from: today, to: today },
    week: { from: weekStart(today), to: today },
    month: { from: monthStart(today), to: today },
  };
  const [dToday, dWeek, dMonth] = await Promise.all([
    financialSummary(periods.today.from, periods.today.to),
    financialSummary(periods.week.from, periods.week.to),
    financialSummary(periods.month.from, periods.month.to),
  ]);
  const [inv] = await rows<{ active: number; low: number; out: number; value: string; near: number; expired: number; total: number }>(sql`
    select
      (select count(*)::int from products where active) as active,
      (select count(*)::int from products) as total,
      (select count(*)::int from products where active and stock > 0 and min_stock > 0 and stock <= min_stock) as low,
      (select count(*)::int from products where active and stock <= 0) as out,
      (select coalesce(sum(round(stock * avg_cost, 2)),0)::text from products where active) as value,
      (select count(distinct product_id)::int from batches where qty_remaining > 0 and expiry_date >= ${today}::date and expiry_date <= ${today}::date + ${st.nearExpiryDays}::int) as near,
      (select count(distinct product_id)::int from batches where qty_remaining > 0 and expiry_date < ${today}::date) as expired`);
  const chartFrom = addDays(today, -13);
  const daily = await rows<{ d: string; total: string }>(
    sql`select sale_date::text as d, sum(total)::text as total from sales where status = 'completed' and sale_date between ${chartFrom}::date and ${today}::date group by sale_date`,
  );
  const dm = new Map(daily.map((x) => [x.d, x.total]));
  const chart = Array.from({ length: 14 }, (_, i) => {
    const d = addDays(chartFrom, i);
    return { date: d, total: dm.get(d) ?? "0" };
  });
  const recent = await rows<{ kind: string; id: number; at: string; amount: string; status: string; href: string }>(sql`
    select * from (
      (select 'Sale' as kind, id, ${iso("created_at")} as at, total::text as amount, status, '/sales/item?id=' || id as href from sales order by id desc limit 8)
      union all
      (select 'Purchase', id, ${iso("created_at")}, total::text, status, '/purchases/' || id from purchases order by id desc limit 8)
      union all
      (select 'Expense', id, ${iso("created_at")}, amount::text, status, '/expenses' from expenses order by id desc limit 8)
      union all
      (select 'Waste', id, ${iso("created_at")}, cost::text, status, '/waste' from waste_records order by id desc limit 8)
    ) t order by at desc limit 10`);
  return { settings: st, today, periods, summaries: { today: dToday, week: dWeek, month: dMonth }, inv, chart, recent };
}

// ---------------------------------------------------------------- lists

const rangeConds = (col: string, f?: string, t?: string): SQL[] => {
  const c: SQL[] = [];
  if (f) c.push(sql`${sql.raw(col)} >= ${f}::date`);
  if (t) c.push(sql`${sql.raw(col)} <= ${t}::date`);
  return c;
};

export async function listPurchases(o: { from?: string; to?: string; supplierId?: number }) {
  const conds = [sql`true`, ...rangeConds("pu.purchase_date", o.from, o.to)];
  if (o.supplierId) conds.push(sql`pu.supplier_id = ${o.supplierId}`);
  return rows<{ id: number; date: string; supplier: string | null; total: string; status: string; items: number }>(sql`
    select pu.id, pu.purchase_date::text as date, su.name as supplier, pu.total::text as total, pu.status,
      (select count(*)::int from purchase_items i where i.purchase_id = pu.id) as items
    from purchases pu left join suppliers su on su.id = pu.supplier_id
    where ${sql.join(conds, sql` and `)} order by pu.purchase_date desc, pu.id desc limit 300`);
}

export async function getPurchase(id: number) {
  const [pu] = await rows<{ id: number; date: string; supplier: string | null; total: string; status: string; notes: string | null; voidReason: string | null; createdAt: string }>(sql`
    select pu.id, pu.purchase_date::text as date, su.name as supplier, pu.total::text as total, pu.status, pu.notes,
      pu.void_reason as "voidReason", ${iso("pu.created_at")} as "createdAt"
    from purchases pu left join suppliers su on su.id = pu.supplier_id where pu.id = ${id}`);
  if (!pu) return null;
  const items = await rows<{ id: number; product: string; productId: number; qtyEntered: string; unitEntered: string; baseQty: string; baseUnit: string; unitCost: string; lineTotal: string; expiryDate: string | null; batchId: number | null }>(sql`
    select i.id, p.name || coalesce(' – ' || p.brand, '') || coalesce(' (' || p.variant || ')', '') as product, p.id as "productId",
      i.qty_entered::text as "qtyEntered", i.unit_entered as "unitEntered", i.base_qty::text as "baseQty", p.base_unit as "baseUnit",
      i.unit_cost_entered::text as "unitCost", i.line_total::text as "lineTotal", i.expiry_date::text as "expiryDate", i.batch_id as "batchId"
    from purchase_items i join products p on p.id = i.product_id where i.purchase_id = ${id} order by i.id`);
  return { ...pu, items };
}

export async function listSales(o: { from?: string; to?: string; status?: string }) {
  const conds = [sql`true`, ...rangeConds("sa.sale_date", o.from, o.to)];
  if (o.status) conds.push(sql`sa.status = ${o.status}`);
  return rows<{ id: number; date: string; total: string; cogs: string; discount: string; status: string; items: number; refunds: string }>(sql`
    select sa.id, sa.sale_date::text as date, sa.total::text as total, sa.cogs::text as cogs, sa.discount_total::text as discount, sa.status,
      (select count(*)::int from sale_items i where i.sale_id = sa.id) as items,
      (select coalesce(sum(refund),0)::text from sale_returns r where r.sale_id = sa.id) as refunds
    from sales sa where ${sql.join(conds, sql` and `)} order by sa.sale_date desc, sa.id desc limit 300`);
}

export async function getSale(id: number) {
  const [sa] = await rows<{ id: number; date: string; total: string; cogs: string; discount: string; status: string; notes: string | null; voidReason: string | null; createdAt: string }>(sql`
    select id, sale_date::text as date, total::text as total, cogs::text as cogs, discount_total::text as discount, status, notes,
      void_reason as "voidReason", ${iso("created_at")} as "createdAt" from sales where id = ${id}`);
  if (!sa) return null;
  const items = await rows<{ id: number; productId: number; product: string; baseUnit: string; family: string; sellingUnit: string; purchaseUnit: string; qtyEntered: string; unitEntered: string; baseQty: string; unitPrice: string; discount: string; lineTotal: string; cogs: string; returnedBaseQty: string }>(sql`
    select i.id, p.id as "productId", p.name || coalesce(' – ' || p.brand, '') || coalesce(' (' || p.variant || ')', '') as product,
      p.base_unit as "baseUnit", p.family, p.selling_unit as "sellingUnit", p.purchase_unit as "purchaseUnit",
      i.qty_entered::text as "qtyEntered", i.unit_entered as "unitEntered", i.base_qty::text as "baseQty", i.unit_price::text as "unitPrice",
      i.discount::text as discount, i.line_total::text as "lineTotal", i.cogs::text as cogs, i.returned_base_qty::text as "returnedBaseQty"
    from sale_items i join products p on p.id = i.product_id where i.sale_id = ${id} order by i.id`);
  const returns = await rows<{ id: number; date: string; product: string; baseQty: string; baseUnit: string; resalable: boolean; refund: string; reason: string }>(sql`
    select r.id, r.return_date::text as date, p.name as product, r.base_qty::text as "baseQty", p.base_unit as "baseUnit", r.resalable, r.refund::text as refund, r.reason
    from sale_returns r join products p on p.id = r.product_id where r.sale_id = ${id} order by r.id`);
  return { ...sa, items, returns };
}

export async function listExpenses(o: { from?: string; to?: string; category?: string }) {
  const conds = [sql`true`, ...rangeConds("expense_date", o.from, o.to)];
  if (o.category) conds.push(sql`category = ${o.category}`);
  return rows<{ id: number; date: string; category: string; amount: string; description: string; notes: string | null; status: string; voidReason: string | null }>(sql`
    select id, expense_date::text as date, category, amount::text as amount, description, notes, status, void_reason as "voidReason"
    from expenses where ${sql.join(conds, sql` and `)} order by expense_date desc, id desc limit 300`);
}

export async function listWaste(o: { from?: string; to?: string; reason?: string }) {
  const conds = [sql`true`, ...rangeConds("w.waste_date", o.from, o.to)];
  if (o.reason) conds.push(sql`w.reason = ${o.reason}`);
  return rows<{ id: number; date: string; product: string; baseQty: string; baseUnit: string; reason: string; cost: string; batchId: number | null; notes: string | null; status: string }>(sql`
    select w.id, w.waste_date::text as date, p.name || coalesce(' – ' || p.brand, '') || coalesce(' (' || p.variant || ')', '') as product,
      w.base_qty::text as "baseQty", p.base_unit as "baseUnit", w.reason, w.cost::text as cost, w.batch_id as "batchId", w.notes, w.status
    from waste_records w join products p on p.id = w.product_id
    where ${sql.join(conds, sql` and `)} order by w.waste_date desc, w.id desc limit 300`);
}

export async function listAdjustments(limit = 100) {
  return rows<{ id: number; at: string; product: string; baseUnit: string; previousQty: string; countedQty: string; difference: string; reason: string }>(sql`
    select a.id, ${iso("a.created_at")} as at, p.name || coalesce(' – ' || p.brand, '') || coalesce(' (' || p.variant || ')', '') as product,
      p.base_unit as "baseUnit", a.previous_qty::text as "previousQty", a.counted_qty::text as "countedQty", a.difference::text as difference, a.reason
    from stock_adjustments a join products p on p.id = a.product_id order by a.id desc limit ${limit}`);
}

export async function reorderSuggestions(today: string) {
  const from = addDays(today, -30);
  return rows<{ id: number; name: string; brand: string | null; variant: string | null; stock: string; minStock: string; baseUnit: string; purchaseUnit: string; purchaseFactor: string; sold30: string; supplierHint: string | null }>(sql`
    select p.id, p.name, p.brand, p.variant, p.stock::text as stock, p.min_stock::text as "minStock", p.base_unit as "baseUnit",
      p.purchase_unit as "purchaseUnit", p.purchase_factor::text as "purchaseFactor",
      (select coalesce(sum(si.base_qty - si.returned_base_qty),0)::text from sale_items si join sales sa on sa.id = si.sale_id
        where si.product_id = p.id and sa.status = 'completed' and sa.sale_date >= ${from}::date) as sold30,
      (select su.name from purchase_items pi join purchases pu on pu.id = pi.purchase_id join suppliers su on su.id = pu.supplier_id
        where pi.product_id = p.id and pu.status = 'confirmed' order by pu.id desc limit 1) as "supplierHint"
    from products p where p.active and not p.is_supply and p.min_stock > 0 and p.stock <= p.min_stock
    order by (p.stock / p.min_stock), p.name limit 200`);
}

export async function appCounts() {
  const [c] = await rows<Record<string, number>>(sql`
    select (select count(*)::int from products) as products, (select count(*)::int from sales) as sales,
      (select count(*)::int from purchases) as purchases, (select count(*)::int from expenses) as expenses,
      (select count(*)::int from inventory_movements) as movements, (select count(*)::int from batches) as batches,
      (select count(*)::int from waste_records) as waste`);
  return c;
}
