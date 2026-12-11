"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { voidExpenseAction, voidPurchaseAction, voidSaleAction, voidWasteAction } from "@/app/actions";
import type { Shortage } from "@/lib/errors";
import type { ProductOption } from "@/lib/queries";
import { btnDanger, btnGhost, inputCls } from "./ui";
import { qtyDisplay } from "@/lib/format";

export function Alert({ kind = "error", children }: { kind?: "error" | "success" | "info"; children: React.ReactNode }) {
  const cls = kind === "error" ? "border-red-200 bg-red-50 text-red-800" : kind === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-sky-200 bg-sky-50 text-sky-800";
  return (
    <div role={kind === "error" ? "alert" : "status"} className={`rounded-lg border px-3 py-2.5 text-sm ${cls}`}>
      {children}
    </div>
  );
}

export function ShortageList({ shortages }: { shortages: Shortage[] }) {
  return (
    <div className="mt-2 overflow-x-auto rounded-lg border border-red-200 bg-white">
      <table className="min-w-full text-sm text-slate-800">
        <thead>
          <tr className="bg-red-50 text-left text-xs uppercase text-red-800">
            <th className="px-3 py-2">Product</th>
            <th className="px-3 py-2">Required</th>
            <th className="px-3 py-2">Available</th>
            <th className="px-3 py-2">Short by</th>
          </tr>
        </thead>
        <tbody>
          {shortages.map((s) => (
            <tr key={s.productId} className="border-t border-red-100">
              <td className="px-3 py-2">
                {s.name}
                {s.note ? <div className="text-xs text-amber-700">{s.note}</div> : null}
              </td>
              <td className="px-3 py-2">{qtyDisplay(s.required, s.unit)}</td>
              <td className="px-3 py-2">{qtyDisplay(s.available, s.unit)}</td>
              <td className="px-3 py-2 font-semibold text-red-700">{qtyDisplay(s.shortage, s.unit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Searchable product picker that works well on touch screens. */
export function ProductSelect({ options, value, onChange }: { options: ProductOption[]; value: number | null; onChange: (o: ProductOption) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const sel = options.find((o) => o.id === value);
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    return options.filter((o) => !t || o.label.toLowerCase().includes(t)).slice(0, 40);
  }, [q, options]);
  return (
    <div className="relative">
      <input
        className={inputCls}
        value={open ? q : (sel?.label ?? "")}
        placeholder="Search product…"
        onFocus={() => {
          setOpen(true);
          setQ("");
        }}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        aria-label="Product"
        autoComplete="off"
      />
      {open ? (
        <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {matches.length === 0 ? <li className="px-3 py-2 text-sm text-slate-500">No matching products</li> : null}
          {matches.map((o) => (
            <li
              key={o.id}
              onPointerDown={(e) => {
                e.preventDefault();
                onChange(o);
                setOpen(false);
              }}
              className="cursor-pointer border-b border-slate-100 px-3 py-2 text-sm text-slate-800 last:border-0 hover:bg-emerald-50"
            >
              <div className="font-medium">{o.label}</div>
              <div className="text-xs text-slate-500">In stock: {qtyDisplay(o.stock, o.baseUnit)}</div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

const VOID_ACTIONS = { purchase: voidPurchaseAction, sale: voidSaleAction, waste: voidWasteAction, expense: voidExpenseAction } as const;

/** Traceable correction: requires a reason, never deletes. */
export function VoidButton({ kind, id, label = "Void", warning }: { kind: keyof typeof VOID_ACTIONS; id: number; label?: string; warning?: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  if (!open) {
    return (
      <button type="button" className={btnDanger} onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  }
  return (
    <div className="w-full max-w-md space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
      <p className="text-sm text-red-900">{warning ?? "This reverses the record and any stock it changed. The original stays in history, marked as voided."}</p>
      <input className={inputCls} placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
      {error ? <Alert>{error}</Alert> : null}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending || reason.trim().length < 1}
          className={btnDanger}
          onClick={() =>
            start(async () => {
              const r = await VOID_ACTIONS[kind]({ id, reason });
              if (!r.ok) setError(r.error);
              else {
                setOpen(false);
                router.refresh();
              }
            })
          }
        >
          {pending ? "Working…" : "Confirm void"}
        </button>
        <button type="button" className={btnGhost} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
