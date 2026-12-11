import { z } from "zod";
import { AppError } from "./errors";
import { FAMILIES } from "./units";

function isRealDate(v: string): boolean {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  .refine(isRealDate, "Invalid calendar date");

export const decimal = (label: string, scale: number, positive = false) =>
  z
    .string()
    .trim()
    .regex(new RegExp(`^\\d{1,12}(\\.\\d{1,${scale}})?$`), `${label} must be a non-negative number with at most ${scale} decimals`)
    .refine((v) => !positive || /[1-9]/.test(v), `${label} must be greater than zero`);

const text = (label: string, max: number) => z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "Text is too long")
    .nullish()
    .transform((v) => (v ? v : null));
const id = z.number().int().positive();
const unitCode = z.string().trim().min(1, "Unit is required").max(20);

export const productSchema = z.object({
  name: text("Product name", 120),
  categoryId: id.nullish().transform((v) => v ?? null),
  brand: optText(80),
  variant: optText(80),
  sku: optText(64),
  family: z.enum(FAMILIES),
  purchaseUnit: unitCode,
  purchaseFactor: optText(20),
  sellingUnit: unitCode,
  sellingFactor: optText(20),
  purchaseCost: decimal("Purchase cost", 4),
  sellingPrice: decimal("Selling price", 2),
  minStock: decimal("Minimum stock", 3), // entered in the selling unit
  trackExpiry: z.boolean(),
  isSupply: z.boolean(),
  notes: optText(500),
  active: z.boolean(),
});

export const purchaseSchema = z.object({
  purchaseDate: dateStr,
  supplierId: id.nullish().transform((v) => v ?? null),
  notes: optText(500),
  lines: z
    .array(
      z.object({
        productId: id,
        qty: decimal("Quantity", 3, true),
        unit: unitCode,
        unitCost: decimal("Unit cost", 4),
        expiryDate: dateStr.nullish().transform((v) => v ?? null),
      }),
    )
    .min(1, "Add at least one product")
    .max(200),
});

export const saleSchema = z.object({
  saleDate: dateStr,
  notes: optText(500),
  lines: z
    .array(
      z.object({
        productId: id,
        qty: decimal("Quantity", 3, true),
        unit: unitCode,
        price: decimal("Price", 2),
        discount: decimal("Discount", 2).default("0"),
      }),
    )
    .min(1, "Add at least one product")
    .max(200),
});

export const returnSchema = z.object({
  saleItemId: id,
  qty: decimal("Quantity", 3, true),
  unit: unitCode,
  resalable: z.boolean(),
  reason: text("Reason", 300),
  returnDate: dateStr,
});

export const WASTE_REASONS = ["expired", "spoiled", "damaged", "missing", "discarded"] as const;
export const wasteSchema = z.object({
  productId: id,
  qty: decimal("Quantity", 3, true),
  unit: unitCode,
  reason: z.enum(WASTE_REASONS),
  wasteDate: dateStr,
  batchId: id.nullish().transform((v) => v ?? null),
  notes: optText(500),
});

export const countSchema = z.object({
  reason: text("Reason", 300),
  confirmed: z.literal(true, { error: "Confirmation is required before adjustments are applied" }),
  lines: z
    .array(
      z.object({
        productId: id,
        countedQty: decimal("Counted quantity", 3),
        unit: unitCode,
        expectedBase: decimal("Recorded quantity", 3),
      }),
    )
    .min(1, "Enter at least one counted product")
    .max(500),
});

export const EXPENSE_CATEGORIES = ["Electricity", "Water", "Rent", "Transportation", "Maintenance", "Internet", "Other"] as const;
export const expenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  amount: decimal("Amount", 2, true),
  expenseDate: dateStr,
  description: text("Description", 200),
  notes: optText(500),
});

export const voidSchema = z.object({ id, reason: text("Reason", 300) });

export const supplierSchema = z.object({
  id: id.nullish(),
  name: text("Supplier name", 120),
  contact: optText(120),
  phone: optText(40),
  notes: optText(500),
  active: z.boolean().default(true),
});

export const nameSchema = text("Name", 60);

export const settingsSchema = z.object({
  businessName: text("Business name", 120),
  businessType: text("Business type", 60),
  address: optText(200),
  phone: optText(40),
  currencySymbol: text("Currency symbol", 5),
  currencyCode: text("Currency code", 5),
  timezone: text("Timezone", 60).refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown timezone"),
  defaultMinStock: decimal("Default minimum stock", 3),
  nearExpiryDays: z.number().int().min(1).max(365),
});

export const unitSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[A-Za-z][A-Za-z0-9 _-]*$/, "Unit code must start with a letter and use letters/numbers only"),
  label: text("Unit label", 40),
});

export function parseInput<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const r = schema.safeParse(data);
  if (!r.success) {
    const issue = r.error.issues[0];
    const path = issue.path.filter((p) => typeof p !== "symbol");
    const where = path.length ? ` (${path.map((p, i) => (typeof p === "number" ? `line ${p + 1}` : i === 0 ? p : `› ${String(p)}`)).join(" ")})` : "";
    throw new AppError(`${issue.message}${where}`);
  }
  return r.data;
}
