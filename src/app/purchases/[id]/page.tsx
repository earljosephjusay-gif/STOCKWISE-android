import Link from "next/link";
import { notFound } from "next/navigation";
import { VoidButton } from "@/components/client";
import { Card, PageHeader, TableWrap, btnGhost, statusBadge, td, th } from "@/components/ui";
import { fmtMoney, fmtQty } from "@/lib/fixed";
import { fmtDateTime, fmtDay, qtyDisplay } from "@/lib/format";
import { getPurchase } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function PurchaseDetail({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [st, p] = await Promise.all([getSettings(), getPurchase(id)]);
  if (!p) notFound();
  const m = (v: string, d = 2) => fmtMoney(v, st.currencySymbol, d);
  return (
    <>
      <PageHeader title={`Purchase #${p.id}`} subtitle={`${fmtDay(p.date)} · recorded ${fmtDateTime(p.createdAt, st.timezone)}`} actions={<Link href="/purchases" className={btnGhost}>All purchases</Link>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {statusBadge(p.status)}
        <span className="text-sm text-slate-600">Supplier: {p.supplier ?? "—"}</span>
        <span className="text-lg font-bold text-slate-900">{m(p.total)}</span>
      </div>
      {p.notes ? <p className="mb-3 text-sm text-slate-700">Notes: {p.notes}</p> : null}
      {p.status === "voided" ? <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">Voided — reason: {p.voidReason}. Its stock changes were reversed and are visible in the movement history.</p> : null}
      <Card title="Items">
        <TableWrap>
          <table className="min-w-full">
            <thead>
              <tr>
                <th className={th}>Product</th>
                <th className={`${th} text-right`}>Purchased</th>
                <th className={`${th} text-right`}>Added to stock</th>
                <th className={`${th} text-right`}>Unit cost</th>
                <th className={`${th} text-right`}>Line total</th>
                <th className={th}>Batch / expiry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {p.items.map((i) => (
                <tr key={i.id}>
                  <td className={td}>
                    <Link href={`/inventory/${i.productId}`} className="text-emerald-800 hover:underline">
                      {i.product}
                    </Link>
                  </td>
                  <td className={`${td} text-right`}>
                    {fmtQty(i.qtyEntered)} {i.unitEntered}
                  </td>
                  <td className={`${td} text-right`}>{qtyDisplay(i.baseQty, i.baseUnit)}</td>
                  <td className={`${td} text-right`}>
                    {m(i.unitCost, 4).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "")}/{i.unitEntered}
                  </td>
                  <td className={`${td} text-right font-semibold`}>{m(i.lineTotal)}</td>
                  <td className={td}>{i.batchId ? `#${i.batchId} · exp ${fmtDay(i.expiryDate)}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Card>
      {p.status === "confirmed" ? (
        <div className="mt-4">
          <VoidButton kind="purchase" id={p.id} label="Void this purchase" warning="This removes the received stock again. It is refused if part of the stock has already been sold, wasted or adjusted." />
        </div>
      ) : null}
    </>
  );
}
