import Link from "next/link";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Inventory Management Guide" };

type Section = {
  id: string;
  title: string;
  intro: string;
  why: string;
  steps: string[];
  example: string;
  checklist: string[];
  good: string[];
  mistakes: string[];
  reminders: string[];
  links: { href: string; label: string }[];
};

const SECTIONS: Section[] = [
  {
    id: "monitoring",
    title: "1. Stock Monitoring",
    intro: "Stock monitoring means always knowing what you have, what is running low, and what is about to expire — before a customer finds an empty shelf.",
    why: "Out-of-stock items lose sales and disappoint regular customers. Overstocked or expired items tie up money. Watching stock regularly lets you act early.",
    steps: [
      "Give every product a minimum stock level — the quantity at which you want to be warned. Think: how many would I sell before the next delivery arrives?",
      "Open Inventory each morning and filter by “Low stock” and “Out of stock”.",
      "Check “Expiry & batches” for near-expiry and expired goods. Move near-expiry items to the front, mark them down or use them first.",
      "Place new reorders for low items (see Replenishment below).",
      "Do a physical count on a regular schedule and correct differences through a Stock Count, never by guessing.",
    ],
    example:
      "A 24-bottle carton of water is delivered every Monday. You usually sell about 10 bottles on a normal day and the next delivery is 3 days away, so a minimum level of about 30 bottles gives a safety cushion. When stock drops to 30 or below, STOCKWISE flags it as Low.",
    checklist: ["Minimum levels set for fast-moving items", "Low-stock and out-of-stock lists reviewed daily", "Near-expiry list reviewed at least twice a week", "Physical count done on a regular schedule (e.g. weekly for fast sellers, monthly for the rest)"],
    good: [
      "Review fast-moving products more often than slow ones.",
      "Revisit minimum levels after busy seasons (holidays, payday weeks, rainy season).",
      "Keep different brands and sizes as separate products so each has its own accurate count.",
    ],
    mistakes: ["Setting every minimum to the same number regardless of how fast the item sells.", "Ignoring “Low stock” until it becomes “Out of stock”.", "Relying on memory instead of the records."],
    reminders: ["A low-stock alert is only as good as the minimum level you set.", "Alerts are based on recorded stock — keep records current."],
    links: [
      { href: "/inventory?status=low", label: "Low-stock products" },
      { href: "/inventory/expiry", label: "Expiry & batches" },
      { href: "/inventory", label: "All inventory" },
    ],
  },
  {
    id: "recordkeeping",
    title: "2. Inventory Recordkeeping",
    intro: "Good records mean the number on screen matches the number on the shelf, and every change can be explained.",
    why: "When records are accurate you can trust your reorder decisions, your profit figures and your stock alerts. When they drift, every other decision becomes a guess.",
    steps: [
      "Record every delivery as a Purchase on the day it arrives, in the unit it came in (e.g. 2 cartons), with its cost and expiry date if the product has one.",
      "Record every sale. STOCKWISE deducts the stock for you and rejects sales it cannot fulfil, so stock never silently goes negative.",
      "Record spoiled, expired, damaged or missing goods under Waste & Damaged — never just delete them.",
      "When the shelf count differs from the records, use Stock Count: enter the counted amounts, review the differences, then confirm.",
      "To fix a mistake, void the record with a reason instead of deleting. The history keeps the whole story.",
    ],
    example:
      "You count the rice: records say 4,250 g but the sack holds 4,000 g. Run a Stock Count, enter 4 kg, review the −250 g difference, add the reason “spillage” and confirm. STOCKWISE saves an adjustment and a movement showing 4,250 → 4,000.",
    checklist: ["Deliveries recorded the same day", "Sales recorded the same day (end of day at the latest)", "Waste recorded when it happens", "Counts reviewed and confirmed, not overwritten", "Backup downloaded regularly and stored somewhere safe"],
    good: [
      "Pick one person responsible for recording deliveries.",
      "Compare the delivery note against what you actually received before confirming a purchase.",
      "Download a backup at least weekly (Settings → Backup).",
    ],
    mistakes: ["Entering “round” numbers instead of counting.", "Fixing differences by editing quantities — STOCKWISE intentionally does not allow this.", "Forgetting to record small losses, which add up over a month."],
    reminders: ["Profit figures are estimates based on the records you enter.", "Inventory purchases are not operating expenses; record rent, electricity and similar costs under Expenses."],
    links: [
      { href: "/purchases/new", label: "Record a purchase" },
      { href: "/sales/new", label: "Record a sale" },
      { href: "/inventory/count", label: "Stock count" },
      { href: "/waste", label: "Waste & damaged" },
      { href: "/settings", label: "Backup" },
    ],
  },
  {
    id: "storage",
    title: "3. Storage and Handling",
    intro: "How you store and handle goods decides how long they stay sellable. Good storage reduces waste, which is money you do not lose.",
    why: "Spoiled, crushed, melted or expired goods cannot be sold. Orderly storage also makes counting faster and picking mistakes rarer.",
    steps: [
      "Group products by type and keep a fixed place for each item so it is easy to find and count.",
      "Use FEFO — First Expiring, First Out: place newer deliveries behind older ones so the earliest-expiring stock sells first. STOCKWISE’s batch tracking follows the same rule when it deducts stock.",
      "Keep dairy, meat and frozen goods at the correct cold temperature and check the fridge/freezer regularly.",
      "Store dry goods such as rice, sugar and flour off the floor, away from walls and moisture, in sealed containers if possible.",
      "Keep household chemicals (detergent, bleach) away from food.",
      "Check for damaged packaging, dents, leaks and pests when receiving and while stocking shelves.",
    ],
    example:
      "You receive 20 cartons of milk: 10 expiring on the 20th, 10 on the 28th. Put the 28th batch at the back and the 20th at the front. In STOCKWISE, record the two expiry dates as two batches; sales take from the 20th batch first.",
    checklist: ["Cold storage temperature checked daily", "Oldest-expiry stock at the front of shelves", "Dry goods off the floor and away from moisture", "Chemicals separated from food", "Damaged or leaking items removed and recorded as waste"],
    good: ["Label shelves and bins.", "Mark opened bulk containers with the date.", "Keep the stockroom clean and organised so counts are quick."],
    mistakes: ["Stacking new stock in front of old stock.", "Leaving the freezer door open while restocking.", "Keeping expired items on the shelf “just in case”."],
    reminders: ["FEFO decides which batch to sell first; it is separate from how cost is calculated.", "Expired goods are never removed automatically — record them under Waste."],
    links: [
      { href: "/inventory/expiry", label: "Expiry & batches" },
      { href: "/waste", label: "Record waste" },
    ],
  },
  {
    id: "replenishment",
    title: "4. Replenishment and Ordering",
    intro: "Replenishment is deciding what to order, how much, and when — enough to avoid empty shelves without buying more than you can sell.",
    why: "Ordering too little loses sales; ordering too much locks up cash and risks expiry. A simple, regular routine works better than ordering by feel.",
    steps: [
      "Review the Reorder suggestions list on the Purchases page. It lists products at or below their minimum level.",
      "Consider how fast the item sells — the page shows what sold in the last 30 days for context.",
      "Think about delivery time: order early enough that stock arrives before you run out.",
      "Consider shelf life: for perishables order smaller amounts more often.",
      "Order in whole purchase units (cartons, sacks) and compare supplier prices.",
      "When the delivery arrives, check it, then record the purchase.",
    ],
    example:
      "Instant noodles sell about 6 packs a day, the supplier delivers in 2 days and you want a 2-day safety cushion, so you do not want to go below about 24 packs. Set the minimum to 24. When stock hits 24, STOCKWISE suggests ordering up to twice the minimum, rounded to whole cartons.",
    checklist: ["Reorder list reviewed on a fixed day or days each week", "Supplier prices compared occasionally", "Delivery checked against the order before recording", "Slow movers ordered in small quantities", "Cash available for the order"],
    good: ["Keep supplier contacts in STOCKWISE.", "Ask suppliers about minimum order quantities and delivery days.", "Review minimum levels when sales patterns change."],
    mistakes: ["Ordering a big quantity just because of a discount, then throwing some away.", "Ordering without checking what is already in the stockroom.", "Treating suggestions as guarantees."],
    reminders: ["STOCKWISE suggestions are recommendations based on your minimum levels, not demand forecasts.", "Demand changes with seasons, events and prices; use your own judgement."],
    links: [
      { href: "/purchases", label: "Reorder suggestions" },
      { href: "/purchases/suppliers", label: "Suppliers" },
      { href: "/reports?type=sales-products", label: "Product sales report" },
    ],
  },
];

