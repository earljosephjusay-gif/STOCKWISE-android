import { and, eq, ne, sql } from "drizzle-orm";
import { getOfflineDatabase } from "@/db/offline";
import * as s from "@/db/schema";
import { AppError } from "./errors";
import { QTY, parseFixed, formatFixed, toBase } from "./fixed";
import { ensureSeed } from "./settings";
import { BASE_UNIT, STANDARD_UNITS, resolveFactor, type Family } from "./units";

export type ProductInput = {
  name: string;
  categoryId: number | null;
  brand: string | null;
  variant: string | null;
  sku: string | null;
  family: Family;
  purchaseUnit: string;
  purchaseFactor: string | null;
  sellingUnit: string;
  sellingFactor: string | null;
  purchaseCost: string;
  sellingPrice: string;
  minStock: string;
  trackExpiry: boolean;
  isSupply: boolean;
  notes: string | null;
  active: boolean;
};

async function buildProductValues(input: ProductInput, existingId?: number) {
  const { db } = await getOfflineDatabase();
  await ensureSeed();
  const pk = await db.select({ code: s.packagingUnits.code }).from(s.packagingUnits);
  const packaging = new Set(pk.map((r) => r.code));
  const purchaseFactor = resolveFactor(input.family, input.purchaseUnit, packaging, input.purchaseFactor, "Purchase unit");
  const sellingFactor = resolveFactor(input.family, input.sellingUnit, packaging, input.sellingFactor, "Selling unit");
  if (input.categoryId) {
    const c = await db.select().from(s.categories).where(eq(s.categories.id, input.categoryId));
    if (!c.length) throw new AppError("Selected category does not exist");
  }
  // Variants/brands/sizes are separate records, but an exact duplicate is almost certainly a mistake.
  const dup = await db
    .select({ id: s.products.id })
    .from(s.products)
    .where(
      and(
        sql`lower(${s.products.name}) = lower(${input.name})`,
        sql`lower(coalesce(${s.products.brand}, '')) = lower(${input.brand ?? ""})`,
        sql`lower(coalesce(${s.products.variant}, '')) = lower(${input.variant ?? ""})`,
        existingId ? ne(s.products.id, existingId) : undefined,
      ),
    );
  if (dup.length) throw new AppError("A product with the same name, brand and variant already exists. Use a different variant/size to create a separate record.");
  const minBase = toBase(parseFixed(input.minStock, QTY), parseFixed(sellingFactor, QTY));
  return {
    name: input.name,
    categoryId: input.categoryId,
    brand: input.brand,
    variant: input.variant,
    sku: input.sku,
    family: input.family,
    baseUnit: BASE_UNIT[input.family],
    purchaseUnit: input.purchaseUnit,
    purchaseFactor,
    sellingUnit: input.sellingUnit,
    sellingFactor,
    purchaseCost: input.purchaseCost,
    sellingPrice: input.isSupply ? "0" : input.sellingPrice,
    minStock: formatFixed(minBase, QTY),
    trackExpiry: input.trackExpiry,
    isSupply: input.isSupply,
    notes: input.notes,
    active: input.active,
  };
}

export async function createProduct(input: ProductInput): Promise<{ id: number }> {
  const { db } = await getOfflineDatabase();
  const values = await buildProductValues(input);
  const [p] = await db.insert(s.products).values(values).returning({ id: s.products.id });
  return p;
}

export async function updateProduct(id: number, input: ProductInput): Promise<void> {
  const { db } = await getOfflineDatabase();
  const [cur] = await db.select().from(s.products).where(eq(s.products.id, id));
  if (!cur) throw new AppError("Product not found");
  if (cur.family !== input.family) {
    const mv = await db.select({ id: s.inventoryMovements.id }).from(s.inventoryMovements).where(eq(s.inventoryMovements.productId, id)).limit(1);
    if (mv.length) throw new AppError("The measurement type cannot change after the product has stock history. Create a new product instead.");
  }
  if (cur.trackExpiry && !input.trackExpiry) {
    const b = await db.execute(sql`select 1 from batches where product_id = ${id} and qty_remaining > 0 limit 1`);
    if (b.rows.length) throw new AppError("Expiry tracking cannot be turned off while batches still have stock.");
  }
  const values = await buildProductValues(input, id);
  await db.update(s.products).set({ ...values, updatedAt: new Date() }).where(eq(s.products.id, id));
}

export async function setProductActive(id: number, active: boolean): Promise<void> {
  const { db } = await getOfflineDatabase();
  await db.update(s.products).set({ active, updatedAt: new Date() }).where(eq(s.products.id, id));
}

// ---- categories --------------------------------------------------------------

export async function addCategory(name: string): Promise<void> {
  const { db } = await getOfflineDatabase();
  const dup = await db.select().from(s.categories).where(sql`lower(${s.categories.name}) = lower(${name})`);
  if (dup.length) throw new AppError("A category with that name already exists");
  await db.insert(s.categories).values({ name });
}

export async function renameCategory(id: number, name: string): Promise<void> {
  const { db } = await getOfflineDatabase();
  const dup = await db.select().from(s.categories).where(and(sql`lower(${s.categories.name}) = lower(${name})`, ne(s.categories.id, id)));
  if (dup.length) throw new AppError("A category with that name already exists");
  await db.update(s.categories).set({ name }).where(eq(s.categories.id, id));
}

export async function deleteCategory(id: number): Promise<void> {
  const { db } = await getOfflineDatabase();
  const used = await db.select({ id: s.products.id }).from(s.products).where(eq(s.products.categoryId, id)).limit(1);
  if (used.length) throw new AppError("This category still has products. Move them to another category first.");
  await db.delete(s.categories).where(eq(s.categories.id, id));
}

// ---- suppliers ---------------------------------------------------------------

export async function saveSupplier(input: { id?: number | null; name: string; contact: string | null; phone: string | null; notes: string | null; active: boolean }): Promise<void> {
  const { db } = await getOfflineDatabase();
  const { id, ...v } = input;
  if (id) await db.update(s.suppliers).set(v).where(eq(s.suppliers.id, id));
  else await db.insert(s.suppliers).values(v);
}

// ---- units -------------------------------------------------------------------

export async function addPackagingUnit(codeRaw: string, label: string): Promise<void> {
  const { db } = await getOfflineDatabase();
  const code = codeRaw.trim().toLowerCase();
  if (Object.keys(STANDARD_UNITS).some((k) => k.toLowerCase() === code)) throw new AppError("That unit already exists as a standard unit");
  const dup = await db.select().from(s.packagingUnits).where(eq(s.packagingUnits.code, code));
  if (dup.length) throw new AppError("That packaging unit already exists");
  await db.insert(s.packagingUnits).values({ code, label });
}

export async function deletePackagingUnit(code: string): Promise<void> {
  const { db } = await getOfflineDatabase();
  const used = await db
    .select({ id: s.products.id })
    .from(s.products)
    .where(sql`${s.products.purchaseUnit} = ${code} or ${s.products.sellingUnit} = ${code}`)
    .limit(1);
  if (used.length) throw new AppError("This unit is used by a product and cannot be removed");
  await db.delete(s.packagingUnits).where(eq(s.packagingUnits.code, code));
}

// ---- settings ----------------------------------------------------------------

export async function saveSettings(v: Record<string, string>): Promise<void> {
  const { db } = await getOfflineDatabase();
  await db.transaction(async (tx) => {
    for (const [key, value] of Object.entries(v)) {
      await tx.insert(s.settings).values({ key, value }).onConflictDoUpdate({ target: s.settings.key, set: { value } });
    }
  });
}
