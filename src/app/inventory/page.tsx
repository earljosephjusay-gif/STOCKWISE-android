"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Tabs, { INVENTORY_TABS } from "@/components/Tabs";
import { StatusBadges } from "@/components/StatusBadges";
import { btnPrimary, Empty, inputCls, PageHeader, TableWrap, td, th, btnGhost } from "@/components/ui";
import { fmtMoney } from "@/lib/fixed";
import { fmtDay, qtyDisplay } from "@/lib/format";
import { listCategories, listProducts } from "@/lib/queries";
import { getSettings, todayInTz } from "@/lib/settings";
import { useLocalData } from "@/components/useLocalData";

export default function InventoryPage() {
  return (
    <Suspense fallback={<p className="py-8 text-center text-sm text-slate-500">Loading inventory…</p>}>
      <InventoryContent />
    </Suspense>
  );
}

function InventoryContent() {
  const params = useSearchParams();
  const key = params.toString();
  const q = (params.get("q") ?? "").trim();
  const categoryId = Number(params.get("category")) || undefined;
  const status = params.get("status") ?? "";
  const sort = params.get("sort") ?? "";

  const { data, error, loading } = useLocalData(async () => {
    const st = await getSettings();
    const today = todayInTz(st.timezone);
    const [products, cats] = await Promise.all([
      listProducts({ q, categoryId, status, sort }, today, st.nearExpiryDays),
      listCategories(),
    ]);
    return { st, today, products, cats };
  }, key);

  if (!data) {
    if (error) return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p>;
    return <p className="py-8 text-center text-sm text-slate-500">{loading ? "Loading inventory…" : "No inventory data."}</p>;
  }

  const { st, today, products, cats } = data;
  const m = (v: string) => fmtMoney(v, st.currencySymbol);
  const filtered = !!(q || categoryId || status);

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle="Current stock for every product. Stock only changes through purchases, sales, returns, waste and confirmed stock counts."
        actions={
          <Link href="/inventory/new" className={btnPrimary}>
            + Add product
          </Link>
        }
      />
      <Tabs tabs={INVENTORY_TABS} active="/inventory" />

      <form className="mb-4 grid gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
        <input name="q" defaultValue={q} placeholder="Search name, brand, variant, SKU…" className={inputCls} />
        <select name="category" defaultValue={categoryId ? String(categoryId) : ""} className={inputCls}>
          <option value="">All categories</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={status} className={inputCls}>
          <option value="">All active</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
          <option value="near">Near expiry</option>
          <option value="expired">Has expired stock</option>
          <option value="inactive">Inactive</option>
        </select>
        <select name="sort" defaultValue={sort} className={inputCls}>
          <option value="">Sort: name</option>
          <option value="stock">Sort: lowest stock</option>
          <option value="value">Sort: highest value</option>
          <option value="expiry">Sort: nearest expiry</option>
          <option value="category">Sort: category</option>
        </select>
        <div className="flex gap-2">
          <button className={btnPrimary}>Filter</button>
          {filtered ? (
            <Link href="/inventory" className={btnGhost}>
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      {products.length === 0 ? (
        filtered ? (
          <Empty title="No products match these filters" href="/inventory" cta="Clear filters" />
        ) : (
          <Empty title="No products yet" text="Add the items you sell — packaged goods, items sold by weight, perishables — each with its own units and prices." href="/inventory/new" cta="Add your first product" />
        )
      ) : (
        <>
          {/* Mobile cards */}
          <ul className="space-y-2 md:hidden">
            {products.map((p) => (
              <li key={p.id}>
                <Link href={`/inventory/item?id=${p.id}`} className="block rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="text-xs text-slate-500">{[p.brand, p.variant, p.categoryName].filter(Boolean).join(" · ")}</p>
                    </div>
                    <p className="text-right text-lg font-bold text-slate-900">{qtyDisplay(p.stock, p.baseUnit)}</p>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <StatusBadges p={p} />
                    <span className="text-xs text-slate-500">Min {qtyDisplay(p.minStock, p.baseUnit)}</span>
                  </div>
                  {p.trackExpiry && p.nearestExpiry ? <p className="mt-1 text-xs text-slate-500">Earliest expiry: {fmtDay(p.nearestExpiry)}</p> : null}
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop table */}
          <div className="hidden md:block">
            <TableWrap>
              <table className="min-w-full">
                <thead>
                  <tr>
                    <th className={th}>Product</th>
                    <th className={th}>Category</th>
                    <th className={`${th} text-right`}>Stock</th>
                    <th className={`${th} text-right`}>Minimum</th>
                    <th className={th}>Status</th>
                    <th className={th}>Earliest expiry</th>
                    <th className={`${th} text-right`}>Price</th>
                    <th className={`${th} text-right`}>Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className={td}>
                        <Link href={`/inventory/item?id=${p.id}`} className="font-medium text-emerald-800 hover:underline">
                          {p.name}
                        </Link>
                        <div className="text-xs text-slate-500">{[p.brand, p.variant, p.sku].filter(Boolean).join(" · ")}</div>
                      </td>
                      <td className={td}>{p.categoryName ?? "—"}</td>
                      <td className={`${td} text-right font-semibold`}>{qtyDisplay(p.stock, p.baseUnit)}</td>
                      <td className={`${td} text-right text-slate-500`}>{qtyDisplay(p.minStock, p.baseUnit)}</td>
                      <td className={td}>
                        <StatusBadges p={p} />
                      </td>
                      <td className={td}>{p.trackExpiry ? fmtDay(p.nearestExpiry) : "—"}</td>
                      <td className={`${td} text-right`}>{p.isSupply ? "—" : `${m(p.sellingPrice)}/${p.sellingUnit}`}</td>
                      <td className={`${td} text-right`}>{m(p.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </div>
          <p className="mt-2 text-xs text-slate-500">{products.length} product(s). Inventory value uses weighted average cost.</p>
        </>
      )}
    </>
  );
}