function List({ items, tone }: { items: string[]; tone?: "check" | "bad" }) {
  return (
    <ul className="space-y-1.5 text-sm text-slate-700">
      {items.map((t) => (
        <li key={t} className="flex gap-2">
          <span className={tone === "bad" ? "text-red-600" : "text-emerald-700"} aria-hidden>
            {tone === "check" ? "☐" : tone === "bad" ? "✕" : "•"}
          </span>
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export default function GuidePage() {
  return (
    <>
      <PageHeader title="Inventory Management Guide" subtitle="Practical advice for running a grocery store’s stock, in four parts. This is general good practice, not a guarantee of results." />
      <nav className="mb-5 flex flex-wrap gap-2">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-emerald-50">
            {s.title}
          </a>
        ))}
      </nav>
      <div className="space-y-4">
        {SECTIONS.map((s, i) => (
          <details key={s.id} id={s.id} open={i === 0} className="group rounded-xl border border-slate-200 bg-white shadow-sm">
            <summary className="flex cursor-pointer items-center justify-between gap-2 p-4">
              <span className="text-lg font-bold text-slate-900">{s.title}</span>
              <span className="text-sm text-emerald-700 group-open:hidden">Open</span>
              <span className="hidden text-sm text-slate-500 group-open:inline">Close</span>
            </summary>
            <div className="space-y-5 border-t border-slate-100 p-4">
              <p className="text-slate-800">{s.intro}</p>
              <div>
                <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-slate-500">Why it matters</h3>
                <p className="text-sm text-slate-700">{s.why}</p>
              </div>
              <div>
                <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-slate-500">Step by step</h3>
                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
                  {s.steps.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ol>
              </div>
              <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
                <b>Grocery example. </b>
                {s.example}
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-slate-500">Checklist</h3>
                  <List items={s.checklist} tone="check" />
                </div>
                <div>
                  <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-slate-500">Good practices</h3>
                  <List items={s.good} />
                </div>
                <div>
                  <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-slate-500">Common mistakes</h3>
                  <List items={s.mistakes} tone="bad" />
                </div>
                <div>
                  <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-slate-500">Reminders</h3>
                  <List items={s.reminders} />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <span className="text-sm text-slate-500">Try it in STOCKWISE:</span>
                {s.links.map((l) => (
                  <Link key={l.href} href={l.href} className="rounded-full bg-emerald-700 px-3 py-1 text-sm font-medium text-white hover:bg-emerald-800">
                    {l.label}
                  </Link>
                ))}
              </div>
            </div>
          </details>
        ))}
      </div>
      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 shadow-sm">
        <h2 className="mb-1 font-semibold text-slate-900">Three terms people often mix up</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b>FEFO</b> (First Expiring, First Out) decides <i>which batch you sell first</i> so goods with the earliest expiry date do not spoil.
          </li>
          <li>
            <b>FIFO</b> and <b>weighted average</b> are <i>costing methods</i>: they decide the cost assigned to goods sold. STOCKWISE uses weighted average cost throughout.
          </li>
          <li>FEFO does not change the cost calculation, and the costing method does not change which batch is sold.</li>
        </ul>
      </div>
    </>
  );
}
