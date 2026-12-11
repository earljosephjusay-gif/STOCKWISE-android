"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { submitCountAction } from "@/app/actions";
import { divRound, fmtQty, formatFixed, parseFixed, QTY } from "@/lib/fixed";
import { qtyDisplay } from "@/lib/format";
import { attempt, baseQtyOf, factorOf } from "@/lib/linemath";
import type { ProductOption } from "@/lib/queries";
import { Alert } from "./client";
import { btnGhost, btnPrimary, inputCls } from "./ui";

export type CountProduct = ProductOption & { category: string };
type Entry = { unit: string; counted: string };

export default function CountForm({ products, categories }: { products: CountProduct[]; categories: string[] }) {
  const [step, setStep] = useState<"select" | "count" | "review" | "done">("select");
  const [sel, setSel] = useState<Record<number, Entry>>({});
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [reason, setReason] = useState("Physical stock count");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ adjusted: number; unchanged: number } | null>(null);
  const [pending, start] = useTransition();

  const shown = useMemo(() => products.filter((p) => (!q || p.label.toLowerCase().includes(q.toLowerCase())) && (!cat || p.category === cat)), [products, q, cat]);
  const chosen = products.filter((p) => sel[p.id]);

  const toggle = (p: CountProduct) =>
    setSel((s) => {
      const n = { ...s };
      if (n[p.id]) delete n[p.id];
      else n[p.id] = { unit: p.sellingUnit, counted: "" };
      return n;
    });

  const rows = chosen.map((p) => {
    const e = sel[p.id];
    const counted = e.counted.trim() === "" ? null : baseQtyOf(p, e.counted, e.unit);
    const recorded = parseFixed(p.stock, QTY);
    return { p, e, counted, recorded, diff: counted === null ? null : counted - recorded, invalid: e.counted.trim() !== "" && counted === null };
  });
  const entered = rows.filter((r) => r.counted !== null);
  const discrepancies = entered.filter((r) => r.diff !== 0n);
  const recordedIn = (p: CountProduct, unit: string) => attempt(() => fmtQty(formatFixed(divRound(parseFixed(p.stock, QTY) * 1000n, parseFixed(factorOf(p, unit), QTY)), QTY)));

  function apply() {
    setError(null);
    start(async () => {
      const r = await submitCountAction({
        reason,
        confirmed,
        lines: entered.map((x) => ({ productId: x.p.id, countedQty: x.e.counted.trim(), unit: x.e.unit, expectedBase: x.p.stock })),
      });
      if (!r.ok) setError(r.error);
      else {
        setResult(r as unknown as { adjusted: number; unchanged: number });
        setStep("done");
      }
    });
  }

  if (step === "done" && result)
    return (
      <div className="space-y-3">
        <Alert kind="success">
          Count recorded: {result.adjusted} product(s) adjusted, {result.unchanged} matched the records. Every change was saved as a stock adjustment and an inventory movement.
        </Alert>
        <div className="flex gap-2">
          <Link href="/inventory/movements" className={btnPrimary}>
            View movement history
          </Link>
          <Link href="/inventory" className={btnGhost}>
            Back to inventory
          </Link>
        </div>
      </div>
    );

  return (
    <div className="space-y-4">
      <ol className="flex gap-2 text-xs font-medium text-slate-500">
        {[
          ["select", "1. Select products"],
          ["count", "2. Enter counts"],
          ["review", "3. Review & confirm"],
        ].map(([k, l]) => (
          <li key={k} className={`rounded-full px-3 py-1 ${step === k ? "bg-emerald-700 text-white" : "bg-white ring-1 ring-slate-200"}`}>
            {l}
          </li>
        ))}
      </ol>

      {step === "select" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input className={`${inputCls} flex-1`} placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className={`${inputCls} sm:w-56`} value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnGhost} onClick={() => setSel((s) => ({ ...s, ...Object.fromEntries(shown.map((p) => [p.id, s[p.id] ?? { unit: p.sellingUnit, counted: "" }])) }))}>
              Select all shown ({shown.length})
            </button>
            <button type="button" className={btnGhost} onClick={() => setSel({})}>
              Clear
            </button>
          </div>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {shown.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5">
                  <input type="checkbox" className="h-5 w-5" checked={!!sel[p.id]} onChange={() => toggle(p)} />
                  <span className="flex-1 text-sm text-slate-800">{p.label}</span>
                  <span className="text-xs text-slate-500">{qtyDisplay(p.stock, p.baseUnit)}</span>
                </label>
              </li>
            ))}
            {shown.length === 0 ? <li className="p-4 text-sm text-slate-500">No products match.</li> : null}
          </ul>
          <button className={btnPrimary} disabled={chosen.length === 0} onClick={() => setStep("count")}>
            Continue with {chosen.length} product(s)
          </button>
        </div>
      ) : null}

      {step === "count" ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Count what is physically on the shelf and in storage. Leave a row blank to skip it.</p>
          {rows.map(({ p, e, counted, diff, invalid }) => (
            <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="font-medium text-slate-900">{p.label}</p>
              <p className="text-xs text-slate-500">
                Recorded: {recordedIn(p, e.unit) ?? "—"} {e.unit} ({qtyDisplay(p.stock, p.baseUnit)})
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input inputMode="decimal" className={`${inputCls} ${invalid ? "border-red-400" : ""}`} placeholder="Counted" value={e.counted} onChange={(ev) => setSel((s) => ({ ...s, [p.id]: { ...e, counted: ev.target.value } }))} />
                <select className={inputCls} value={e.unit} onChange={(ev) => setSel((s) => ({ ...s, [p.id]: { ...e, unit: ev.target.value } }))}>
                  {p.units.map((u) => (
                    <option key={u.code}>{u.code}</option>
                  ))}
                </select>
              </div>
              {invalid ? <p className="mt-1 text-xs text-red-700">Enter a valid number (max 3 decimals).</p> : null}
              {counted !== null && diff !== null ? (
                <p className={`mt-1 text-xs font-medium ${diff === 0n ? "text-emerald-700" : "text-amber-700"}`}>
                  {diff === 0n ? "Matches the records" : `Difference: ${diff > 0n ? "+" : ""}${qtyDisplay(formatFixed(diff, QTY), p.baseUnit)}`}
                </p>
              ) : null}
            </div>
          ))}
          <div className="flex gap-2">
            <button className={btnGhost} onClick={() => setStep("select")}>
              Back
            </button>
            <button className={btnPrimary} disabled={entered.length === 0 || rows.some((r) => r.invalid)} onClick={() => setStep("review")}>
              Review differences
            </button>
          </div>
        </div>
      ) : null}

      {step === "review" ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-700">
            {entered.length} counted · <b>{discrepancies.length}</b> with differences · {entered.length - discrepancies.length} match.
          </p>
          {discrepancies.length ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="min-w-full text-sm text-slate-800">
                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Product</th>
                    <th className="px-3 py-2">Recorded</th>
                    <th className="px-3 py-2">Counted</th>
                    <th className="px-3 py-2">Difference</th>
                  </tr>
                </thead>
                <tbody>
                  {discrepancies.map(({ p, counted, diff, recorded }) => (
                    <tr key={p.id} className="border-t border-slate-100">
                      <td className="px-3 py-2">{p.label}</td>
                      <td className="px-3 py-2">{qtyDisplay(formatFixed(recorded, QTY), p.baseUnit)}</td>
                      <td className="px-3 py-2">{qtyDisplay(formatFixed(counted!, QTY), p.baseUnit)}</td>
                      <td className={`px-3 py-2 font-semibold ${diff! < 0n ? "text-red-700" : "text-emerald-700"}`}>
                        {diff! > 0n ? "+" : ""}
                        {qtyDisplay(formatFixed(diff!, QTY), p.baseUnit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Alert kind="info">All counted quantities match the records. Nothing will change.</Alert>
          )}
          <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for adjustment (required)" maxLength={300} />
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            I confirm that these counts are correct and that stock should be adjusted. Each change will be saved in the movement history.
          </label>
          {error ? <Alert>{error}</Alert> : null}
          <div className="flex gap-2">
            <button className={btnGhost} onClick={() => setStep("count")}>
              Back
            </button>
            <button className={btnPrimary} disabled={!confirmed || pending || !reason.trim()} onClick={apply}>
              {pending ? "Applying…" : "Apply adjustments"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
