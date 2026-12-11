"use client";

import { useLocalData } from "@/components/useLocalData";
import Tabs, { PURCHASE_TABS } from "@/components/Tabs";
import { SupplierManager } from "@/components/SettingsClients";
import { PageHeader } from "@/components/ui";
import { listSuppliers } from "@/lib/queries";

export default function SuppliersPage() {
  const { data, error } = useLocalData(() => listSuppliers(), "suppliers");
  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading suppliers…</p>;
  return (
    <>
      <PageHeader title="Suppliers" subtitle="Optional. Link purchases to a supplier to see supplier totals in reports." />
      <Tabs tabs={PURCHASE_TABS} active="/purchases/suppliers" />
      <SupplierManager suppliers={data} />
    </>
  );
}
