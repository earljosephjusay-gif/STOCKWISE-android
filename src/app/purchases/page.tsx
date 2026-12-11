"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Tabs, { PURCHASE_TABS } from "@/components/Tabs";
import { Card, DateFilter, Empty, PageHeader, TableWrap, btnPrimary, inputCls, statusBadge, td, th } from "@/components/ui";
import { fmtMoney, formatFixed, parseFixed, QTY, MONEY } from "@/lib/fixed";
import { fmtDay, qtyDisplay } from "@/lib/format";
import { listPurchases, listSuppliers, reorderSuggestions } from "@/lib/queries";
import { getSettings, todayInTz } from "@/lib/settings";
import { useLocalData } from "@/components/useLocalData";

const DATE = /^\\d{4}-\\d{2}-\\d{2}$/;

export default function PurchasesPage() {
  return <Suspense fallback={<p className="py-8 text-center text-sm text-slate-500">Loading purchases…</p>}><PurchasesContent /></Suspense>;
}

function PurchasesContent() {
  const params = useSearchParams();
  const key = params.toString();
  const rawFrom = params.get("from") ?? "";
  const rawTo = params.get("to") ?? "";
  const from = DATE.test(rawFrom) ? rawFrom : "";
  const to = DATE.test(rawTo) ? rawTo : "";
  const supplierId = Number(params.get("supplier")) || undefined;
  const { data, error } = useLocalData(async () => {
    const st = await getSettings();
    const today = todayInTz(st.timezone);
    const [list, suppliers, reorder] = await Promise.all([
      listPurchases({ from: from || undefined, to: to || undefined, supplierId }),
      listSuppliers(),
      reorderSuggestions(today),
    ]);
    return { st, today, list, suppliers, reorder };
  }, key);

  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading purchases…</p>;
  const { st, today, list, suppliers, reorder } = data;
  const m = (v: string) => fmtMoney(v, st.currencySymbol);
  const total = list.filter((x) => x.status === "confirmed").reduce((a, x) => a + parseFixed(x.total, MONEY), 0n);
  return (
    <>
      <PageHeader
        title="Purchases & restocking"
        subtitle="Record deliveries. Confirming a purchase adds stock, updates average cost and creates movement records in one step."
        actions={<Link href="/purchases/new" className={btnPrimary}>+ New purchase</Link>}
      />
      <Tabs tabs={PURCHASE_TABS} active="/purchases" />

      <Card title={`Reorder suggestions (${reorder.length})`} className="mb-5">
        {reorder.length === 0 ? (
          <p className="text-sm text-slate-500">No products are at or below their minimum level. Set minimum stock levels on products to get suggestions.</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-slate-500">
              Recommendations only, not forecasts: they suggest bringing stock back up to <b>twice the minimum level</b>, rounded up to whole purchase units. The last-30-day sales figure is shown for context; it is not a demand prediction.
            </p>
            <TableWrap>
              <table className="min-w-full">
                <thead>
                  <tr>
                    <th className={th}>Product</th>
                    <th className={`${th} text-right`}>Stock</th>
                    <th className={`${th} text-right`}>Minimum</th>
                    <th className={`${th} text-right`}>Sold (30 days)</th>
                    <th className={th}>Suggested order</th>
                    <th className={th}></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reorder.map((r) => {
                    const need = parseFixed(r.minStock, QTY) * 2n - parseFixed(r.stock, QTY);
                    const pf = parseFixed(r.purchaseFactor, QTY);
                    const units = pf > 0n ? (need + pf - 1n) / pf : 0n;
                    return (
                      <tr key={r.id}>
                        <td className={td}>
                          {r.name}
                          <div className="text-xs text-slate-500">{[r.brand, r.variant, r.supplierHint && `last supplier: ${r.supplierHint}`].filter(Boolean).join(" · ")}</div>
                        </td>
                        <td className={`${td} text-right`}>{qtyDisplay(r.stock, r.baseUnit)}</td>
                        <td className={`${td} text-right`}>{qtyDisplay(r.minStock, r.baseUnit)}</td>
                        <td className={`${td} text-right`}>{qtyDisplay(r.sold30, r.baseUnit)}</td>
                        <td className={td}>
                          ≈ {units.toString()} {r.purchaseUnit}
                          <div className="text-xs text-slate-500">{qtyDisplay(formatFixed(units * pf, QTY), r.baseUnit)}</div>
                        </td>
                        <td className={td}>
                          <Link href={`/purchases/new?product=${r.id}`} className="text-emerald-800 hover:underline">
                            Order
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          </>
        )}
      </Card>

      <h2 className="mb-2 text-lg font-bold text-slate-900">Purchase history</h2>
      <DateFilter
        action="/purchases"
        from={from}
        to={to}
        extra={
          <label className="block text-sm font-medium text-slate-700">
            Supplier
            <select name="supplier" defaultValue={supplierId ? String(supplierId) : ""} className={`${inputCls} mt-1`}>
              <option value="">All suppliers</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        }
      />
      {list.length === 0 ? (
        <Empty title="No purchases found" text="Record a purchase to add stock to your inventory." href="/purchases/new" cta="Record a purchase" />
      ) : (
        <>
          <TableWrap>
            <table className="min-w-full">
              <thead>
                <tr>
                  <th className={th}>ID</th>
                  <th className={th}>Date</th>
                  <th className={th}>Supplier</th>
                  <th className={`${th} text-right`}>Items</th>
                  <th className={`${th} text-right`}>Total</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className={td}>
                      <Link className="font-medium text-emerald-800 hover:underline" href={`/purchases/item?id=${p.id}`}>
                        #{p.id}
                      </Link>
                    </td>
                    <td className={td}>{fmtDay(p.date)}</td>
                    <td className={td}>{p.supplier ?? "—"}</td>
                    <td className={`${td} text-right`}>{p.items}</td>
                    <td className={`${td} text-right font-semibold`}>{m(p.total)}</td>
                    <td className={td}>{statusBadge(p.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <p className="mt-2 text-sm text-slate-700">
            Confirmed purchases total: <b>{m(formatFixed(total, MONEY))}</b>
          </p>
        </>
      )}
    </>
  );
}
