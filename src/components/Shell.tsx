"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { getSettings } from "@/lib/settings";

const ICONS: Record<string, string> = {
  dashboard: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  inventory: "M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8",
  purchases: "M12 3v12m0 0l-4-4m4 4l4-4M4 17v3h16v-3",
  sales: "M3 4h2l2 12h11l2-8H7M9 20.5a.5.5 0 100-1 .5.5 0 000 1zM17 20.5a.5.5 0 100-1 .5.5 0 000 1z",
  expenses: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  waste: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
  reports: "M4 20V10M10 20V4M16 20v-8M22 20H2",
  guide: "M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 19V5M8 7h7",
  settings: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M10 10v4M16 16v4",
  more: "M5 12h.01M12 12h.01M19 12h.01",
};

const NAV = [
  { href: "/", label: "Dashboard", icon: "dashboard" },
  { href: "/inventory", label: "Inventory", icon: "inventory" },
  { href: "/purchases", label: "Purchases", icon: "purchases" },
  { href: "/sales", label: "Sales", icon: "sales" },
  { href: "/expenses", label: "Expenses", icon: "expenses" },
  { href: "/waste", label: "Waste & Damaged", icon: "waste" },
  { href: "/reports", label: "Reports", icon: "reports" },
  { href: "/guide", label: "Inventory Guide", icon: "guide" },
  { href: "/settings", label: "Settings & Data", icon: "settings" },
];
const BOTTOM = ["/", "/inventory", "/sales", "/purchases"];

function Icon({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="h-9 w-9" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#047857" />
        <path d="M8 12l8-4 8 4v8l-8 4-8-4z" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
        <path d="M8 12l8 4 8-4M16 16v8" fill="none" stroke="#6ee7b7" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <div className="leading-tight">
        <div className={`text-base font-extrabold tracking-wide ${light ? "text-white" : "text-slate-900"}`}>STOCKWISE</div>
        <div className={`text-[11px] ${light ? "text-emerald-200" : "text-slate-500"}`}>Smarter Stock. Better Decisions.</div>
      </div>
    </div>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [businessName, setBusinessName] = useState("My Grocery Store");
  useEffect(() => {
    let active = true;
    getSettings().then((settings) => { if (active) setBusinessName(settings.businessName); }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  const moreActive = !BOTTOM.some(active);

  return (
    <div className="min-h-screen md:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-emerald-950 p-4 md:flex">
        <Link href="/" className="mb-6 block">
          <Logo light />
        </Link>
        <nav className="flex-1 space-y-1">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${active(n.href) ? "bg-emerald-800 text-white" : "text-emerald-100 hover:bg-emerald-900"}`}>
              <Icon name={n.icon} /> {n.label}
            </Link>
          ))}
        </nav>
        <p className="truncate border-t border-emerald-900 pt-3 text-xs text-emerald-300">{businessName}</p>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5 md:hidden">
        <Link href="/">
          <Logo />
        </Link>
        <span className="max-w-[40%] truncate text-xs text-slate-500">{businessName}</span>
      </header>

      <main className="mx-auto max-w-6xl px-3 pb-28 pt-4 sm:px-6 md:pb-10 md:pt-8">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Main">
        {NAV.filter((n) => BOTTOM.includes(n.href)).map((n) => (
          <Link key={n.href} href={n.href} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active(n.href) ? "text-emerald-700" : "text-slate-500"}`}>
            <Icon name={n.icon} />
            {n.label === "Dashboard" ? "Home" : n.label}
          </Link>
        ))}
        <button onClick={() => setOpen(true)} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${moreActive ? "text-emerald-700" : "text-slate-500"}`}>
          <Icon name="more" />
          More
        </button>
      </nav>

      {open ? (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true">
          <button className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} aria-label="Close menu" />
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-semibold text-slate-900">All modules</p>
              <button onClick={() => setOpen(false)} className="rounded-lg px-3 py-1 text-sm text-slate-600 hover:bg-slate-100">
                Close
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-center text-xs font-medium ${active(n.href) ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-700"}`}>
                  <Icon name={n.icon} className="h-6 w-6" />
                  {n.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
