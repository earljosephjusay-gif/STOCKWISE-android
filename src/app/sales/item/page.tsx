"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useLocalData } from "@/components/useLocalData";
import { VoidButton } from "@/components/client";
import { ReturnForm } from "@/components/MiscForms";
import { Badge, Card, PageHeader, TableWrap, btnGhost, statusBadge, td, th } from "@/components/ui";
import { MONEY, QTY, fmtMoney, fmtQty, formatFixed, parseFixed } from "@/lib/fixed";
import { fmtDateTime, fmtDay, qtyDisplay } from "@/lib/format";
import { getSale } from "@/lib/queries";
import { getSettings, todayInTz } from "@/lib/settings";

export default function SaleDetailPage() {
  return <Suspense fallback={<p className="py-8 text-center text-sm text-slate-500">Loading sale…</p>}><SaleDetailContent /></Suspense>;
}

function SaleDetailContent() {
  const params = useSearchParams();
  const key = params.toString();
  const id = Number(params.get("id"));
  const { data, error } = useLocalData(async () => {
    if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid sale ID.");
    const [st, sale] = await Promise.all([getSettings(), getSale(id)]);
    if (!sale) throw new Error("Sale not found on this device.");
    const today = todayInTz(st.timezone);
    return { st, sale, today };
  }, key);
  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading sale…</p>;
  const { st, sale, today } = data;
  const m = (v: string) => fmtMoney(v, st.currencySymbol);
  const refunds = sale.returns.reduce((a, r) => a + parseFixed(r.refund, MONEY), 0n);
  const gross = parseFixed(sale.total, MONEY) - parseFixed(sale.cogs, MONEY);
  return (
    <>
      <PageHeader title={`Sale #${sale.id}`} subtitle={`${fmtDay(sale.date)} · recorded ${fmtDateTime(sale.createdAt, st.timezone)}`} actions={<Link href="/sales" className={btnGhost}>All sales</Link>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {statusBadge(sale.status)}
        <span className="text-lg font-bold text-slate-900">{m(sale.total)}</span>
        <span className="text-sm text-slate-600">
          COGS {m(sale.cogs)} · gross profit {fmtMoney(gross, st.currencySymbol)}
          {sale.discount !== "0.00" ? ` · discounts ${m(sale.discount)}` : ""}
        </span>
      </div>
      {sale.notes ? <p className="mb-3 text-sm text-slate-700">Notes: {sale.notes}</p> : null}
      {sale.status === "voided" ? <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">Voided — reason: {sale.voidReason}. Stock was restored (see movement history).</p> : null}

      <Card title="Items">
        <div className="space-y-3">
          {sale.items.map((i) => {
            const remaining = parseFixed(i.baseQty, QTY) - parseFixed(i.returnedBaseQty, QTY);
            const units = [...new Set([i.unitEntered, i.sellingUnit, i.baseUnit])];
            return (
              <div key={i.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-900">{i.product}</p>
                    <p className="text-sm text-slate-600">
                      {fmtQty(i.qtyEntered)} {i.unitEntered} × {m(i.unitPrice)}
                      {i.discount !== "0.00" ? ` − ${m(i.discount)} discount` : ""} <span className="text-xs text-slate-500">({qtyDisplay(i.baseQty, i.baseUnit)} deducted)</span>
                    </p>
                    {parseFixed(i.returnedBaseQty, QTY) > 0n ? <Badge tone="amber">Returned {qtyDisplay(i.returnedBaseQty, i.baseUnit)}</Badge> : null}
                  </div>
                  <p className="font-semibold text-slate-900">{m(i.lineTotal)}</p>
                </div>
                {sale.status === "completed" && remaining > 0n ? (
                  <div className="mt-2">
                    <ReturnForm saleItemId={i.id} units={units} maxBase={formatFixed(remaining, QTY)} baseUnit={i.baseUnit} today={today} />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </Card>

      {sale.returns.length ? (
        <Card title="Returns" className="mt-4">
          <TableWrap>
            <table className="min-w-full">
              <thead>
                <tr>
                  <th className={th}>Date</th>
                  <th className={th}>Product</th>
                  <th className={`${th} text-right`}>Qty</th>
                  <th className={th}>Condition</th>
                  <th className={`${th} text-right`}>Refund</th>
                  <th className={th}>Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sale.returns.map((r) => (
                  <tr key={r.id}>
                    <td className={td}>{fmtDay(r.date)}</td>
                    <td className={td}>{r.product}</td>
                    <td className={`${td} text-right`}>{qtyDisplay(r.baseQty, r.baseUnit)}</td>
                    <td className={td}>{r.resalable ? <Badge tone="green">Restocked</Badge> : <Badge tone="red">Damaged — not restocked</Badge>}</td>
                    <td className={`${td} text-right`}>{m(r.refund)}</td>
                    <td className={td}>{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <p className="mt-2 text-sm text-slate-700">Total refunded: <b>{fmtMoney(refunds, st.currencySymbol)}</b></p>
        </Card>
      ) : null}

      {sale.status === "completed" && sale.returns.length === 0 ? (
        <div className="mt-4">
          <VoidButton kind="sale" id={sale.id} label="Void this sale" warning="Use this for a sale entered by mistake. Stock goes back to the batches it came from; the sale stays in history marked as voided." />
        </div>
      ) : null}
      {sale.status === "completed" && sale.returns.length > 0 ? <p className="mt-4 text-xs text-slate-500">A sale with returns cannot be voided. Record further returns on the items above.</p> : null}
    </>
  );
}
