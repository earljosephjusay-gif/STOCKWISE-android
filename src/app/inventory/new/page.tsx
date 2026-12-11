import ProductForm from "@/components/ProductForm";
import { emptyProduct } from "@/lib/productDefaults";
import { PageHeader } from "@/components/ui";
import { listCategories, listPackagingUnits } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function NewProduct() {
  const [st, categories, packaging] = await Promise.all([getSettings(), listCategories(), listPackagingUnits()]);
  return (
    <>
      <PageHeader title="Add product" subtitle="Only the name and units are required. Brand, variant, barcode and expiry tracking are optional." />
      <ProductForm categories={categories} packaging={packaging} symbol={st.currencySymbol} initial={emptyProduct(st.defaultMinStock)} />
    </>
  );
}
