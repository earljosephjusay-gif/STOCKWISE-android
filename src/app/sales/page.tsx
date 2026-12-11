import Link from "next/link";
import { DateFilter, Empty, PageHeader, TableWrap, btnPrimary, statusBadge, td, th } from "@/components/ui";
import { MONEY, fmtMoney, formatFixed, parseFixed } from "@/lib/fixed";
import { fmtDay } from "@/lib/format";
import { listSales } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
type SP = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function SalesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const st = await getSettings();
  const from = DATE.test(first(sp.from)) ? first(sp.from) : "";
  const to = DATE.test(first(sp.to)) ? first(sp.to) : "";
  const list = await listSales({ from: from || undefined, to: to || undefined });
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
                      <Link className="font-medium text-emerald-800 hover:underline" href={`/sales/${s.id}`}>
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
