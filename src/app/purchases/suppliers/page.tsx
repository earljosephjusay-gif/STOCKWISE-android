import Tabs, { PURCHASE_TABS } from "@/components/Tabs";
import { SupplierManager } from "@/components/SettingsClients";
import { PageHeader } from "@/components/ui";
import { listSuppliers } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const suppliers = await listSuppliers();
  return (
    <>
      <PageHeader title="Suppliers" subtitle="Optional. Link purchases to a supplier to see supplier totals in reports." />
      <Tabs tabs={PURCHASE_TABS} active="/purchases/suppliers" />
      <SupplierManager suppliers={suppliers} />
    </>
  );
}
