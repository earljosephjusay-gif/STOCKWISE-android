"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Card, Empty, PageHeader, Stat, TableWrap, td, th } from "@/components/ui";
import { fmtMoney, parseFixed, MONEY } from "@/lib/fixed";
import { fmtDateTime, fmtDay } from "@/lib/format";
import { getDashboard } from "@/lib/queries";

type DashboardData = Awaited<ReturnType<typeof getDashboard>>;

export default function Dashboard() {
  const [d, setD] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getDashboard().then((data) => { if (active) setD(data); }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : "Could not load the dashboard.");
    });
    return () => { active = false; };
  }, []);

  if (error) return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p>;
  if (!d) return <p className="py-8 text-center text-sm text-slate-500">Loading STOCKWISE…</p>;
  const sym = d.settings.currencySymbol;
  const m = (v: string) => fmtMoney(v, sym);
  const { today, week, month } = d.summaries;
  const empty = d.inv.total === 0;
  const max = Math.max(...d.chart.map((c) => Number(c.total)), 0);
  const profitTone = (v: string) => (parseFixed(v, MONEY) < 0n ? "red" : "green");

  const rows: [string, keyof typeof today, boolean?][] = [
    ["Sales revenue", "revenue"],
    ["Refunds", "refunds"],
    ["Cost of goods sold", "cogs"],
    ["Gross profit", "grossProfit", true],
    ["Operating expenses", "opex"],
    ["Estimated net profit", "netProfit", true],
    ["Inventory purchases (not an expense)", "purchases"],
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`${d.settings.businessName} · ${fmtDay(d.today)}`}
        actions={
          <>
            <Link href="/sales/new" className="inline-flex rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">
              New sale
            </Link>
            <Link href="/purchases/new" className="inline-flex rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Receive stock
            </Link>
          </>
        }
      />

      {empty ? (
        <Empty
          title="Welcome to STOCKWISE — your store has no products yet"
          text="Start by adding your products. Then record a purchase to bring in your opening stock, and you can begin recording sales. Everything on this dashboard is calculated from the records you save."
          href="/inventory/new"
          cta="Add your first product"
        />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Inventory value" value={m(d.inv.value)} hint="at weighted average cost" />
            <Stat label="Active products" value={String(d.inv.active)} />
            <Stat label="Sales this month" value={m(month.netRevenue)} hint="after refunds" />
            <Stat label="Net profit (month, est.)" value={m(month.netProfit)} tone={profitTone(month.netProfit)} />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Link href="/inventory?status=low">
              <Stat label="Low stock" value={String(d.inv.low)} tone={d.inv.low ? "amber" : undefined} hint="at or below minimum" />
            </Link>
            <Link href="/inventory?status=out">
              <Stat label="Out of stock" value={String(d.inv.out)} tone={d.inv.out ? "red" : undefined} />
            </Link>
            <Link href="/inventory?status=near">
              <Stat label="Near expiry" value={String(d.inv.near)} tone={d.inv.near ? "amber" : undefined} hint={`within ${d.settings.nearExpiryDays} days`} />
            </Link>
            <Link href="/inventory?status=expired">
              <Stat label="Expired (in stock)" value={String(d.inv.expired)} tone={d.inv.expired ? "red" : undefined} hint="record under Waste" />
            </Link>
          </div>

          <Card title="Financial summary (estimates from recorded data)">
            <TableWrap>
              <table className="min-w-full">
                <thead>
                  <tr>
                    <th className={th}></th>
                    <th className={`${th} text-right`}>Today</th>
                    <th className={`${th} text-right`}>This week</th>
                    <th className={`${th} text-right`}>This month</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map(([label, key, bold]) => (
                    <tr key={key} className={bold ? "bg-emerald-50/50 font-semibold" : ""}>
                      <td className={td}>{label}</td>
                      <td className={`${td} text-right`}>{m(today[key])}</td>
                      <td className={`${td} text-right`}>{m(week[key])}</td>
                      <td className={`${td} text-right`}>{m(month[key])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            <p className="mt-2 text-xs text-slate-500">
              Gross profit = sales − refunds − COGS. Net profit = gross profit − operating expenses. Stock purchases are not expenses; they become cost of goods sold when the stock is sold. Not an accounting
              or tax statement.
            </p>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Sales — last 14 days">
              {max === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">No sales recorded in the last 14 days.</p>
              ) : (
                <div className="flex h-40 items-end gap-1" role="img" aria-label="Daily sales for the last 14 days">
                  {d.chart.map((c) => (
                    <div key={c.date} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${fmtDay(c.date)}: ${m(c.total)}`}>
                      <div className="w-full rounded-t bg-emerald-600" style={{ height: `${Number(c.total) > 0 ? Math.max(4, (Number(c.total) / max) * 100) : 0}%` }} />
                      <span className="text-[9px] text-slate-500">{c.date.slice(8)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card title="Recent transactions">
              {d.recent.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">No transactions yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {d.recent.map((r) => (
                    <li key={`${r.kind}${r.id}`}>
                      <Link href={r.href} className="flex items-center justify-between gap-2 py-2 text-sm hover:bg-slate-50">
                        <span>
                          <span className="font-medium text-slate-900">
                            {r.kind} #{r.id}
                          </span>{" "}
                          {r.status === "voided" ? <Badge tone="red">Voided</Badge> : null}
                          <span className="block text-xs text-slate-500">{fmtDateTime(r.at, d.settings.timezone)}</span>
                        </span>
                        <span className="font-semibold text-slate-800">{m(r.amount)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
