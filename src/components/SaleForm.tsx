"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitSaleAction } from "@/app/actions";
import type { Shortage } from "@/lib/errors";
import { fmtMoney, formatFixed, MONEY, QTY, fmtQty } from "@/lib/fixed";
import { baseQtyOf, lineTotalOf, scaleAmount } from "@/lib/linemath";
import { qtyDisplay } from "@/lib/format";
import type { ProductOption } from "@/lib/queries";
import { Alert, ProductSelect, ShortageList } from "./client";
import { btnGhost, btnPrimary, Field, inputCls } from "./ui";

type Line = { key: number; productId: number | null; qty: string; unit: string; price: string; discount: string };
let seq = 1;
const blank = (): Line => ({ key: seq++, productId: null, qty: "1", unit: "", price: "", discount: "0" });

export default function SaleForm({ products, today, symbol }: { products: ProductOption[]; today: string; symbol: string }) {
  const [lines, setLines] = useState<Line[]>([blank()]);
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shortages, setShortages] = useState<Shortage[]>([]);
  const [pending, start] = useTransition();
  const router = useRouter();

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const opt = (id: number | null) => products.find((p) => p.id === id);

  const pick = (key: number, p: ProductOption) => update(key, { productId: p.id, unit: p.sellingUnit, price: p.sellingPrice.replace(/\.?0+$/, "") || "0" });
  const changeUnit = (l: Line, unit: string) => {
    const p = opt(l.productId);
    if (!p) return;
    update(l.key, { unit, price: scaleAmount(l.price, p, l.unit, unit, MONEY) });
  };

  const totals = lines.map((l) => (l.productId ? lineTotalOf(l.qty, l.price || "0", l.discount || "0") : null));
  const grand = totals.reduce<bigint>((a, t) => a + (t ?? 0n), 0n);

  function submit() {
    setError(null);
    setShortages([]);
    start(async () => {
      const r = await submitSaleAction({
        saleDate: date,
        notes,
        lines: lines.filter((l) => l.productId).map((l) => ({ productId: l.productId, qty: l.qty.trim(), unit: l.unit, price: l.price.trim() || "0", discount: l.discount.trim() || "0" })),
      });
      if (!r.ok) {
        setError(r.error);
        setShortages(r.shortages ?? []);
      } else router.push(`/sales/item?id=${(r as { id: number }).id}`);
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Sale date">
          <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Notes (optional)" className="sm:col-span-2">
          <input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
        </Field>
      </div>

      <div className="space-y-3">
        {lines.map((l, i) => {
          const p = opt(l.productId);
          const base = p ? baseQtyOf(p, l.qty, l.unit) : null;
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
                    <Field label="Quantity">
                      <input inputMode="decimal" className={inputCls} value={l.qty} onChange={(e) => update(l.key, { qty: e.target.value })} />
                    </Field>
                    <Field label="Unit">
                      <select className={inputCls} value={l.unit} onChange={(e) => changeUnit(l, e.target.value)}>
                        {p.units.map((u) => (
                          <option key={u.code} value={u.code}>
                            {u.code}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={`Price per ${l.unit} (${symbol})`}>
                      <input inputMode="decimal" className={inputCls} value={l.price} onChange={(e) => update(l.key, { price: e.target.value })} />
                    </Field>
                    <Field label={`Discount (${symbol})`}>
                      <input inputMode="decimal" className={inputCls} value={l.discount} onChange={(e) => update(l.key, { discount: e.target.value })} />
                    </Field>
                  </div>
                  <p className="mt-2 flex flex-wrap justify-between gap-1 text-xs text-slate-600">
                    <span>
                      In stock: <b>{qtyDisplay(p.stock, p.baseUnit)}</b>
                      {base !== null ? ` · this line uses ${fmtQty(formatFixed(base, QTY))} ${p.baseUnit}` : ""}
                    </span>
                    <span className="text-sm font-semibold text-slate-900">Line total: {totals[i] === null ? "—" : fmtMoney(totals[i], symbol)}</span>
                  </p>
                </>
              ) : null}
            </div>
          );
        })}
      </div>

      <button type="button" className={btnGhost} onClick={() => setLines((ls) => [...ls, blank()])}>
        + Add another product
      </button>

      {error ? (
        <Alert>
          <p className="font-semibold">{error}</p>
          {shortages.length ? <ShortageList shortages={shortages} /> : null}
          {shortages.length ? <p className="mt-2 text-xs">Nothing was deducted. Adjust the quantities or restock, then try again.</p> : null}
        </Alert>
      ) : null}

      <div className="sticky bottom-16 z-10 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-lg md:bottom-4">
        <div>
          <p className="text-xs text-slate-500">Total</p>
          <p className="text-xl font-bold text-slate-900">{fmtMoney(grand, symbol)}</p>
        </div>
        <button type="button" className={btnPrimary} disabled={pending || !lines.some((l) => l.productId)} onClick={submit}>
          {pending ? "Saving…" : "Confirm sale"}
        </button>
      </div>
    </div>
  );
}
