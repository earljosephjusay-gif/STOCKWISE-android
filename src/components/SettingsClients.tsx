"use client";

import { useRef, useState, useTransition } from "react";
import {
  addCategoryAction,
  addUnitAction,
  deleteCategoryAction,
  deleteUnitAction,
  renameCategoryAction,
  saveSettingsAction,
  saveSupplierAction,
} from "@/app/actions";
import type { AppSettings } from "@/lib/settings";
import { exportBackup, restoreBackup } from "@/lib/backup";
import { REPORT_TYPES, defaultRange, runReport } from "@/lib/reports";
import { getSettings } from "@/lib/settings";
import { toCsv } from "@/lib/csv";
import { Alert } from "./client";
import { btnDanger, btnGhost, btnPrimary, Field, inputCls } from "./ui";

export function SettingsForm({ s }: { s: AppSettings }) {
  const [v, setV] = useState({ ...s, nearExpiryDays: String(s.nearExpiryDays) });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v, val: string) => setV((p) => ({ ...p, [k]: val }));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveSettingsAction({ ...v, nearExpiryDays: Number(v.nearExpiryDays) });
          setMsg(r.ok ? { ok: true, text: "Settings saved." } : { ok: false, text: r.error });
          if (r.ok) window.location.reload();
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Business name *">
          <input className={inputCls} value={v.businessName} onChange={(e) => set("businessName", e.target.value)} />
        </Field>
        <Field label="Business type">
          <input className={inputCls} value={v.businessType} onChange={(e) => set("businessType", e.target.value)} />
        </Field>
        <Field label="Address">
          <input className={inputCls} value={v.address} onChange={(e) => set("address", e.target.value)} />
        </Field>
        <Field label="Phone">
          <input className={inputCls} value={v.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label="Currency symbol">
          <input className={inputCls} value={v.currencySymbol} onChange={(e) => set("currencySymbol", e.target.value)} maxLength={5} />
        </Field>
        <Field label="Currency code">
          <input className={inputCls} value={v.currencyCode} onChange={(e) => set("currencyCode", e.target.value)} maxLength={5} />
        </Field>
        <Field label="Time zone" hint="Used to decide what “today” means for sales, expiry and reports.">
          <input className={inputCls} value={v.timezone} onChange={(e) => set("timezone", e.target.value)} />
        </Field>
        <Field label="Default minimum stock for new products">
          <input inputMode="decimal" className={inputCls} value={v.defaultMinStock} onChange={(e) => set("defaultMinStock", e.target.value)} />
        </Field>
        <Field label="Near-expiry warning (days before expiry)">
          <input inputMode="numeric" className={inputCls} value={v.nearExpiryDays} onChange={(e) => set("nearExpiryDays", e.target.value)} />
        </Field>
      </div>
      {msg ? <Alert kind={msg.ok ? "success" : "error"}>{msg.text}</Alert> : null}
      <button className={btnPrimary} disabled={pending}>
        {pending ? "Saving…" : "Save settings"}
      </button>
    </form>
  );
}

