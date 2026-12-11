/**
 * CSV generation with protection against spreadsheet formula injection:
 * any text cell starting with = + - @ TAB or CR is prefixed with an apostrophe,
 * so Excel/Sheets treat it as text. Plain numbers are left untouched.
 */
export function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  let t = String(v);
  const isPlainNumber = typeof v === "number" || /^-?\d+(\.\d+)?$/.test(t);
  if (!isPlainNumber && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  if (/[",\r\n]/.test(t)) t = `"${t.replace(/"/g, '""')}"`;
  return t;
}

export function toCsv(columns: string[], rows: (string | number | null)[][]): string {
  const lines = [columns, ...rows].map((r) => r.map(csvCell).join(","));
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
