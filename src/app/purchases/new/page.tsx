import PurchaseForm from "@/components/PurchaseForm";
import { Empty, PageHeader } from "@/components/ui";
import { listSuppliers, productOptions } from "@/lib/queries";
import { getSettings, todayInTz } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function NewPurchase({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const st = await getSettings();
  const today = todayInTz(st.timezone);
  const [products, suppliers] = await Promise.all([productOptions(today, st.nearExpiryDays), listSuppliers()]);
  const pid = Number(Array.isArray(sp.product) ? sp.product[0] : sp.product) || undefined;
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
