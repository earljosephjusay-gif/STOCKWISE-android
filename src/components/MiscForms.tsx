"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitExpenseAction, submitReturnAction, submitWasteAction } from "@/app/actions";
import { qtyDisplay, WASTE_LABEL, fmtDay } from "@/lib/format";
import { fmtQty } from "@/lib/fixed";
import { baseQtyOf } from "@/lib/linemath";
import type { ProductOption } from "@/lib/queries";
import { EXPENSE_CATEGORIES, WASTE_REASONS } from "@/lib/validation";
import { Alert, ProductSelect } from "./client";
import { btnGhost, btnPrimary, Field, inputCls } from "./ui";

export type BatchOpt = { id: number; productId: number; expiry: string; remaining: string; baseUnit: string };

export function WasteForm({ products, batches, today }: { products: ProductOption[]; batches: BatchOpt[]; today: string }) {
  const [productId, setProductId] = useState<number | null>(null);
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState("");
  const [reason, setReason] = useState<string>("expired");
  const [date, setDate] = useState(today);
  const [batchId, setBatchId] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const p = products.find((x) => x.id === productId);
  const pb = batches.filter((b) => b.productId === productId);
  const base = p ? baseQtyOf(p, qty, unit) : null;

  function submit() {
    setError(null);
    setOk(null);
    start(async () => {
      const r = await submitWasteAction({ productId, qty: qty.trim(), unit, reason, wasteDate: date, batchId: batchId ? Number(batchId) : null, notes });
      if (!r.ok) setError(r.error);
      else {
        setOk(`Recorded. Estimated cost: ${(r as unknown as { cost: string }).cost}. Stock was reduced and a movement was saved.`);
        setQty("");
        setNotes("");
        setBatchId("");
        router.refresh();
      }
    });
  }

  return (
    <form
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Field label="Product">
        <ProductSelect
          options={products}
          value={productId}
          onChange={(o) => {
            setProductId(o.id);
            setUnit(o.sellingUnit);
            setBatchId("");
          }}
        />
      </Field>
      {p ? (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Field label="Quantity">
              <input inputMode="decimal" className={inputCls} value={qty} onChange={(e) => setQty(e.target.value)} required />
            </Field>
            <Field label="Unit">
              <select className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value)}>
                {p.units.map((u) => (
                  <option key={u.code}>{u.code}</option>
                ))}
              </select>
            </Field>
            <Field label="Reason">
              <select className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}>
                {WASTE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {WASTE_LABEL[r]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date">
              <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>
          {p.trackExpiry ? (
            <Field label="Batch" hint="Leave on automatic to take from the earliest-expiring batch first.">
              <select className={inputCls} value={batchId} onChange={(e) => setBatchId(e.target.value)}>
                <option value="">Automatic (earliest expiry first)</option>
                {pb.map((b) => (
                  <option key={b.id} value={b.id}>
                    Batch #{b.id} · expires {fmtDay(b.expiry)} · {qtyDisplay(b.remaining, b.baseUnit)} left
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field label="Notes (optional)">
            <input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
          </Field>
          <p className="text-xs text-slate-600">
            On hand: <b>{qtyDisplay(p.stock, p.baseUnit)}</b>
            {base !== null ? ` · removing ${fmtQty(base)} ${p.baseUnit}` : ""}
          </p>
        </>
      ) : null}
      {error ? <Alert>{error}</Alert> : null}
      {ok ? <Alert kind="success">{ok}</Alert> : null}
      <button className={btnPrimary} disabled={pending || !p}>
        {pending ? "Saving…" : "Record waste"}
      </button>
    </form>
  );
}

export function ExpenseForm({ today, symbol }: { today: string; symbol: string }) {
  const [category, setCategory] = useState<string>("Electricity");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();

  function submit() {
    setError(null);
    setOk(false);
    start(async () => {
      const r = await submitExpenseAction({ category, amount: amount.trim(), expenseDate: date, description, notes });
      if (!r.ok) setError(r.error);
      else {
        setOk(true);
        setAmount("");
        setDescription("");
        setNotes("");
        router.refresh();
      }
    });
  }
  return (
    <form
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <p className="text-xs text-slate-500">For operating costs only (rent, utilities…). Stock purchases belong under Purchases so they are not counted twice.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Field label="Category">
          <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label={`Amount (${symbol})`}>
          <input inputMode="decimal" className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        <Field label="Date" className="col-span-2 sm:col-span-1">
          <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Description" className="col-span-2 sm:col-span-1">
          <input className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} required />
        </Field>
      </div>
      <Field label="Notes (optional)">
        <input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      </Field>
      {error ? <Alert>{error}</Alert> : null}
      {ok ? <Alert kind="success">Expense recorded.</Alert> : null}
      <button className={btnPrimary} disabled={pending}>
        {pending ? "Saving…" : "Add expense"}
      </button>
    </form>
  );
}

export function ReturnForm({
  saleItemId,
  units,
  maxBase,
  baseUnit,
  today,
}: {
  saleItemId: number;
  units: string[];
  maxBase: string;
  baseUnit: string;
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState(units[0]);
  const [resalable, setResalable] = useState(true);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  if (!open)
    return (
      <button type="button" className={btnGhost} onClick={() => setOpen(true)}>
        Record return
      </button>
    );
  return (
    <div className="mt-2 w-full space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs text-slate-600">Can still be returned: {qtyDisplay(maxBase, baseUnit)}</p>
      <div className="grid grid-cols-2 gap-2">
        <input inputMode="decimal" className={inputCls} placeholder="Quantity" value={qty} onChange={(e) => setQty(e.target.value)} />
        <select className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value)}>
          {units.map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </div>
      <select className={inputCls} value={resalable ? "yes" : "no"} onChange={(e) => setResalable(e.target.value === "yes")}>
        <option value="yes">Good condition — return to stock (resellable)</option>
        <option value="no">Damaged / unsuitable — refund but do NOT restock</option>
      </select>
      <input className={inputCls} placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
      {error ? <Alert>{error}</Alert> : null}
      <div className="flex gap-2">
        <button
          type="button"
          className={btnPrimary}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await submitReturnAction({ saleItemId, qty: qty.trim(), unit, resalable, reason, returnDate: today });
              if (!r.ok) setError(r.error);
              else {
                setOpen(false);
                router.refresh();
              }
            })
          }
        >
          {pending ? "Saving…" : "Save return"}
        </button>
        <button type="button" className={btnGhost} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
