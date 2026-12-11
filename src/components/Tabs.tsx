import Link from "next/link";

export default function Tabs({ tabs, active }: { tabs: { href: string; label: string }[]; active: string }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-slate-200/70 p-1">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${t.href === active ? "bg-white text-emerald-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export const INVENTORY_TABS = [
  { href: "/inventory", label: "Products" },
  { href: "/inventory/expiry", label: "Expiry & batches" },
  { href: "/inventory/movements", label: "Movement history" },
  { href: "/inventory/count", label: "Stock count" },
];
export const PURCHASE_TABS = [
  { href: "/purchases", label: "Purchases & reorder" },
  { href: "/purchases/suppliers", label: "Suppliers" },
];
