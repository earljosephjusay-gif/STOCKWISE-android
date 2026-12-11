import { sql, type SQL } from "drizzle-orm";
import { MONEY, formatFixed, fmtMoney, parseFixed, trimZeros } from "./fixed";
import { financialSummary, rows } from "./queries";
import type { AppSettings } from "./settings";
import { todayInTz, monthStart } from "./settings";

export type Cell = string | number | null;
export type Report = {
  title: string;
  columns: string[];
  rows: Cell[][];
  summary: [string, string][];
  note?: string;
};

export const REPORT_TYPES: { id: string; label: string; group: string; dated: boolean }[] = [
  { id: "stock", label: "Current stock & inventory value", group: "Inventory", dated: false },
  { id: "low-stock", label: "Low-stock & out-of-stock products", group: "Inventory", dated: false },
  { id: "movements", label: "Inventory movement history", group: "Inventory", dated: true },
  { id: "expiry", label: "Batches & expiry (near-expiry / expired)", group: "Expiry", dated: false },
  { id: "purchases", label: "Purchase history & totals", group: "Purchases", dated: true },
  { id: "sales", label: "Sales history", group: "Sales", dated: true },
  { id: "sales-periodic", label: "Daily / weekly / monthly sales", group: "Sales", dated: true },
  { id: "sales-products", label: "Product sales summary", group: "Sales", dated: true },
  { id: "waste", label: "Waste, spoilage & damaged goods", group: "Waste", dated: true },
  { id: "expenses", label: "Operating expenses", group: "Financial", dated: true },
  { id: "financial", label: "Profit summary (estimate)", group: "Financial", dated: true },
];

const LABEL = sql.raw(`p.name || coalesce(' – ' || p.brand, '') || coalesce(' (' || p.variant || ')', '')`);
type R = Record<string, string | number | null>;

export function defaultRange(st: AppSettings) {
  const today = todayInTz(st.timezone);
  return { from: monthStart(today), to: today };
}

const dr = (col: string, from: string, to: string): SQL => sql`${sql.raw(col)} between ${from}::date and ${to}::date`;
const sumMoney = (vals: string[]) => vals.reduce((a, v) => a + parseFixed(v, MONEY), 0n);
const M = (st: AppSettings, v: string | bigint) => fmtMoney(v, st.currencySymbol);

