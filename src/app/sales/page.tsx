"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { DateFilter, Empty, PageHeader, TableWrap, btnPrimary, statusBadge, td, th } from "@/components/ui";
import { MONEY, fmtMoney, formatFixed, parseFixed } from "@/lib/fixed";
import { fmtDay } from "@/lib/format";
import { listSales } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { useLocalData } from "@/components/useLocalData";

const DATE = /^\\d{4}-\\d{2}-\\d{2}$/;

export default function SalesPage() {
  return <Suspense fallback={<p className="py-8 text-center text-sm text-slate-500">Loading sales…</p>}><SalesContent /></Suspense>;
}

function SalesContent() {
  const params = useSearchParams();
  const key = params.toString();
  const rawFrom = params.get("from") ?? "";
  const rawTo = params.get("to") ?? "";
  const from = DATE.test(rawFrom) ? rawFrom : "";
  const to = DATE.test(rawTo) ? rawTo : "";
  const { data, error } = useLocalData(async () => {
    const st = await getSettings();
    const list = await listSales({ from: from || undefined, to: to || undefined });
    return { st, list };
  }, key);

  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading sales…</p>;
  const { st, list } = data;
  const m = (v: string) => fmtMoney(v, st.currencySymbol);
  const ok = list.filter((s) => s.status === "completed");
  const sum = (k: "total" | "cogs" | "refunds") => ok.reduce((a, s) => a + parseFixed(s[k], MONEY), 0n);
  return (
    <>
      <PageHeader
        title="Sales"
        subtitle="Record what you sold. Stock is checked and deducted for every item, or the whole sale is rejected."
        actions={<Link href="/sales/new" className={btnPrimary}>+ New sale</Link>}
      />
      <DateFilter action="/sales" from={from} to={to} />
      {list.length === 0 ? (
        <Empty title="No sales found" text="Recorded sales appear here with their revenue, cost and status." href="/sales/new" cta="Record a sale" />
      ) : (
        <>
          <TableWrap>
            <table className="min-w-full">
              <thead>
                <tr>
                  <th className={th}>Sale</th>
                  <th className={th}>Date</th>
                  <th className={`${th} text-right`}>Items</th>
                  <th className={`${th} text-right`}>Revenue</th>
                  <th className={`${th} text-right`}>Refunds</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className={td}>
                      <Link className="font-medium text-emerald-800 hover:underline" href={`/sales/item?id=${s.id}`}>
                        #{s.id}
                      </Link>
                    </td>
                    <td className={td}>{fmtDay(s.date)}</td>
                    <td className={`${td} text-right`}>{s.items}</td>
                    <td className={`${td} text-right font-semibold`}>{m(s.total)}</td>
                    <td className={`${td} text-right`}>{s.refunds === "0.00" ? "—" : m(s.refunds)}</td>
                    <td className={td}>{statusBadge(s.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <p className="mt-2 text-sm text-slate-700">
            Completed: <b>{ok.length}</b> sales · revenue <b>{m(formatFixed(sum("total"), MONEY))}</b> · refunds {m(formatFixed(sum("refunds"), MONEY))} · COGS {m(formatFixed(sum("cogs"), MONEY))}
          </p>
        </>
      )}
    </>
  );
}
