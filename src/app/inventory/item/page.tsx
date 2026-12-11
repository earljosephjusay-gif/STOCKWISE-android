"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useLocalData } from "@/components/useLocalData";
import ProductForm from "@/components/ProductForm";
import type { ProductFormValues } from "@/lib/productDefaults";
import { Badge, btnGhost, btnPrimary, Card, PageHeader, Stat, TableWrap, td, th } from "@/components/ui";
import { divRound, fmtMoney, fmtQty, formatFixed, parseFixed, QTY, trimZeros } from "@/lib/fixed";
import { fmtDateTime, fmtDay, MOVE_LABEL, qtyDisplay, daysUntil } from "@/lib/format";
import { getProductRow, listCategories, listMovements, listPackagingUnits, productBatches, stockStatus } from "@/lib/queries";
import { getSettings, todayInTz } from "@/lib/settings";
import { STANDARD_UNITS, type Family } from "@/lib/units";
import { StatusBadges } from "@/components/StatusBadges";

export default function ProductDetailPage() {
  return <Suspense fallback={<p className="py-8 text-center text-sm text-slate-500">Loading product…</p>}><ProductDetailContent /></Suspense>;
}

function ProductDetailContent() {
  const params = useSearchParams();
  const key = params.toString();
  const id = Number(params.get("id"));
  const { data, error } = useLocalData(async () => {
    if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid product ID.");
    const st = await getSettings();
    const today = todayInTz(st.timezone);
    const p = await getProductRow(id, today, st.nearExpiryDays);
    if (!p) throw new Error("Product not found on this device.");
    const [cats, packaging, batches, moves] = await Promise.all([
      listCategories(), listPackagingUnits(), productBatches(id),
      listMovements({ productId: id, limit: 40 }, st.timezone),
    ]);
    return { st, today, p, cats, packaging, batches, moves };
  }, key);
  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading product…</p>;
  const { st, today, p, cats, packaging, batches, moves } = data;
  const m = (v: string) => fmtMoney(v, st.currencySymbol);
  const f3 = (v: string) => parseFixed(v, QTY);
  const isPack = (c: string) => !(c in STANDARD_UNITS);
  const minInSelling = trimZeros(formatFixed(divRound(f3(p.minStock) * 1000n, f3(p.sellingFactor)), QTY));
  const initial: ProductFormValues = {
    name: p.name,
    categoryId: p.categoryId ? String(p.categoryId) : "",
    brand: p.brand ?? "",
    variant: p.variant ?? "",
    sku: p.sku ?? "",
    family: p.family as Family,
    purchaseUnit: p.purchaseUnit,
    purchaseFactor: isPack(p.purchaseUnit) ? trimZeros(p.purchaseFactor) : "",
    sellingUnit: p.sellingUnit,
    sellingFactor: isPack(p.sellingUnit) ? trimZeros(p.sellingFactor) : "",
    purchaseCost: trimZeros(p.purchaseCost),
    sellingPrice: trimZeros(p.sellingPrice),
    minStock: minInSelling === "0" ? "" : minInSelling,
    trackExpiry: p.trackExpiry,
    isSupply: p.isSupply,
    notes: p.notes ?? "",
    active: p.active,
  };
  const inPurchase = trimZeros(formatFixed(divRound(f3(p.stock) * 1000n, f3(p.purchaseFactor)), QTY));
  const status = stockStatus(p);

  return (
    <>
      <PageHeader
        title={`${p.name}${p.brand ? ` – ${p.brand}` : ""}${p.variant ? ` (${p.variant})` : ""}`}
        subtitle={[p.categoryName, p.sku && `SKU ${p.sku}`].filter(Boolean).join(" · ") || undefined}
        actions={
          <>
            <Link href={`/purchases/new?product=${p.id}`} className={btnPrimary}>
              Receive stock
            </Link>
            <Link href="/waste" className={btnGhost}>
              Record waste
            </Link>
          </>
        }
      />
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <StatusBadges p={p} />
        {!p.active ? <Badge tone="slate">Inactive</Badge> : null}
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="In stock" value={qtyDisplay(p.stock, p.baseUnit)} tone={status === "out" ? "red" : status === "low" ? "amber" : undefined} hint={p.baseUnit !== "pcs" || p.purchaseUnit !== "pcs" ? `${fmtQty(p.stock)} ${p.baseUnit}${p.purchaseUnit !== p.baseUnit && p.purchaseFactor !== "1.000" ? ` ≈ ${inPurchase} ${p.purchaseUnit}` : ""}` : undefined} />
        <Stat label="Minimum level" value={qtyDisplay(p.minStock, p.baseUnit)} />
        <Stat label="Avg cost" value={`${fmtMoney(p.avgCost, st.currencySymbol, 4)}/${p.baseUnit}`} hint={`Value ${m(p.value)}`} />
        <Stat label="Selling price" value={p.isSupply ? "Not sold" : `${m(p.sellingPrice)}/${p.sellingUnit}`} hint={`1 ${p.purchaseUnit} = ${fmtQty(p.purchaseFactor)} ${p.baseUnit}`} />
      </div>

      {p.trackExpiry ? (
        <Card title="Batches (earliest expiry is used first — FEFO)" className="mb-5">
          {batches.length === 0 ? (
            <p className="text-sm text-slate-500">No batches yet. Batches are created when you record a purchase of this product.</p>
          ) : (
            <TableWrap>
              <table className="min-w-full">
                <thead>
                  <tr>
                    <th className={th}>Batch</th>
                    <th className={th}>Received</th>
                    <th className={th}>Expires</th>
                    <th className={`${th} text-right`}>Received qty</th>
                    <th className={`${th} text-right`}>Remaining</th>
                    <th className={th}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {batches.map((b) => {
                    const d = daysUntil(b.expiryDate, today);
                    const empty = parseFixed(b.qtyRemaining, QTY) === 0n;
                    return (
                      <tr key={b.id} className={empty ? "text-slate-400" : ""}>
                        <td className={td}>#{b.id}</td>
                        <td className={td}>{fmtDay(b.dateReceived)}</td>
                        <td className={td}>{fmtDay(b.expiryDate)}</td>
                        <td className={`${td} text-right`}>{qtyDisplay(b.qtyReceived, p.baseUnit)}</td>
                        <td className={`${td} text-right font-semibold`}>{qtyDisplay(b.qtyRemaining, p.baseUnit)}</td>
                        <td className={td}>{empty ? <Badge>Used up</Badge> : d < 0 ? <Badge tone="red">Expired {-d}d ago</Badge> : d <= st.nearExpiryDays ? <Badge tone="amber">Expires in {d}d</Badge> : <Badge tone="green">{d}d left</Badge>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Card>
      ) : null}

      <Card title="Recent stock movements" className="mb-5" action={<Link className="text-sm text-emerald-800 hover:underline" href={`/inventory/movements?product=${p.id}`}>View all</Link>}>
        {moves.length === 0 ? (
          <p className="text-sm text-slate-500">No stock movements yet.</p>
        ) : (
          <TableWrap>
            <table className="min-w-full">
              <thead>
                <tr>
                  <th className={th}>When</th>
                  <th className={th}>Type</th>
                  <th className={`${th} text-right`}>Change</th>
                  <th className={`${th} text-right`}>Before → After</th>
                  <th className={th}>Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {moves.map((x) => (
                  <tr key={x.id}>
                    <td className={td}>{fmtDateTime(x.at, st.timezone)}</td>
                    <td className={td}>{MOVE_LABEL[x.type] ?? x.type}</td>
                    <td className={`${td} text-right font-semibold ${x.qtyChange.startsWith("-") ? "text-red-700" : "text-emerald-700"}`}>{fmtQty(x.qtyChange)}</td>
                    <td className={`${td} text-right`}>
                      {fmtQty(x.prevQty)} → {fmtQty(x.newQty)} {x.baseUnit}
                    </td>
                    <td className={td}>{x.reason ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      <h2 className="mb-3 text-lg font-bold text-slate-900">Edit product</h2>
      <ProductForm categories={cats} packaging={packaging} symbol={st.currencySymbol} initial={initial} productId={p.id} />
    </>
  );
}
