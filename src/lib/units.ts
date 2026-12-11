import { AppError } from "./errors";
import { formatFixed, parseFixed, QTY } from "./fixed";

export const FAMILIES = ["count", "weight", "volume"] as const;
export type Family = (typeof FAMILIES)[number];

export const FAMILY_LABEL: Record<Family, string> = {
  count: "Counted (pieces)",
  weight: "Weight (g / kg)",
  volume: "Volume (mL / L)",
};

/** Internal base unit for each family. Stock is always stored in this unit. */
export const BASE_UNIT: Record<Family, string> = { count: "pcs", weight: "g", volume: "mL" };

/** Standard units have a fixed, universal conversion factor into the base unit of their family. */
export const STANDARD_UNITS: Record<string, { label: string; family: Family; factor: string }> = {
  pcs: { label: "Pieces", family: "count", factor: "1" },
  dozen: { label: "Dozen", family: "count", factor: "12" },
  g: { label: "Grams", family: "weight", factor: "1" },
  kg: { label: "Kilograms", family: "weight", factor: "1000" },
  mL: { label: "Milliliters", family: "volume", factor: "1" },
  L: { label: "Liters", family: "volume", factor: "1000" },
};

/**
 * Packaging units (pack, carton, box...) have NO universal factor.
 * The product defines how many base units they contain (e.g. 1 carton = 24 pcs).
 */
export const DEFAULT_PACKAGING = [
  { code: "pack", label: "Pack" },
  { code: "carton", label: "Carton" },
  { code: "box", label: "Box" },
  { code: "case", label: "Case" },
  { code: "sack", label: "Sack" },
  { code: "bundle", label: "Bundle" },
  { code: "tray", label: "Tray" },
];

export type UnitConfig = {
  family: string;
  baseUnit: string;
  purchaseUnit: string;
  purchaseFactor: string;
  sellingUnit: string;
  sellingFactor: string;
};

export function isStandardUnit(code: string): boolean {
  return Object.prototype.hasOwnProperty.call(STANDARD_UNITS, code);
}

/** Resolve a unit factor (base units per 1 unit) for a product, rejecting incompatible conversions. */
export function unitFactor(p: UnitConfig, code: string): string {
  if (code === p.baseUnit) return "1";
  if (code === p.purchaseUnit) return p.purchaseFactor;
  if (code === p.sellingUnit) return p.sellingFactor;
  if (isStandardUnit(code)) {
    const std = STANDARD_UNITS[code];
    if (std.family !== p.family) {
      throw new AppError(`Cannot convert ${code} to ${p.baseUnit} for this product (${std.family} unit used on a ${p.family}-based product)`);
    }
    return std.factor;
  }
  throw new AppError(`Unit "${code}" is not configured for this product`);
}

/** Units that may be used in transactions for the product (for dropdowns). */
export function allowedUnits(p: UnitConfig): { code: string; factor: string }[] {
  const out = new Map<string, string>();
  out.set(p.baseUnit, "1");
  out.set(p.sellingUnit, p.sellingFactor);
  out.set(p.purchaseUnit, p.purchaseFactor);
  for (const [code, u] of Object.entries(STANDARD_UNITS)) {
    if (u.family === p.family && !out.has(code)) out.set(code, u.factor);
  }
  return [...out.entries()].map(([code, factor]) => ({ code, factor }));
}

/** Validates a product's unit set and returns the factors to store. */
export function resolveFactor(
  family: Family,
  code: string,
  packaging: Set<string>,
  given: string | null | undefined,
  label: string,
): string {
  const std = isStandardUnit(code) ? STANDARD_UNITS[code] : null;
  if (std) {
    if (std.family !== family) {
      throw new AppError(`${label} "${code}" is a ${std.family} unit and cannot be used for a ${family}-based product`);
    }
    return std.factor;
  }
  if (!packaging.has(code)) throw new AppError(`${label} "${code}" is not a known unit`);
  if (!given) throw new AppError(`Enter how many ${BASE_UNIT[family]} are in one ${code} (${label.toLowerCase()})`);
  const f = parseFixed(given, QTY);
  if (f <= 0n) throw new AppError(`Conversion factor for ${code} must be greater than zero`);
  return formatFixed(f, QTY);
}
