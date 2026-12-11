import { AppError } from "./errors";

/**
 * Exact fixed-point arithmetic on BigInt. All stock and money maths goes through here,
 * so no floating-point rounding ever touches quantities or financial values.
 *
 * Scales: QTY (3 dp) for quantities/factors, MONEY (2 dp), COST4 (4 dp, entered unit costs),
 * UC (6 dp, cost per base unit).
 */
export const QTY = 3;
export const MONEY = 2;
export const COST4 = 4;
export const UC = 6;

export function pow10(n: number): bigint {
  return 10n ** BigInt(n);
}

export function parseFixed(input: string | number, scale: number): bigint {
  const str = typeof input === "number" ? (Number.isFinite(input) ? String(input) : "") : String(input).trim();
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(str);
  if (!m) throw new AppError(`"${str}" is not a valid number`);
  const frac = m[3] ?? "";
  if (frac.length > scale && /[1-9]/.test(frac.slice(scale))) {
    throw new AppError(`"${str}" has too many decimal places (maximum ${scale})`);
  }
  const v = BigInt(m[2] + frac.slice(0, scale).padEnd(scale, "0"));
  return m[1] ? -v : v;
}

export function formatFixed(v: bigint, scale: number): string {
  const neg = v < 0n;
  const a = neg ? -v : v;
  if (scale === 0) return (neg ? "-" : "") + a.toString();
  const s = a.toString().padStart(scale + 1, "0");
  return `${neg ? "-" : ""}${s.slice(0, s.length - scale)}.${s.slice(s.length - scale)}`;
}

/** Division rounding half away from zero. */
export function divRound(n: bigint, d: bigint): bigint {
  if (d === 0n) throw new AppError("Division by zero");
  const neg = n < 0n !== d < 0n;
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  const q = (an * 2n + ad) / (ad * 2n);
  return neg ? -q : q;
}

// ---- domain helpers --------------------------------------------------------

/** quantity (3dp) in some unit x factor (base units per unit, 3dp) -> base quantity (3dp) */
export function toBase(qty3: bigint, factor3: bigint): bigint {
  return divRound(qty3 * factor3, pow10(QTY));
}
/** base quantity (3dp) -> quantity in unit with factor (3dp) */
export function fromBase(base3: bigint, factor3: bigint): bigint {
  return divRound(base3 * pow10(QTY), factor3);
}
/** qty (3dp) x price (2dp) -> money (2dp) */
export function lineMoney(qty3: bigint, price2: bigint): bigint {
  return divRound(qty3 * price2, pow10(QTY));
}
/** qty (3dp) x cost (4dp) -> money (2dp) */
export function lineMoneyFromCost4(qty3: bigint, cost4: bigint): bigint {
  return divRound(qty3 * cost4, pow10(QTY + COST4 - MONEY));
}
/** total money (2dp) / base qty (3dp) -> cost per base unit (6dp) */
export function costPerBase(total2: bigint, base3: bigint): bigint {
  return divRound(total2 * pow10(UC + QTY - MONEY), base3);
}
/** base qty (3dp) x cost per base (6dp) -> money (2dp) */
export function costOf(base3: bigint, cost6: bigint): bigint {
  return divRound(base3 * cost6, pow10(QTY + UC - MONEY));
}
/** Weighted average cost per base unit (6dp). */
export function weightedAverage(oldQty3: bigint, oldCost6: bigint, addQty3: bigint, addCost6: bigint): bigint {
  const total = oldQty3 + addQty3;
  if (total <= 0n) return addCost6;
  return divRound(oldQty3 * oldCost6 + addQty3 * addCost6, total);
}

// ---- display helpers -------------------------------------------------------

export function trimZeros(s: string): string {
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

function commas(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function fmtQty(value: string | bigint | null | undefined): string {
  if (value === null || value === undefined) return "0";
  const s = trimZeros(typeof value === "bigint" ? formatFixed(value, QTY) : value);
  const neg = s.startsWith("-");
  const [i, f] = (neg ? s.slice(1) : s).split(".");
  return `${neg ? "-" : ""}${commas(i)}${f ? "." + f : ""}`;
}

export function fmtMoney(value: string | bigint | null | undefined, symbol = "₱", decimals = MONEY): string {
  if (value === null || value === undefined) return `${symbol}0.00`;
  const v9 = typeof value === "bigint" ? value * pow10(9 - MONEY) : parseFixed(value, 9);
  const rounded = divRound(v9, pow10(9 - decimals));
  const s = formatFixed(rounded < 0n ? -rounded : rounded, decimals);
  const [i, f] = s.split(".");
  return `${rounded < 0n ? "-" : ""}${symbol}${commas(i)}${f ? "." + f : ""}`;
}
