import SaleForm from "@/components/SaleForm";
import { Empty, PageHeader } from "@/components/ui";
import { productOptions } from "@/lib/queries";
import { getSettings, todayInTz } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function NewSale() {
  const st = await getSettings();
  const today = todayInTz(st.timezone);
  const products = (await productOptions(today, st.nearExpiryDays)).filter((p) => !p.isSupply);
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
