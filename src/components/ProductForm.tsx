"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveProductAction } from "@/app/actions";
import { BASE_UNIT, FAMILIES, FAMILY_LABEL, STANDARD_UNITS, type Family } from "@/lib/units";
import type { ProductFormValues } from "@/lib/productDefaults";
import { Alert } from "./client";
import { btnGhost, btnPrimary, Field, inputCls } from "./ui";

const FAMILY_DEFAULT: Record<Family, string> = { count: "pcs", weight: "kg", volume: "L" };

export default function ProductForm({
  categories,
  packaging,
  symbol,
  initial,
  productId,
}: {
  categories: { id: number; name: string }[];
  packaging: { code: string; label: string }[];
  symbol: string;
  initial: ProductFormValues;
  productId?: number;
}) {
  const [v, setV] = useState<ProductFormValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = <K extends keyof ProductFormValues>(k: K, val: ProductFormValues[K]) => {
    setSaved(false);
    setV((p) => ({ ...p, [k]: val }));
  };

  const base = BASE_UNIT[v.family];
  const units = [
    ...Object.entries(STANDARD_UNITS).filter(([, u]) => u.family === v.family).map(([code, u]) => ({ code, label: u.label })),
    ...packaging.map((p) => ({ code: p.code, label: `${p.label} (set contents)` })),
  ];
  const isPack = (code: string) => !(code in STANDARD_UNITS);

  function changeFamily(f: Family) {
    setV((p) => ({ ...p, family: f, purchaseUnit: FAMILY_DEFAULT[f], sellingUnit: FAMILY_DEFAULT[f], purchaseFactor: "", sellingFactor: "" }));
  }

  function save() {
    setError(null);
    setSaved(false);
    start(async () => {
      const r = await saveProductAction(productId ?? null, {
        name: v.name,
        categoryId: v.categoryId ? Number(v.categoryId) : null,
        brand: v.brand,
        variant: v.variant,
        sku: v.sku,
        family: v.family,
        purchaseUnit: v.purchaseUnit,
        purchaseFactor: isPack(v.purchaseUnit) ? v.purchaseFactor.trim() : null,
        sellingUnit: v.sellingUnit,
        sellingFactor: isPack(v.sellingUnit) ? v.sellingFactor.trim() : null,
        purchaseCost: v.purchaseCost.trim() || "0",
        sellingPrice: v.isSupply ? "0" : v.sellingPrice.trim() || "0",
        minStock: v.minStock.trim() || "0",
        trackExpiry: v.trackExpiry,
        isSupply: v.isSupply,
        notes: v.notes,
        active: v.active,
      });
      if (!r.ok) setError(r.error);
      else if (productId) {
        setSaved(true);
        window.location.reload();
      } else router.push(`/inventory/item?id=${(r as { id: number }).id}`);
    });
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Product</h2>
        <Field label="Product name *">
          <input className={inputCls} value={v.name} onChange={(e) => set("name", e.target.value)} maxLength={120} required />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category">
            <select className={inputCls} value={v.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
              <option value="">— none —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Brand (optional)">
            <input className={inputCls} value={v.brand} onChange={(e) => set("brand", e.target.value)} maxLength={80} />
          </Field>
          <Field label="Variant / size (optional)" hint="Different brands or sizes are separate products with separate stock.">
            <input className={inputCls} value={v.variant} onChange={(e) => set("variant", e.target.value)} maxLength={80} placeholder="e.g. 500 mL" />
          </Field>
          <Field label="SKU / barcode (optional)">
            <input className={inputCls} value={v.sku} onChange={(e) => set("sku", e.target.value)} maxLength={64} />
          </Field>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">How it is measured</h2>
        <Field label="Measured by" hint={`Stock is kept in ${base}. You can still buy and sell in other compatible units.`}>
          <select className={inputCls} value={v.family} onChange={(e) => changeFamily(e.target.value as Family)} disabled={!!productId && false}>
            {FAMILIES.map((f) => (
              <option key={f} value={f}>
                {FAMILY_LABEL[f]}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Field label="Purchase unit (how you buy it)">
              <select className={inputCls} value={v.purchaseUnit} onChange={(e) => set("purchaseUnit", e.target.value)}>
                {units.map((u) => (
                  <option key={u.code} value={u.code}>
                    {u.code} — {u.label}
                  </option>
                ))}
              </select>
            </Field>
            {isPack(v.purchaseUnit) ? (
              <Field label={`1 ${v.purchaseUnit} contains how many ${base}? *`}>
                <input inputMode="decimal" className={inputCls} value={v.purchaseFactor} onChange={(e) => set("purchaseFactor", e.target.value)} placeholder={v.family === "count" ? "e.g. 24" : "e.g. 25000"} />
              </Field>
            ) : null}
          </div>
          <div className="space-y-2">
            <Field label="Selling unit (how you sell it)">
              <select className={inputCls} value={v.sellingUnit} onChange={(e) => set("sellingUnit", e.target.value)}>
                {units.map((u) => (
                  <option key={u.code} value={u.code}>
                    {u.code} — {u.label}
                  </option>
                ))}
              </select>
            </Field>
            {isPack(v.sellingUnit) ? (
              <Field label={`1 ${v.sellingUnit} contains how many ${base}? *`}>
                <input inputMode="decimal" className={inputCls} value={v.sellingFactor} onChange={(e) => set("sellingFactor", e.target.value)} />
              </Field>
            ) : null}
          </div>
        </div>
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-1 h-4 w-4" checked={v.isSupply} onChange={(e) => set("isSupply", e.target.checked)} />
          <span>
            <b>Store supply</b> — used by the business, not sold to customers (e.g. plastic bags, cleaning supplies).
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-1 h-4 w-4" checked={v.trackExpiry} onChange={(e) => set("trackExpiry", e.target.checked)} />
          <span>
            <b>Track expiry dates</b> — keep separate batches with their own expiry date (dairy, eggs, meat, produce, canned goods…). Sales use the earliest-expiring batch first (FEFO).
          </span>
        </label>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Prices and stock level</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={`Usual purchase cost per ${v.purchaseUnit} (${symbol})`} hint="Prefilled on purchases. Real cost comes from each purchase.">
            <input inputMode="decimal" className={inputCls} value={v.purchaseCost} onChange={(e) => set("purchaseCost", e.target.value)} />
          </Field>
          {!v.isSupply ? (
            <Field label={`Selling price per ${v.sellingUnit} (${symbol})`}>
              <input inputMode="decimal" className={inputCls} value={v.sellingPrice} onChange={(e) => set("sellingPrice", e.target.value)} />
            </Field>
          ) : null}
          <Field label={`Minimum stock level (in ${v.sellingUnit})`} hint="You are alerted when stock falls to this level.">
            <input inputMode="decimal" className={inputCls} value={v.minStock} onChange={(e) => set("minStock", e.target.value)} />
          </Field>
        </div>
        <Field label="Notes (optional)">
          <textarea className={inputCls} rows={2} value={v.notes} onChange={(e) => set("notes", e.target.value)} maxLength={500} />
        </Field>
        {productId ? (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" className="h-4 w-4" checked={v.active} onChange={(e) => set("active", e.target.checked)} />
            Active (inactive products are hidden from sales and purchases but keep their history)
          </label>
        ) : (
          <p className="text-xs text-slate-500">Opening stock is added by recording a purchase, so every unit of stock has a cost and a movement record.</p>
        )}
      </section>

      {error ? <Alert>{error}</Alert> : null}
      {saved ? <Alert kind="success">Product saved.</Alert> : null}
      <div className="flex gap-2">
        <button className={btnPrimary} disabled={pending}>
          {pending ? "Saving…" : productId ? "Save changes" : "Create product"}
        </button>
        <button type="button" className={btnGhost} onClick={() => router.back()}>
          Cancel
        </button>
      </div>
    </form>
  );
}
