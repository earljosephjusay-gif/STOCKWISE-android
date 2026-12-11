import { divRound, formatFixed, lineMoney, parseFixed, QTY, MONEY, toBase } from "./fixed";

type UnitOpt = { units: { code: string; factor: string }[] };

export const factorOf = (o: UnitOpt, code: string): string => o.units.find((u) => u.code === code)?.factor ?? "1";

export function attempt<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

/** Quantity entered in `unit` -> base units, or null if input is not valid yet. */
export function baseQtyOf(o: UnitOpt, qty: string, unit: string): bigint | null {
  return attempt(() => toBase(parseFixed(qty, QTY), parseFixed(factorOf(o, unit), QTY)));
}

/** Convert a per-unit price/cost between units (e.g. price per kg -> price per g). */
export function scaleAmount(value: string, o: UnitOpt, from: string, to: string, scale: number): string {
  const v = attempt(() => parseFixed(value || "0", scale));
  if (v === null) return value;
  const out = divRound(v * parseFixed(factorOf(o, to), QTY), parseFixed(factorOf(o, from), QTY));
  return formatFixed(out, scale).replace(/\.?0+$/, "") || "0";
}

export function lineTotalOf(qty: string, price: string, discount: string): bigint | null {
  return attempt(() => {
    const gross = lineMoney(parseFixed(qty, QTY), parseFixed(price, MONEY));
    return gross - parseFixed(discount || "0", MONEY);
  });
}
