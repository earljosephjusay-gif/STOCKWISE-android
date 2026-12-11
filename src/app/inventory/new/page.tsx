"use client";

import { useLocalData } from "@/components/useLocalData";
import ProductForm from "@/components/ProductForm";
import { emptyProduct } from "@/lib/productDefaults";
import { PageHeader } from "@/components/ui";
import { listCategories, listPackagingUnits } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

export default function NewProduct() {
  const { data, error } = useLocalData(async () => {
    const [st, categories, packaging] = await Promise.all([getSettings(), listCategories(), listPackagingUnits()]);
    return { st, categories, packaging };
  }, "new-product");
  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading product form…</p>;
  const { st, categories, packaging } = data;

  return (
    <>
      <PageHeader title="Add product" subtitle="Only the name and units are required. Brand, variant, barcode and expiry tracking are optional." />
      <ProductForm categories={categories} packaging={packaging} symbol={st.currencySymbol} initial={emptyProduct(st.defaultMinStock)} />
    </>
  );
}