export function CategoryManager({ categories }: { categories: { id: number; name: string; products: number }[] }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [edit, setEdit] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Failed");
      else {
        setEditing(null);
        setName("");
        router.refresh();
      }
    });
  return (
    <div className="space-y-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go(() => addCategoryAction(name));
        }}
      >
        <input className={inputCls} placeholder="New category name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        <button className={btnPrimary} disabled={pending || !name.trim()}>
          Add
        </button>
      </form>
      {error ? <Alert>{error}</Alert> : null}
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {categories.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
            {editing === c.id ? (
              <>
                <input className={`${inputCls} flex-1`} value={edit} onChange={(e) => setEdit(e.target.value)} />
                <button className={btnPrimary} disabled={pending} onClick={() => go(() => renameCategoryAction(c.id, edit))}>
                  Save
                </button>
                <button className={btnGhost} onClick={() => setEditing(null)}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                <span className="flex-1 text-sm text-slate-800">
                  {c.name} <span className="text-xs text-slate-500">({c.products} products)</span>
                </span>
                <button
                  className={btnGhost}
                  onClick={() => {
                    setEditing(c.id);
                    setEdit(c.name);
                  }}
                >
                  Rename
                </button>
                <button className={btnDanger} disabled={pending} onClick={() => go(() => deleteCategoryAction(c.id))}>
                  Delete
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function UnitManager({ packaging }: { packaging: { code: string; label: string }[] }) {
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Failed");
      else {
        setCode("");
        setLabel("");
        router.refresh();
      }
    });
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        Standard units (pcs, dozen, g, kg, mL, L) have fixed conversions and can only be used with compatible products — kilograms are never silently converted to liters. Packaging units
        (pack, carton, sack…) get their contents per product, e.g. “1 carton = 24 pcs”.
      </p>
      <form
        className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          go(() => addUnitAction({ code, label: label || code }));
        }}
      >
        <input className={inputCls} placeholder="Unit code (e.g. crate)" value={code} onChange={(e) => setCode(e.target.value)} maxLength={20} />
        <input className={inputCls} placeholder="Label (e.g. Crate)" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} />
        <button className={btnPrimary} disabled={pending || !code.trim()}>
          Add packaging unit
        </button>
      </form>
      {error ? <Alert>{error}</Alert> : null}
      <div className="flex flex-wrap gap-2">
        {packaging.map((u) => (
          <span key={u.code} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-slate-800">
            {u.label} <code className="text-xs text-slate-500">{u.code}</code>
            <button className="text-red-700" aria-label={`Remove ${u.label}`} disabled={pending} onClick={() => go(() => deleteUnitAction(u.code))}>
              ×
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}

export function SupplierManager({ suppliers }: { suppliers: { id: number; name: string; contact: string | null; phone: string | null; notes: string | null; active: boolean }[] }) {
  const blank = { id: null as number | null, name: "", contact: "", phone: "", notes: "", active: true };
  const [f, setF] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const save = (data: typeof blank) =>
    start(async () => {
      setError(null);
      const r = await saveSupplierAction(data);
      if (!r.ok) setError(r.error);
      else {
        setF(blank);
        router.refresh();
      }
    });
  return (
    <div className="space-y-4">
      <form
        className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          save(f);
        }}
      >
        <p className="text-sm font-semibold text-slate-700">{f.id ? "Edit supplier" : "Add supplier"}</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <input className={inputCls} placeholder="Supplier name *" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={120} />
          <input className={inputCls} placeholder="Contact person" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} maxLength={120} />
          <input className={inputCls} placeholder="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} maxLength={40} />
        </div>
        <input className={inputCls} placeholder="Notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={500} />
        {error ? <Alert>{error}</Alert> : null}
        <div className="flex gap-2">
          <button className={btnPrimary} disabled={pending || !f.name.trim()}>
            {f.id ? "Save supplier" : "Add supplier"}
          </button>
          {f.id ? (
            <button type="button" className={btnGhost} onClick={() => setF(blank)}>
              Cancel
            </button>
          ) : null}
        </div>
      </form>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {suppliers.length === 0 ? <li className="p-4 text-sm text-slate-500">No suppliers yet. Suppliers are optional.</li> : null}
        {suppliers.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
            <div className="flex-1">
              <p className={`text-sm font-medium ${s.active ? "text-slate-900" : "text-slate-400 line-through"}`}>{s.name}</p>
              <p className="text-xs text-slate-500">{[s.contact, s.phone, s.notes].filter(Boolean).join(" · ")}</p>
            </div>
            <button className={btnGhost} onClick={() => setF({ id: s.id, name: s.name, contact: s.contact ?? "", phone: s.phone ?? "", notes: s.notes ?? "", active: s.active })}>
              Edit
            </button>
            <button className={btnGhost} disabled={pending} onClick={() => save({ id: s.id, name: s.name, contact: s.contact ?? "", phone: s.phone ?? "", notes: s.notes ?? "", active: !s.active })}>
              {s.active ? "Deactivate" : "Reactivate"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BackupRestore() {
  const [file, setFile] = useState<File | null>(null);
  const [typed, setTyped] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  async function downloadBackup() {
    setDownloadBusy(true);
    setMsg(null);
    try {
      const backup = await exportBackup();
      const stamp = backup.exportedAt.slice(0, 19).replace(/[:T]/g, "-");
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `stockwise-backup-${stamp}.json`;
      anchor.click();
      window.URL.revokeObjectURL(url);
      setMsg({ ok: true, text: "Backup prepared. Keep this file somewhere safe." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setDownloadBusy(false);
    }
  }
  async function restore() {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const text = await file.text();
      let backup: unknown;
      try {
        backup = JSON.parse(text);
      } catch {
        throw new Error("The selected file is not valid JSON, so it is not a STOCKWISE backup.");
      }
      const result = await restoreBackup(backup);
      const data = { ok: true, counts: result.counts };
      const c = data.counts ?? {};
      setMsg({ ok: true, text: `Restore complete: ${c.products ?? 0} products, ${c.sales ?? 0} sales, ${c.purchases ?? 0} purchases, ${c.inventoryMovements ?? 0} stock movements restored.` });
      setFile(null);
      setTyped("");
      if (input.current) input.current.value = "";
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-semibold text-slate-900">Create a backup</h3>
        <p className="mt-1 text-sm text-slate-600">
          A complete backup file (JSON) of products, categories, suppliers, purchases, sales, returns, expenses, batches, waste, stock counts and the full movement history. Keep it somewhere safe —
          it contains private business records.
        </p>
        <button type="button" onClick={downloadBackup} disabled={downloadBusy} className={`${btnPrimary} mt-3`}>
          {downloadBusy ? "Preparing backup…" : "Download full backup"}
        </button>
      </div>
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
        <h3 className="font-semibold text-amber-900">Restore from a backup</h3>
        <p className="mt-1 text-sm text-amber-900">
          Restoring <b>replaces all current data</b>. The file is validated first (format, version, checksum, every record). If anything is wrong, nothing is changed. Download a backup of your
          current data before restoring.
        </p>
        <input ref={input} type="file" accept="application/json,.json" className="mt-3 block w-full text-sm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <label className="mt-3 block text-sm text-amber-900">
          Type <b>RESTORE</b> to confirm
          <input className={`${inputCls} mt-1`} value={typed} onChange={(e) => setTyped(e.target.value)} />
        </label>
        <button className={`${btnDanger} mt-3`} disabled={!file || typed !== "RESTORE" || busy} onClick={restore}>
          {busy ? "Restoring…" : "Replace my data with this backup"}
        </button>
      </div>
      {msg ? <Alert kind={msg.ok ? "success" : "error"}>{msg.text}</Alert> : null}
    </div>
  );
}

export function ReportExports() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download(type: string) {
    setBusy(type);
    setError(null);
    try {
      const st = await getSettings();
      const range = defaultRange(st);
      const report = await runReport(type, { ...range, group: "day" }, st);
      const csv = toCsv(report.columns, report.rows);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `stockwise-${type}-${range.from}_${range.to}.csv`;
      anchor.click();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not export this report.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {REPORT_TYPES.map((report) => (
          <button key={report.id} type="button" className={btnGhost} disabled={busy !== null} onClick={() => download(report.id)}>
            {busy === report.id ? "Preparing…" : report.label}
          </button>
        ))}
      </div>
      {error ? <Alert>{error}</Alert> : null}
    </div>
  );
}