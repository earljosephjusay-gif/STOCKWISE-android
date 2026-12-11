import Tabs, { INVENTORY_TABS } from "@/components/Tabs";
import { btnPrimary, Empty, inputCls, PageHeader, TableWrap, td, th } from "@/components/ui";
import { fmtQty } from "@/lib/fixed";
import { fmtDateTime, MOVE_LABEL } from "@/lib/format";
import { listMovements } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
type SP = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function MovementsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const st = await getSettings();
  const from = DATE.test(first(sp.from)) ? first(sp.from) : undefined;
  const to = DATE.test(first(sp.to)) ? first(sp.to) : undefined;
  const type = first(sp.type) in MOVE_LABEL ? first(sp.type) : undefined;
  const productId = Number(first(sp.product)) || undefined;
  const moves = await listMovements({ from, to, type, productId, limit: 300 }, st.timezone);
  const refHref = (t: string | null, id: number | null) => (t === "sale" ? `/sales/${id}` : t === "purchase" ? `/purchases/${id}` : t === "waste" ? "/waste" : null);

  return (
    <>
      <PageHeader title="Inventory movement history" subtitle="Every change to stock, with the quantity before and after. Corrections appear as new rows; nothing is overwritten." />
      <Tabs tabs={INVENTORY_TABS} active="/inventory/movements" />
      <form className="mb-4 flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        {productId ? <input type="hidden" name="product" value={productId} /> : null}
        <label className="text-sm text-slate-700">
          Type
          <select name="type" defaultValue={type ?? ""} className={`${inputCls} mt-1`}>
            <option value="">All types</option>
            {Object.entries(MOVE_LABEL).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-slate-700">
          From
          <input type="date" name="from" defaultValue={from} className={`${inputCls} mt-1`} />
        </label>
        <label className="text-sm text-slate-700">
          To
          <input type="date" name="to" defaultValue={to} className={`${inputCls} mt-1`} />
        </label>
        <button className={btnPrimary}>Apply</button>
      </form>
      {moves.length === 0 ? (
        <Empty title="No movements found" text="Movements are created automatically whenever stock changes." />
      ) : (
        <TableWrap>
          <table className="min-w-full">
            <thead>
              <tr>
                <th className={th}>When</th>
                <th className={th}>Product</th>
                <th className={th}>Type</th>
                <th className={`${th} text-right`}>Change</th>
                <th className={`${th} text-right`}>Before → after</th>
                <th className={th}>Batch</th>
                <th className={th}>Record</th>
                <th className={th}>Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {moves.map((x) => {
                const href = refHref(x.refType, x.refId);
                return (
                  <tr key={x.id}>
                    <td className={`${td} whitespace-nowrap`}>{fmtDateTime(x.at, st.timezone)}</td>
                    <td className={td}>{x.product}</td>
                    <td className={`${td} whitespace-nowrap`}>{MOVE_LABEL[x.type] ?? x.type}</td>
                    <td className={`${td} text-right font-semibold ${x.qtyChange.startsWith("-") ? "text-red-700" : "text-emerald-700"}`}>
                      {fmtQty(x.qtyChange)} {x.baseUnit}
                    </td>
                    <td className={`${td} whitespace-nowrap text-right`}>
                      {fmtQty(x.prevQty)} → {fmtQty(x.newQty)}
                    </td>
                    <td className={td}>{x.batchId ? `#${x.batchId}` : ""}</td>
                    <td className={td}>{href ? <a className="text-emerald-800 hover:underline" href={href}>{x.refType} #{x.refId}</a> : x.refType ? `${x.refType} #${x.refId}` : ""}</td>
                    <td className={td}>{x.reason ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      )}
      <p className="mt-2 text-xs text-slate-500">Showing up to 300 latest movements. Use the date filter or Reports → Inventory movements for more.</p>
    </>
  );
}
