"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useLocalData } from "@/components/useLocalData";
import PurchaseForm from "@/components/PurchaseForm";
import { Empty, PageHeader } from "@/components/ui";
import { listSuppliers, productOptions } from "@/lib/queries";
import { getSettings, todayInTz } from "@/lib/settings";

export default function NewPurchase() {
  return <Suspense fallback={<p className="py-8 text-center text-sm text-slate-500">Loading purchase form…</p>}><NewPurchaseContent /></Suspense>;
}

function NewPurchaseContent() {
  const params = useSearchParams();
  const pid = Number(params.get("product")) || undefined;
  const key = params.toString();
  const { data, error } = useLocalData(async () => {
    const st = await getSettings();
    const today = todayInTz(st.timezone);
    const [products, suppliers] = await Promise.all([productOptions(today, st.nearExpiryDays), listSuppliers()]);
    return { st, today, products, suppliers };
  }, key);
  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading purchase form…</p>;
  const { st, today, products, suppliers } = data;

  return (
    <>
      <PageHeader title="Record purchase / delivery" subtitle="Enter what you received in the unit you bought it in. STOCKWISE converts it to the product’s stock unit automatically." />
      {products.length === 0 ? (
        <Empty title="Add a product first" text="Purchases add stock to existing products." href="/inventory/new" cta="Add product" />
      ) : (
        <PurchaseForm products={products} suppliers={suppliers.filter((s) => s.active)} today={today} symbol={st.currencySymbol} initialProductId={pid} />
      )}
    </>
  );
}
