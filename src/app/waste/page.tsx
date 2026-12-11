"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { sql } from "drizzle-orm";
import { useLocalData } from "@/components/useLocalData";
import { VoidButton } from "@/components/client";
import { WasteForm, type BatchOpt } from "@/components/MiscForms";
import { Badge, Card, DateFilter, Empty, PageHeader, TableWrap, td, th } from "@/components/ui";
import { MONEY, fmtMoney, formatFixed, parseFixed } from "@/lib/fixed";
import { WASTE_LABEL, fmtDay, qtyDisplay } from "@/lib/format";
import { listWaste, productOptions, rows } from "@/lib/queries";
import { getSettings, monthStart, todayInTz } from "@/lib/settings";

const DATE = /^\\d{4}-\\d{2}-\\d{2}$/;

export default function WastePage() {
  return <Suspense fallback={<p className="py-8 text-center text-sm text-slate-500">Loading waste records…</p>}><WasteContent /></Suspense>;
}

function WasteContent() {
  const params = useSearchParams();
  const key = params.toString();
  const { data, error } = useLocalData(async () => {
    const st = await getSettings();
    const today = todayInTz(st.timezone);
    const rawFrom = params.get("from") ?? "";
    const rawTo = params.get("to") ?? "";
    const from = DATE.test(rawFrom) ? rawFrom : monthStart(today);
    const to = DATE.test(rawTo) ? rawTo : today;
    const [products, list, batches] = await Promise.all([
      productOptions(today, st.nearExpiryDays),
      listWaste({ from, to }),
      rows<BatchOpt>(sql`select b.id, b.product_id as "productId", b.expiry_date::text as expiry, b.qty_remaining::text as remaining, p.base_unit as "baseUnit"
        from batches b join products p on p.id = b.product_id where b.qty_remaining > 0 order by b.expiry_date, b.id`),
    ]);
    return { st, today, from, to, products, list, batches };
  }, key);
  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading waste records…</p>;
  const { st, today, from, to, products, list, batches } = data;
  const m = (v: string | bigint) => fmtMoney(v, st.currencySymbol);
  const active = list.filter((w) => w.status === "active");
  const total = active.reduce((a, w) => a + parseFixed(w.cost, MONEY), 0n);
  const byReason = new Map<string, bigint>();
  for (const w of active) byReason.set(w.reason, (byReason.get(w.reason) ?? 0n) + parseFixed(w.cost, MONEY));

  return (
    <>
      <PageHeader title="Waste & damaged goods" subtitle="Record expired, spoiled, damaged, missing or discarded stock. Stock is reduced and a movement is saved — nothing disappears silently." />
      {products.length === 0 ? <Empty title="No products yet" text="Add products before recording waste." href="/inventory/new" cta="Add product" /> : <WasteForm products={products} batches={batches} today={today} />}
      <div className="mt-6">
        <DateFilter action="/waste" from={from} to={to} />
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Card title="Estimated waste cost">
          <p className="text-2xl font-bold text-red-700">{m(formatFixed(total, MONEY))}</p>
          <p className="text-xs text-slate-500">At weighted average cost. Not deducted from the net profit figure; shown separately.</p>
        </Card>
        <Card title="By reason">
          {byReason.size === 0 ? (
            <p className="text-sm text-slate-500">No waste recorded in this period.</p>
          ) : (
            <ul className="space-y-1 text-sm text-slate-800">
              {[...byReason].map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span>{WASTE_LABEL[k] ?? k}</span>
                  <b>{m(v)}</b>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {list.length === 0 ? null : (
        <TableWrap>
          <table className="min-w-full">
            <thead>
              <tr>
                <th className={th}>Date</th>
                <th className={th}>Product</th>
                <th className={`${th} text-right`}>Quantity</th>
                <th className={th}>Reason</th>
                <th className={`${th} text-right`}>Est. cost</th>
                <th className={th}></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((w) => (
                <tr key={w.id} className={w.status === "voided" ? "text-slate-400" : ""}>
                  <td className={td}>{fmtDay(w.date)}</td>
                  <td className={td}>
                    {w.product}
                    {w.batchId ? <span className="text-xs text-slate-500"> · batch #{w.batchId}</span> : null}
                    {w.notes ? <div className="text-xs text-slate-500">{w.notes}</div> : null}
                  </td>
                  <td className={`${td} text-right`}>{qtyDisplay(w.baseQty, w.baseUnit)}</td>
                  <td className={td}>{w.status === "voided" ? <Badge tone="red">Voided</Badge> : <Badge tone="amber">{WASTE_LABEL[w.reason] ?? w.reason}</Badge>}</td>
                  <td className={`${td} text-right font-semibold`}>{m(w.cost)}</td>
                  <td className={td}>{w.status === "active" ? <VoidButton kind="waste" id={w.id} label="Undo" warning="Puts the quantity back into stock (and its batch). The record stays in history, marked as voided." /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
