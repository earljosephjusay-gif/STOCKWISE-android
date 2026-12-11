import { getOfflineDatabase } from "@/db/offline";
import * as s from "@/db/schema";
import { DEFAULT_PACKAGING } from "./units";

export const DEFAULT_CATEGORIES = [
  "Beverages",
  "Canned Goods",
  "Snacks",
  "Rice and Grains",
  "Condiments",
  "Dairy Products",
  "Frozen Goods",
  "Household Products",
  "Personal Care",
  "Fresh Produce",
  "Other",
];

export type AppSettings = {
  businessName: string;
  businessType: string;
  address: string;
  phone: string;
  currencySymbol: string;
  currencyCode: string;
  timezone: string;
  defaultMinStock: string;
  nearExpiryDays: number;
};

const DEFAULTS: Record<string, string> = {
  businessName: "My Grocery Store",
  businessType: "Grocery store",
  address: "",
  phone: "",
  currencySymbol: "₱",
  currencyCode: "PHP",
  timezone: "Asia/Manila",
  defaultMinStock: "0",
  nearExpiryDays: "7",
};

let seeded = false;

export function resetSeedFlag() {
  seeded = false;
}

/** First-run seeding: default categories, packaging units and settings. Runs once per database. */
export async function ensureSeed(): Promise<void> {
  const { db } = await getOfflineDatabase();
  if (seeded) return;
  await db.transaction(async (tx) => {
    const flag = await tx
      .insert(s.settings)
      .values({ key: "seeded", value: "1" })
      .onConflictDoNothing()
      .returning({ key: s.settings.key });
    if (flag.length) {
      await tx.insert(s.categories).values(DEFAULT_CATEGORIES.map((name) => ({ name }))).onConflictDoNothing();
      await tx.insert(s.packagingUnits).values(DEFAULT_PACKAGING).onConflictDoNothing();
      await tx
        .insert(s.settings)
        .values(Object.entries(DEFAULTS).map(([key, value]) => ({ key, value })))
        .onConflictDoNothing();
      await tx.insert(s.settings).values({ key: "schema_version", value: String(s.SCHEMA_VERSION) }).onConflictDoNothing();
    }
  });
  seeded = true;
}

export async function getSettings(): Promise<AppSettings> {
  await ensureSeed();
  const { db } = await getOfflineDatabase();
  const rows = await db.select().from(s.settings);
  const m: Record<string, string> = { ...DEFAULTS };
  for (const r of rows) m[r.key] = r.value;
  return {
    businessName: m.businessName,
    businessType: m.businessType,
    address: m.address,
    phone: m.phone,
    currencySymbol: m.currencySymbol,
    currencyCode: m.currencyCode,
    timezone: m.timezone,
    defaultMinStock: m.defaultMinStock,
    nearExpiryDays: Math.max(1, parseInt(m.nearExpiryDays, 10) || 7),
  };
}

export function todayInTz(tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export async function businessToday(): Promise<string> {
  const st = await getSettings();
  return todayInTz(st.timezone);
}

export function addDays(dateStr: string, n: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week containing the date. */
export function weekStart(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  return addDays(dateStr, -dow);
}

export function monthStart(dateStr: string): string {
  return `${dateStr.slice(0, 8)}01`;
}
