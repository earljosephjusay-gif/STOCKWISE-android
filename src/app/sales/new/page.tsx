"use client";

import { useLocalData } from "@/components/useLocalData";
import SaleForm from "@/components/SaleForm";
import { Empty, PageHeader } from "@/components/ui";
import { productOptions } from "@/lib/queries";
import { getSettings, todayInTz } from "@/lib/settings";

export default function NewSale() {
  const { data, error } = useLocalData(async () => {
    const st = await getSettings();
    const today = todayInTz(st.timezone);
    const products = (await productOptions(today, st.nearExpiryDays)).filter((p) => !p.isSupply);
    return { st, today, products };
  }, "new-sale");
  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading sale form…</p>;
  const { st, today, products } = data;

  return (
    <>
      <PageHeader title="New sale" subtitle="Add the items sold. Quantities can be entered in any compatible unit (for example 500 g of rice priced per kg)." />
      {products.length === 0 ? (
        <Empty title="No products to sell yet" text="Add products and record a purchase to bring stock in first." href="/inventory/new" cta="Add product" />
      ) : (
        <SaleForm products={products} today={today} symbol={st.currencySymbol} />
      )}
    </>
  );
}