export async function runReport(type: string, o: { from: string; to: string; group?: string }, st: AppSettings): Promise<Report> {
  const sym = st.currencySymbol;
  const { from, to } = o;
  const period = `${from} to ${to}`;
  switch (type) {
    case "stock":
    case "low-stock": {
      const only = type === "low-stock" ? sql`and (p.stock <= 0 or (p.min_stock > 0 and p.stock <= p.min_stock))` : sql``;
      const r = await rows<R>(sql`
        select ${LABEL} as product, coalesce(c.name,'') as category, p.stock::text as stock, p.base_unit as unit, p.min_stock::text as min,
          case when p.stock <= 0 then 'Out of stock' when p.min_stock > 0 and p.stock <= p.min_stock then 'Low' else 'OK' end as status,
          p.avg_cost::text as cost, round(p.stock * p.avg_cost, 2)::text as value
        from products p left join categories c on c.id = p.category_id where p.active ${only} order by p.name`);
      return {
        title: type === "stock" ? "Current stock and inventory value" : "Low-stock and out-of-stock products",
        columns: ["Product", "Category", "Stock", "Unit", "Minimum", "Status", `Avg cost per unit (${sym})`, `Value (${sym})`],
        rows: r.map((x) => [x.product, x.category, trimZeros(String(x.stock)), x.unit, trimZeros(String(x.min)), x.status, x.cost, x.value]),
        summary: [
          ["Products listed", String(r.length)],
          ["Inventory value (weighted average cost)", M(st, sumMoney(r.map((x) => String(x.value))))],
        ],
      };
    }
    case "movements": {
      const r = await rows<R>(sql`
        select to_char(m.created_at at time zone ${st.timezone}, 'YYYY-MM-DD HH24:MI') as at, ${LABEL} as product, m.type, m.qty_change::text as chg, m.prev_qty::text as prev,
          m.new_qty::text as new, p.base_unit as unit, coalesce(m.ref_type || ' #' || m.ref_id, '') as ref, m.batch_id as batch, coalesce(m.reason,'') as reason
        from inventory_movements m join products p on p.id = m.product_id
        where (m.created_at at time zone ${st.timezone})::date between ${from}::date and ${to}::date order by m.id desc limit 5000`);
      return {
        title: `Inventory movements (${period})`,
        columns: ["Date/time", "Product", "Type", "Change", "Previous", "New", "Unit", "Related record", "Batch", "Reason"],
        rows: r.map((x) => [x.at, x.product, x.type, trimZeros(String(x.chg)), trimZeros(String(x.prev)), trimZeros(String(x.new)), x.unit, x.ref, x.batch, x.reason]),
        summary: [["Movements", String(r.length)]],
        note: r.length >= 5000 ? "Limited to the latest 5,000 movements. Narrow the date range." : undefined,
      };
    }
    case "expiry": {
      const today = todayInTz(st.timezone);
      const r = await rows<R>(sql`
        select ${LABEL} as product, b.id as batch, b.date_received::text as received, b.expiry_date::text as expiry, b.qty_received::text as qr,
          b.qty_remaining::text as rem, p.base_unit as unit, (b.expiry_date - ${today}::date) as days, round(b.qty_remaining * b.unit_cost, 2)::text as value
        from batches b join products p on p.id = b.product_id where b.qty_remaining > 0 order by b.expiry_date, b.id`);
      const status = (d: number) => (d < 0 ? "EXPIRED" : d <= st.nearExpiryDays ? "Near expiry" : "OK");
      const exp = r.filter((x) => Number(x.days) < 0);
      const near = r.filter((x) => Number(x.days) >= 0 && Number(x.days) <= st.nearExpiryDays);
      return {
        title: "Batches and expiry",
        columns: ["Product", "Batch ID", "Received", "Expiry date", "Qty received", "Qty remaining", "Unit", "Days left", "Status", `Batch value (${sym})`],
        rows: r.map((x) => [x.product, x.batch, x.received, x.expiry, trimZeros(String(x.qr)), trimZeros(String(x.rem)), x.unit, Number(x.days), status(Number(x.days)), x.value]),
        summary: [
          ["Expired batches with stock", String(exp.length)],
          [`Near-expiry batches (within ${st.nearExpiryDays} days)`, String(near.length)],
          ["Value of expired stock", M(st, sumMoney(exp.map((x) => String(x.value))))],
        ],
        note: "Expired stock is never removed automatically. Record it under Waste so the loss and the stock movement are traceable.",
      };
    }
    case "purchases": {
      const r = await rows<R>(sql`
        select pu.id, pu.purchase_date::text as date, coalesce(su.name,'') as supplier, (select count(*)::int from purchase_items i where i.purchase_id = pu.id) as items,
          pu.total::text as total, pu.status, coalesce(pu.notes,'') as notes
        from purchases pu left join suppliers su on su.id = pu.supplier_id where ${dr("pu.purchase_date", from, to)} order by pu.purchase_date desc, pu.id desc`);
      const ok = r.filter((x) => x.status === "confirmed");
      const bySup = new Map<string, bigint>();
      for (const x of ok) bySup.set(String(x.supplier || "(no supplier)"), (bySup.get(String(x.supplier || "(no supplier)")) ?? 0n) + parseFixed(String(x.total), MONEY));
      return {
        title: `Purchases (${period})`,
        columns: ["Purchase ID", "Date", "Supplier", "Items", `Total (${sym})`, "Status", "Notes"],
        rows: r.map((x) => [x.id, x.date, x.supplier, x.items, x.total, x.status, x.notes]),
        summary: [["Total purchases (confirmed)", M(st, sumMoney(ok.map((x) => String(x.total))))], ...[...bySup].map(([k, v]) => [`Supplier: ${k}`, M(st, v)] as [string, string])],
      };
    }
    case "sales": {
      const r = await rows<R>(sql`
        select sa.id, sa.sale_date::text as date, (select count(*)::int from sale_items i where i.sale_id = sa.id) as items, sa.discount_total::text as disc,
          sa.total::text as total, sa.cogs::text as cogs, (sa.total - sa.cogs)::text as gp,
          (select coalesce(sum(refund),0)::text from sale_returns r where r.sale_id = sa.id) as refunds, sa.status
        from sales sa where ${dr("sa.sale_date", from, to)} order by sa.sale_date desc, sa.id desc`);
      const ok = r.filter((x) => x.status === "completed");
      return {
        title: `Sales (${period})`,
        columns: ["Sale ID", "Date", "Items", `Discounts (${sym})`, `Revenue (${sym})`, `COGS (${sym})`, `Gross profit before returns (${sym})`, `Refunds (${sym})`, "Status"],
        rows: r.map((x) => [x.id, x.date, x.items, x.disc, x.total, x.cogs, x.gp, x.refunds, x.status]),
        summary: [
          ["Completed sales", String(ok.length)],
          ["Sales revenue (completed)", M(st, sumMoney(ok.map((x) => String(x.total))))],
        ],
      };
    }
    case "sales-periodic": {
      const g = ["day", "week", "month"].includes(o.group ?? "") ? (o.group as string) : "day";
      const sales = await rows<R>(sql`
        select date_trunc(${g}, sale_date)::date::text as period, count(*)::int as n, sum(total)::text as revenue, sum(cogs)::text as cogs
        from sales where status = 'completed' and ${dr("sale_date", from, to)} group by 1`);
      const rets = await rows<R>(sql`
        select date_trunc(${g}, return_date)::date::text as period, sum(refund)::text as refunds, sum(cogs_reversed)::text as cr
        from sale_returns where ${dr("return_date", from, to)} group by 1`);
      const keys = [...new Set([...sales.map((x) => String(x.period)), ...rets.map((x) => String(x.period))])].sort().reverse();
      const sm = new Map(sales.map((x) => [String(x.period), x]));
      const rm = new Map(rets.map((x) => [String(x.period), x]));
      const p = (v: unknown) => parseFixed(String(v ?? "0"), MONEY);
      const out = keys.map((k) => {
        const a = sm.get(k);
        const b = rm.get(k);
        const rev = p(a?.revenue);
        const ref = p(b?.refunds);
        const cogs = p(a?.cogs) - p(b?.cr);
        return { k, n: Number(a?.n ?? 0), rev, ref, cogs, gp: rev - ref - cogs };
      });
      const f = (v: bigint) => formatFixed(v, MONEY);
      return {
        title: `${g === "day" ? "Daily" : g === "week" ? "Weekly (week starting Monday)" : "Monthly"} sales (${period})`,
        columns: [g === "day" ? "Date" : g === "week" ? "Week starting" : "Month starting", "Sales", `Revenue (${sym})`, `Refunds (${sym})`, `COGS (${sym})`, `Gross profit (${sym})`],
        rows: out.map((x) => [x.k, x.n, f(x.rev), f(x.ref), f(x.cogs), f(x.gp)]),
        summary: [
          ["Revenue", M(st, out.reduce((a, x) => a + x.rev, 0n))],
          ["Gross profit (estimate)", M(st, out.reduce((a, x) => a + x.gp, 0n))],
        ],
      };
    }
    case "sales-products": {
      const r = await rows<R>(sql`
        select ${LABEL} as product, p.base_unit as unit, sum(i.base_qty)::text as qty, sum(i.returned_base_qty)::text as ret, sum(i.line_total)::text as revenue,
          coalesce(sum((select sum(refund) from sale_returns r where r.sale_item_id = i.id)),0)::text as refunds,
          sum(i.cogs)::text as cogs, coalesce(sum((select sum(cogs_reversed) from sale_returns r where r.sale_item_id = i.id)),0)::text as cr
        from sale_items i join sales sa on sa.id = i.sale_id join products p on p.id = i.product_id
        where sa.status = 'completed' and ${dr("sa.sale_date", from, to)} group by p.id order by sum(i.line_total) desc`);
      const p = (v: unknown) => parseFixed(String(v), MONEY);
      const f = (v: bigint) => formatFixed(v, MONEY);
      return {
        title: `Product sales summary (${period})`,
        columns: ["Product", "Qty sold", "Unit", "Qty returned", `Revenue (${sym})`, `Refunds (${sym})`, `COGS (${sym})`, `Gross profit (${sym})`],
        rows: r.map((x) => [x.product, trimZeros(String(x.qty)), x.unit, trimZeros(String(x.ret)), x.revenue, x.refunds, f(p(x.cogs) - p(x.cr)), f(p(x.revenue) - p(x.refunds) - (p(x.cogs) - p(x.cr)))]),
        summary: [["Products sold", String(r.length)]],
      };
    }
    case "waste": {
      const r = await rows<R>(sql`
        select w.id, w.waste_date::text as date, ${LABEL} as product, w.base_qty::text as qty, p.base_unit as unit, w.reason, w.cost::text as cost, coalesce(w.batch_id::text,'') as batch,
          coalesce(w.notes,'') as notes, w.status
        from waste_records w join products p on p.id = w.product_id where ${dr("w.waste_date", from, to)} order by w.waste_date desc, w.id desc`);
      const ok = r.filter((x) => x.status === "active");
      const byReason = new Map<string, bigint>();
      for (const x of ok) byReason.set(String(x.reason), (byReason.get(String(x.reason)) ?? 0n) + parseFixed(String(x.cost), MONEY));
      return {
        title: `Waste and damaged goods (${period})`,
        columns: ["ID", "Date", "Product", "Quantity", "Unit", "Reason", `Estimated cost (${sym})`, "Batch", "Notes", "Status"],
        rows: r.map((x) => [x.id, x.date, x.product, trimZeros(String(x.qty)), x.unit, x.reason, x.cost, x.batch, x.notes, x.status]),
        summary: [["Estimated waste cost", M(st, sumMoney(ok.map((x) => String(x.cost))))], ...[...byReason].map(([k, v]) => [`Reason: ${k}`, M(st, v)] as [string, string])],
        note: "Cost is estimated at the weighted average cost when the waste was recorded.",
      };
    }
    case "expenses": {
      const r = await rows<R>(sql`
        select id, expense_date::text as date, category, description, amount::text as amount, coalesce(notes,'') as notes, status
        from expenses where ${dr("expense_date", from, to)} order by expense_date desc, id desc`);
      const ok = r.filter((x) => x.status === "active");
      const byCat = new Map<string, bigint>();
      for (const x of ok) byCat.set(String(x.category), (byCat.get(String(x.category)) ?? 0n) + parseFixed(String(x.amount), MONEY));
      return {
        title: `Operating expenses (${period})`,
        columns: ["ID", "Date", "Category", "Description", `Amount (${sym})`, "Notes", "Status"],
        rows: r.map((x) => [x.id, x.date, x.category, x.description, x.amount, x.notes, x.status]),
        summary: [["Total operating expenses", M(st, sumMoney(ok.map((x) => String(x.amount))))], ...[...byCat].map(([k, v]) => [k, M(st, v)] as [string, string])],
      };
    }
    case "financial": {
      const f = await financialSummary(from, to);
      const [inv] = await rows<R>(sql`select coalesce(sum(round(stock * avg_cost, 2)),0)::text as v from products where active`);
      const lines: [string, string][] = [
        ["Sales revenue", f.revenue],
        ["Less: refunds", f.refunds],
        ["Net revenue", f.netRevenue],
        ["Cost of goods sold (COGS, weighted average)", f.cogs],
        ["Gross profit", f.grossProfit],
        ["Operating expenses", f.opex],
        ["Estimated net profit", f.netProfit],
      ];
      const memo: [string, string][] = [
        ["Inventory purchases in period (not an expense; becomes COGS when sold)", f.purchases],
        ["Waste / write-offs in period (not deducted above)", f.waste],
        ["Inventory value today (all active products)", String(inv.v)],
      ];
      return {
        title: `Profit summary (${period})`,
        columns: ["Item", `Amount (${sym})`],
        rows: [...lines, ...memo].map(([a, b]) => [a, b]),
        summary: [
          ["Gross profit", M(st, f.grossProfit)],
          ["Estimated net profit", M(st, f.netProfit)],
        ],
        note: "These figures are estimates from the records entered in STOCKWISE. They are not a certified accounting statement or tax report.",
      };
    }
    default:
      throw new Error("Unknown report");
  }
}
