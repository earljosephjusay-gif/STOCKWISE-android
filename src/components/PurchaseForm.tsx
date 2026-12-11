"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitPurchaseAction } from "@/app/actions";
import { COST4, fmtMoney, fmtQty, formatFixed, parseFixed, QTY } from "@/lib/fixed";
import { attempt, baseQtyOf, factorOf, scaleAmount } from "@/lib/linemath";
import { lineMoneyFromCost4 } from "@/lib/fixed";
import type { ProductOption } from "@/lib/queries";
import { Alert, ProductSelect } from "./client";
import { btnGhost, btnPrimary, Field, inputCls } from "./ui";

type Line = { key: number; productId: number | null; qty: string; unit: string; cost: string; expiry: string };
let seq = 1;
const blank = (): Line => ({ key: seq++, productId: null, qty: "1", unit: "", cost: "", expiry: "" });

export default function PurchaseForm({
  products,
  suppliers,
  today,
  symbol,
  initialProductId,
}: {
  products: ProductOption[];
  suppliers: { id: number; name: string }[];
  today: string;
  symbol: string;
  initialProductId?: number;
}) {
  const init = products.find((p) => p.id === initialProductId);
  const [lines, setLines] = useState<Line[]>([
    init ? { ...blank(), productId: init.id, unit: init.purchaseUnit, cost: init.purchaseCost.replace(/\.?0+$/, "") || "" } : blank(),
  ]);
  const [date, setDate] = useState(today);
  const [supplierId, setSupplierId] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const opt = (id: number | null) => products.find((p) => p.id === id);
  const pick = (key: number, p: ProductOption) => update(key, { productId: p.id, unit: p.purchaseUnit, cost: p.purchaseCost.replace(/\.?0+$/, "") || "" });
  const changeUnit = (l: Line, unit: string) => {
    const p = opt(l.productId);
    if (p) update(l.key, { unit, cost: scaleAmount(l.cost, p, l.unit, unit, COST4) });
  };
  const lineTotal = (l: Line) => attempt(() => lineMoneyFromCost4(parseFixed(l.qty, QTY), parseFixed(l.cost || "0", COST4)));
  const grand = lines.reduce<bigint>((a, l) => a + (l.productId ? (lineTotal(l) ?? 0n) : 0n), 0n);

  function submit() {
    setError(null);
    start(async () => {
      const r = await submitPurchaseAction({
        purchaseDate: date,
        supplierId: supplierId ? Number(supplierId) : null,
        notes,
        lines: lines
          .filter((l) => l.productId)
          .map((l) => ({ productId: l.productId, qty: l.qty.trim(), unit: l.unit, unitCost: l.cost.trim() || "0", expiryDate: l.expiry || null })),
      });
      if (!r.ok) setError(r.error);
      else router.push(`/purchases/item?id=${(r as { id: number }).id}`);
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Purchase date">
          <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Supplier (optional)">
          <select className={inputCls} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">— none —</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Notes (optional)">
          <input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
        </Field>
      </div>

      {lines.map((l, i) => {
        const p = opt(l.productId);
        const base = p ? baseQtyOf(p, l.qty, l.unit) : null;
        const total = lineTotal(l);
        return (
          <div key={l.key} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-slate-500">Item {i + 1}</span>
              {lines.length > 1 ? (
                <button type="button" className="text-sm text-red-700" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                  Remove
                </button>
              ) : null}
            </div>
            <ProductSelect options={products} value={l.productId} onChange={(o) => pick(l.key, o)} />
            {p ? (
              <>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Field label="Quantity received">
                    <input inputMode="decimal" className={inputCls} value={l.qty} onChange={(e) => update(l.key, { qty: e.target.value })} />
                  </Field>
                  <Field label="Purchase unit">
                    <select className={inputCls} value={l.unit} onChange={(e) => changeUnit(l, e.target.value)}>
                      {p.units.map((u) => (
                        <option key={u.code} value={u.code}>
                          {u.code}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={`Cost per ${l.unit} (${symbol})`}>
                    <input inputMode="decimal" className={inputCls} value={l.cost} onChange={(e) => update(l.key, { cost: e.target.value })} />
                  </Field>
                  {p.trackExpiry ? (
                    <Field label="Expiration date">
                      <input type="date" className={inputCls} value={l.expiry} onChange={(e) => update(l.key, { expiry: e.target.value })} />
                    </Field>
                  ) : null}
                </div>
                <p className="mt-2 flex flex-wrap justify-between gap-1 text-xs text-slate-600">
                  <span>
                    {fmtQty(l.qty || "0")} {l.unit}
                    {l.unit !== p.baseUnit ? ` (1 ${l.unit} = ${fmtQty(factorOf(p, l.unit))} ${p.baseUnit})` : ""}
                    {base !== null ? ` → adds ${fmtQty(formatFixed(base, QTY))} ${p.baseUnit} to stock` : ""}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">Line cost: {total === null ? "—" : fmtMoney(total, symbol)}</span>
                </p>
                {p.trackExpiry ? <p className="mt-1 text-xs text-amber-700">This product tracks expiry: a separate batch will be created.</p> : null}
              </>
            ) : null}
          </div>
        );
      })}

      <button type="button" className={btnGhost} onClick={() => setLines((ls) => [...ls, blank()])}>
        + Add another product
      </button>
      {error ? <Alert>{error}</Alert> : null}
      <div className="sticky bottom-16 z-10 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-lg md:bottom-4">
        <div>
          <p className="text-xs text-slate-500">Total purchase cost</p>
          <p className="text-xl font-bold text-slate-900">{fmtMoney(grand, symbol)}</p>
        </div>
        <button type="button" className={btnPrimary} disabled={pending || !lines.some((l) => l.productId)} onClick={submit}>
          {pending ? "Saving…" : "Confirm purchase"}
        </button>
      </div>
    </div>
  );
}
