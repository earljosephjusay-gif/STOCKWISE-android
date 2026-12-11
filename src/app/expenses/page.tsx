"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useLocalData } from "@/components/useLocalData";
import { VoidButton } from "@/components/client";
import { ExpenseForm } from "@/components/MiscForms";
import { Badge, Card, DateFilter, Empty, PageHeader, TableWrap, td, th } from "@/components/ui";
import { MONEY, fmtMoney, formatFixed, parseFixed } from "@/lib/fixed";
import { fmtDay } from "@/lib/format";
import { listExpenses } from "@/lib/queries";
import { getSettings, todayInTz, monthStart } from "@/lib/settings";

const DATE = /^\\d{4}-\\d{2}-\\d{2}$/;

export default function ExpensesPage() {
  return <Suspense fallback={<p className="py-8 text-center text-sm text-slate-500">Loading expenses…</p>}><ExpensesContent /></Suspense>;
}

function ExpensesContent() {
  const params = useSearchParams();
  const key = params.toString();
  const { data, error } = useLocalData(async () => {
    const st = await getSettings();
    const today = todayInTz(st.timezone);
    const rawFrom = params.get("from") ?? "";
    const rawTo = params.get("to") ?? "";
    const from = DATE.test(rawFrom) ? rawFrom : monthStart(today);
    const to = DATE.test(rawTo) ? rawTo : today;
    const list = await listExpenses({ from, to });
    return { st, today, from, to, list };
  }, key);
  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading expenses…</p>;
  const { st, today, from, to, list } = data;
  const m = (v: string | bigint) => fmtMoney(v, st.currencySymbol);
  const active = list.filter((e) => e.status === "active");
  const byCat = new Map<string, bigint>();
  for (const e of active) byCat.set(e.category, (byCat.get(e.category) ?? 0n) + parseFixed(e.amount, MONEY));
  const total = active.reduce((a, e) => a + parseFixed(e.amount, MONEY), 0n);

  return (
    <>
      <PageHeader title="Operating expenses" subtitle="Rent, utilities, transport and other running costs. Stock purchases are tracked under Purchases and are not counted here." />
      <ExpenseForm today={today} symbol={st.currencySymbol} />
      <div className="mt-6">
        <DateFilter action="/expenses" from={from} to={to} />
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Card title="Total for period">
          <p className="text-2xl font-bold text-slate-900">{m(formatFixed(total, MONEY))}</p>
          <p className="text-xs text-slate-500">{active.length} expense(s), voided ones excluded</p>
        </Card>
        <Card title="By category">
          {byCat.size === 0 ? (
            <p className="text-sm text-slate-500">Nothing recorded in this period.</p>
          ) : (
            <ul className="space-y-1 text-sm text-slate-800">
              {[...byCat].sort((a, b) => (b[1] > a[1] ? 1 : -1)).map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span>{k}</span>
                  <b>{m(v)}</b>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {list.length === 0 ? (
        <Empty title="No expenses in this period" />
      ) : (
        <TableWrap>
          <table className="min-w-full">
            <thead>
              <tr>
                <th className={th}>Date</th>
                <th className={th}>Category</th>
                <th className={th}>Description</th>
                <th className={`${th} text-right`}>Amount</th>
                <th className={th}></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((e) => (
                <tr key={e.id} className={e.status === "voided" ? "text-slate-400 line-through" : ""}>
                  <td className={td}>{fmtDay(e.date)}</td>
                  <td className={td}>{e.category}</td>
                  <td className={td}>
                    {e.description}
                    {e.notes ? <div className="text-xs text-slate-500">{e.notes}</div> : null}
                    {e.status === "voided" ? <div className="no-underline"><Badge tone="red">Voided: {e.voidReason}</Badge></div> : null}
                  </td>
                  <td className={`${td} text-right font-semibold`}>{m(e.amount)}</td>
                  <td className={td}>{e.status === "active" ? <VoidButton kind="expense" id={e.id} warning="The expense stays in history, marked as voided, and is excluded from totals." /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
