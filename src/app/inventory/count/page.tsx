"use client";

import { useLocalData } from "@/components/useLocalData";
import CountForm, { type CountProduct } from "@/components/CountForm";
import Tabs, { INVENTORY_TABS } from "@/components/Tabs";
import { Card, PageHeader, TableWrap, td, th } from "@/components/ui";
import { fmtQty } from "@/lib/fixed";
import { fmtDateTime } from "@/lib/format";
import { listAdjustments, listCategories, listProducts, toOption } from "@/lib/queries";
import { getSettings, todayInTz } from "@/lib/settings";

export default function CountPage() {
  const { data, error } = useLocalData(async () => {
    const st = await getSettings();
    const today = todayInTz(st.timezone);
    const [products, cats, adjustments] = await Promise.all([
      listProducts({}, today, st.nearExpiryDays),
      listCategories(),
      listAdjustments(30),
    ]);
    const items: CountProduct[] = products.map((p) => ({ ...toOption(p), category: p.categoryName ?? "" }));
    return { st, items, cats, adjustments };
  }, "stock-count");
  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading stock count…</p>;
  const { st, items, cats, adjustments } = data;

  return (
    <>
      <PageHeader title="Physical stock count" subtitle="Compare what is on the shelf with the records. Nothing changes until you review and confirm." />
      <Tabs tabs={INVENTORY_TABS} active="/inventory/count" />
      <CountForm products={items} categories={cats.map((c) => c.name)} />
      <Card title="Recent adjustments" className="mt-6">
        {adjustments.length === 0 ? (
          <p className="text-sm text-slate-500">No adjustments yet.</p>
        ) : (
          <TableWrap>
            <table className="min-w-full">
              <thead>
                <tr>
                  <th className={th}>When</th>
                  <th className={th}>Product</th>
                  <th className={`${th} text-right`}>Previous</th>
                  <th className={`${th} text-right`}>Counted</th>
                  <th className={`${th} text-right`}>Difference</th>
                  <th className={th}>Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {adjustments.map((a) => (
                  <tr key={a.id}>
                    <td className={td}>{fmtDateTime(a.at, st.timezone)}</td>
                    <td className={td}>{a.product}</td>
                    <td className={`${td} text-right`}>{fmtQty(a.previousQty)} {a.baseUnit}</td>
                    <td className={`${td} text-right`}>{fmtQty(a.countedQty)} {a.baseUnit}</td>
                    <td className={`${td} text-right font-semibold ${a.difference.startsWith("-") ? "text-red-700" : "text-emerald-700"}`}>{fmtQty(a.difference)}</td>
                    <td className={td}>{a.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>
    </>
  );
}
