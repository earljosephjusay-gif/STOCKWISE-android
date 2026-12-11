import { divRound, fmtQty, parseFixed, QTY, pow10 } from "./fixed";

export function fmtDay(d: string | null | undefined): string {
  if (!d) return "—";
  const dt = new Date(`${d.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return d;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(dt);
}

export function fmtDateTime(v: string | Date, tz: string): string {
  const dt = typeof v === "string" ? new Date(v) : v;
  if (Number.isNaN(dt.getTime())) return String(v);
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: tz }).format(dt);
}

/** Human-friendly quantity from a base-unit quantity: 4500 g -> "4.5 kg", 21 -> "21 pcs". */
export function qtyDisplay(base: string, baseUnit: string): string {
  let v: bigint;
  try {
    v = parseFixed(base, QTY);
  } catch {
    return `${base} ${baseUnit}`;
  }
  const abs = v < 0n ? -v : v;
  if (baseUnit === "g" && abs >= 1000n * pow10(QTY)) return `${fmtQty(divRound(v * pow10(QTY), 1000n * pow10(QTY)))} kg`;
  if (baseUnit === "mL" && abs >= 1000n * pow10(QTY)) return `${fmtQty(divRound(v * pow10(QTY), 1000n * pow10(QTY)))} L`;
  return `${fmtQty(base)} ${baseUnit}`;
}

export const MOVE_LABEL: Record<string, string> = {
  purchase: "Purchase",
  purchase_void: "Purchase voided",
  sale: "Sale",
  sale_void: "Sale voided",
  return_resalable: "Return (restocked)",
  return_damaged: "Return (damaged)",
  adjustment: "Stock adjustment",
  waste: "Waste",
  waste_void: "Waste voided",
};

export const WASTE_LABEL: Record<string, string> = {
  expired: "Expired",
  spoiled: "Spoiled",
  damaged: "Damaged",
  missing: "Missing stock",
  discarded: "Discarded",
};

export function daysUntil(expiry: string, today: string): number {
  return Math.round((Date.parse(`${expiry}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}
