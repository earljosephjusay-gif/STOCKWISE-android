"use client";

import Link from "next/link";
import { Badge, btnGhost, Card, Empty, PageHeader, TableWrap, td, th } from "@/components/ui";
import Tabs, { INVENTORY_TABS } from "@/components/Tabs";
import { daysUntil, fmtDay, qtyDisplay } from "@/lib/format";
import { rows } from "@/lib/queries";
import { getSettings, todayInTz } from "@/lib/settings";
import { sql } from "drizzle-orm";
import { useLocalData } from "@/components/useLocalData";

type B = { id: number; productId: number; product: string; baseUnit: string; received: string; expiry: string; qty: string; rem: string };

export default function ExpiryPage() {
  const { data, error } = useLocalData(async () => {
    const st = await getSettings();
    const today = todayInTz(st.timezone);
    const batches = await rows<B>(sql`
      select b.id, p.id as "productId", p.name || coalesce(' – ' || p.brand, '') || coalesce(' (' || p.variant || ')', '') as product, p.base_unit as "baseUnit",
        b.date_received::text as received, b.expiry_date::text as expiry, b.qty_received::text as qty, b.qty_remaining::text as rem
      from batches b join products p on p.id = b.product_id where b.qty_remaining > 0 order by b.expiry_date, b.id`);
    return { st, today, batches };
  }, "expiry-batches");
  if (!data) return error ? <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : <p className="py-8 text-center text-sm text-slate-500">Loading expiry batches…</p>;
  const { st, today, batches } = data;
  const groups = [
    { key: "expired", title: "Expired — still counted in stock", tone: "red", items: batches.filter((b) => daysUntil(b.expiry, today) < 0) },
    { key: "near", title: `Near expiry — within ${st.nearExpiryDays} days`, tone: "amber", items: batches.filter((b) => { const d = daysUntil(b.expiry, today); return d >= 0 && d <= st.nearExpiryDays; }) },
    { key: "ok", title: "Good", tone: "green", items: batches.filter((b) => daysUntil(b.expiry, today) > st.nearExpiryDays) },
  ];

  return (
    <>
      <PageHeader title="Expiry & batches" subtitle="Batches with stock, earliest expiry first. Expired goods are never removed silently — record them as waste so the loss is traceable." actions={<Link href="/waste" className={btnGhost}>Record waste</Link>} />
      <Tabs tabs={INVENTORY_TABS} active="/inventory/expiry" />
      {batches.length === 0 ? (
        <Empty title="No batches with stock" text="Turn on “Track expiry dates” for a product, then record a purchase with an expiration date to create a batch." />
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <Card key={g.key} title={`${g.title} (${g.items.length})`}>
              {g.items.length === 0 ? (
                <p className="text-sm text-slate-500">None.</p>
              ) : (
                <TableWrap>
                  <table className="min-w-full">
                    <thead>
                      <tr>
                        <th className={th}>Product</th>
                        <th className={th}>Batch</th>
                        <th className={th}>Received</th>
                        <th className={th}>Expires</th>
                        <th className={`${th} text-right`}>Remaining</th>
                        <th className={th}></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {g.items.map((b) => {
                        const d = daysUntil(b.expiry, today);
                        return (
                          <tr key={b.id}>
                            <td className={td}>
                              <Link className="text-emerald-800 hover:underline" href={`/inventory/item?id=${b.productId}`}>
                                {b.product}
                              </Link>
                            </td>
                            <td className={td}>#{b.id}</td>
                            <td className={td}>{fmtDay(b.received)}</td>
                            <td className={td}>{fmtDay(b.expiry)}</td>
                            <td className={`${td} text-right font-semibold`}>{qtyDisplay(b.rem, b.baseUnit)} <span className="text-xs font-normal text-slate-500">of {qtyDisplay(b.qty, b.baseUnit)}</span></td>
                            <td className={td}>{d < 0 ? <Badge tone="red">{-d}d past</Badge> : <Badge tone={g.tone}>{d}d left</Badge>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableWrap>
              )}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
