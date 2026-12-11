"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useLocalData } from "@/components/useLocalData";
import { Card, Empty, PageHeader, TableWrap, btnGhost, btnPrimary, inputCls, td, th } from "@/components/ui";
import { REPORT_TYPES, defaultRange, runReport } from "@/lib/reports";
import { toCsv } from "@/lib/csv";
import { getSettings } from "@/lib/settings";

const DATE = /^\\d{4}-\\d{2}-\\d{2}$/;

export default function ReportsPage() {
  return <Suspense fallback={<p className="py-8 text-center text-sm text-slate-500">Loading reports…</p>}><ReportsContent /></Suspense>;
}

function ReportsContent() {
  const params = useSearchParams();
  const key = params.toString();
  const { data, error } = useLocalData(async () => {
    const st = await getSettings();
    const def = defaultRange(st);
    const rawType = params.get("type") ?? "financial";
    const type = REPORT_TYPES.some((r) => r.id === rawType) ? rawType : "financial";
    const meta = REPORT_TYPES.find((r) => r.id === type)!;
    const rawFrom = params.get("from") ?? "";
    const rawTo = params.get("to") ?? "";
    const from = DATE.test(rawFrom) ? rawFrom : def.from;
    const to = DATE.test(rawTo) ? rawTo : def.to;
    const rawGroup = params.get("group") ?? "day";
    const group = ["day", "week", "month"].includes(rawGroup) ? rawGroup : "day";
    const report = await runReport(type, { from, to, group }, st);
    return { st, type, meta, from, to, group, report };
  }, key);
  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading reports…</p>;
  const { st, type, meta, from, to, group, report } = data;
  const groups = [...new Set(REPORT_TYPES.map((r) => r.group))];
  function downloadCsv() {
    const csv = toCsv(report.columns, report.rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `stockwise-${type}-${from}_${to}.csv`;
    anchor.click();
    window.URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHeader title="Reports" subtitle="Built from your saved records. Export any report as CSV (spreadsheet-safe). A CSV report is not a full backup — use Settings → Backup for that." />
      <form className="mb-4 grid gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-[2fr_1fr_1fr_auto_auto] sm:items-end">
        <label className="text-sm font-medium text-slate-700">
          Report
          <select name="type" defaultValue={type} className={`${inputCls} mt-1`}>
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {REPORT_TYPES.filter((r) => r.group === g).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {meta.dated ? (
          <>
            <label className="text-sm font-medium text-slate-700">
              From
              <input type="date" name="from" defaultValue={from} className={`${inputCls} mt-1`} />
            </label>
            <label className="text-sm font-medium text-slate-700">
              To
              <input type="date" name="to" defaultValue={to} className={`${inputCls} mt-1`} />
            </label>
          </>
        ) : (
          <div className="hidden sm:col-span-2 sm:block" />
        )}
        {type === "sales-periodic" ? (
          <label className="text-sm font-medium text-slate-700 sm:col-span-5">
            Group by
            <select name="group" defaultValue={group} className={`${inputCls} mt-1 sm:w-48`}>
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
            </select>
          </label>
        ) : null}
        <button className={btnPrimary}>Show</button>
        <button type="button" className={btnGhost} onClick={downloadCsv}>Export CSV</button>
      </form>

      <h2 className="mb-2 text-lg font-bold text-slate-900">{report.title}</h2>
      {report.summary.length ? (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {report.summary.map(([k, v]) => (
            <Card key={k}>
              <p className="text-xs font-medium uppercase text-slate-500">{k}</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{v}</p>
            </Card>
          ))}
        </div>
      ) : null}
      {report.rows.length === 0 ? (
        <Empty title="No records for this report" text="Nothing matches the selected period yet." />
      ) : (
        <TableWrap>
          <table className="min-w-full">
            <thead>
              <tr>
                {report.columns.map((c) => (
                  <th key={c} className={th}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className={`${td} ${typeof c === "number" || /^-?[\d,]+(\.\d+)?$/.test(String(c ?? "")) ? "text-right tabular-nums" : ""}`}>
                      {c === null || c === "" ? "—" : String(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      {report.note ? <p className="mt-3 text-xs text-slate-500">{report.note}</p> : null}
    </>
  );
}
