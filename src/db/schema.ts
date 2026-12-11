import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * STOCKWISE data model (schema version 1).
 * - Quantities are stored in the product's BASE unit (pcs, g or mL) as numeric(18,3).
 * - Money is numeric(14,2); per-base-unit costs are numeric(18,6).
 * - Business records are never hard-deleted; they are voided with a reason.
 */
export const SCHEMA_VERSION = 1;

const createdAt = () => timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull();
const day = (name: string) => date(name, { mode: "string" });

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
});

export const packagingUnits = pgTable("packaging_units", {
  code: text("code").primaryKey(),
  label: text("label").notNull(),
});

export const suppliers = pgTable("suppliers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  contact: text("contact"),
  phone: text("phone"),
  notes: text("notes"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    categoryId: integer("category_id").references(() => categories.id),
    brand: text("brand"),
    variant: text("variant"),
    sku: text("sku").unique(),
    family: text("family").notNull(), // count | weight | volume
    baseUnit: text("base_unit").notNull(), // pcs | g | mL
    purchaseUnit: text("purchase_unit").notNull(),
    purchaseFactor: numeric("purchase_factor", { precision: 18, scale: 3 }).notNull(),
    sellingUnit: text("selling_unit").notNull(),
    sellingFactor: numeric("selling_factor", { precision: 18, scale: 3 }).notNull(),
    stock: numeric("stock", { precision: 18, scale: 3 }).notNull().default("0"),
    avgCost: numeric("avg_cost", { precision: 18, scale: 6 }).notNull().default("0"), // weighted average per base unit
    purchaseCost: numeric("purchase_cost", { precision: 14, scale: 4 }).notNull().default("0"), // reference cost per purchase unit
    sellingPrice: numeric("selling_price", { precision: 14, scale: 2 }).notNull().default("0"), // per selling unit
    minStock: numeric("min_stock", { precision: 18, scale: 3 }).notNull().default("0"), // base units
    trackExpiry: boolean("track_expiry").notNull().default(false),
    isSupply: boolean("is_supply").notNull().default(false),
    notes: text("notes"),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  },
  (t) => [
    check("products_stock_nonneg", sql`${t.stock} >= 0`),
    check("products_factors_positive", sql`${t.purchaseFactor} > 0 and ${t.sellingFactor} > 0`),
    index("products_name_idx").on(t.name),
  ],
);

export const purchases = pgTable("purchases", {
  id: serial("id").primaryKey(),
  purchaseDate: day("purchase_date").notNull(),
  supplierId: integer("supplier_id").references(() => suppliers.id),
  total: numeric("total", { precision: 14, scale: 2 }).notNull().default("0"),
  notes: text("notes"),
  status: text("status").notNull().default("confirmed"), // confirmed | voided
  voidReason: text("void_reason"),
  voidedAt: timestamp("voided_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt(),
});

export const batches = pgTable(
  "batches",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id").notNull().references(() => products.id),
    purchaseId: integer("purchase_id").references(() => purchases.id),
    qtyReceived: numeric("qty_received", { precision: 18, scale: 3 }).notNull(),
    qtyRemaining: numeric("qty_remaining", { precision: 18, scale: 3 }).notNull(),
    dateReceived: day("date_received").notNull(),
    expiryDate: day("expiry_date").notNull(),
    unitCost: numeric("unit_cost", { precision: 18, scale: 6 }).notNull().default("0"),
    createdAt: createdAt(),
  },
  (t) => [
    check("batches_remaining_range", sql`${t.qtyRemaining} >= 0 and ${t.qtyRemaining} <= ${t.qtyReceived}`),
    index("batches_product_idx").on(t.productId, t.expiryDate),
  ],
);

export const purchaseItems = pgTable("purchase_items", {
  id: serial("id").primaryKey(),
  purchaseId: integer("purchase_id").notNull().references(() => purchases.id),
  productId: integer("product_id").notNull().references(() => products.id),
  qtyEntered: numeric("qty_entered", { precision: 18, scale: 3 }).notNull(),
  unitEntered: text("unit_entered").notNull(),
  baseQty: numeric("base_qty", { precision: 18, scale: 3 }).notNull(),
  unitCostEntered: numeric("unit_cost_entered", { precision: 14, scale: 4 }).notNull(),
  lineTotal: numeric("line_total", { precision: 14, scale: 2 }).notNull(),
  unitCostBase: numeric("unit_cost_base", { precision: 18, scale: 6 }).notNull(),
  expiryDate: day("expiry_date"),
  batchId: integer("batch_id"),
});

export const sales = pgTable("sales", {
  id: serial("id").primaryKey(),
  saleDate: day("sale_date").notNull(),
  total: numeric("total", { precision: 14, scale: 2 }).notNull().default("0"), // revenue after line discounts
  discountTotal: numeric("discount_total", { precision: 14, scale: 2 }).notNull().default("0"),
  cogs: numeric("cogs", { precision: 14, scale: 2 }).notNull().default("0"),
  notes: text("notes"),
  status: text("status").notNull().default("completed"), // completed | voided
  voidReason: text("void_reason"),
  voidedAt: timestamp("voided_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt(),
});

export const saleItems = pgTable("sale_items", {
  id: serial("id").primaryKey(),
  saleId: integer("sale_id").notNull().references(() => sales.id),
  productId: integer("product_id").notNull().references(() => products.id),
  qtyEntered: numeric("qty_entered", { precision: 18, scale: 3 }).notNull(),
  unitEntered: text("unit_entered").notNull(),
  baseQty: numeric("base_qty", { precision: 18, scale: 3 }).notNull(),
  unitPrice: numeric("unit_price", { precision: 14, scale: 2 }).notNull(),
  discount: numeric("discount", { precision: 14, scale: 2 }).notNull().default("0"),
  lineTotal: numeric("line_total", { precision: 14, scale: 2 }).notNull(),
  unitCostBase: numeric("unit_cost_base", { precision: 18, scale: 6 }).notNull(),
  cogs: numeric("cogs", { precision: 14, scale: 2 }).notNull(),
  returnedBaseQty: numeric("returned_base_qty", { precision: 18, scale: 3 }).notNull().default("0"),
});

export const batchAllocations = pgTable("batch_allocations", {
  id: serial("id").primaryKey(),
  saleItemId: integer("sale_item_id").notNull().references(() => saleItems.id),
  batchId: integer("batch_id").notNull().references(() => batches.id),
  baseQty: numeric("base_qty", { precision: 18, scale: 3 }).notNull(),
  restoredQty: numeric("restored_qty", { precision: 18, scale: 3 }).notNull().default("0"),
});

export const saleReturns = pgTable("sale_returns", {
  id: serial("id").primaryKey(),
  saleId: integer("sale_id").notNull().references(() => sales.id),
  saleItemId: integer("sale_item_id").notNull().references(() => saleItems.id),
  productId: integer("product_id").notNull().references(() => products.id),
  baseQty: numeric("base_qty", { precision: 18, scale: 3 }).notNull(),
  resalable: boolean("resalable").notNull(),
  refund: numeric("refund", { precision: 14, scale: 2 }).notNull(),
  cogsReversed: numeric("cogs_reversed", { precision: 14, scale: 2 }).notNull(),
  reason: text("reason").notNull(),
  returnDate: day("return_date").notNull(),
  createdAt: createdAt(),
});

export const expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  category: text("category").notNull(),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  expenseDate: day("expense_date").notNull(),
  description: text("description").notNull(),
  notes: text("notes"),
  status: text("status").notNull().default("active"), // active | voided
  voidReason: text("void_reason"),
  voidedAt: timestamp("voided_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt(),
});

export const wasteRecords = pgTable("waste_records", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => products.id),
  batchId: integer("batch_id").references(() => batches.id),
  baseQty: numeric("base_qty", { precision: 18, scale: 3 }).notNull(),
  reason: text("reason").notNull(), // expired | spoiled | damaged | missing | discarded
  cost: numeric("cost", { precision: 14, scale: 2 }).notNull(),
  wasteDate: day("waste_date").notNull(),
  notes: text("notes"),
  status: text("status").notNull().default("active"), // active | voided
  voidReason: text("void_reason"),
  voidedAt: timestamp("voided_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt(),
});

export const stockAdjustments = pgTable("stock_adjustments", {
  id: serial("id").primaryKey(),
  groupRef: text("group_ref").notNull(),
  productId: integer("product_id").notNull().references(() => products.id),
  previousQty: numeric("previous_qty", { precision: 18, scale: 3 }).notNull(),
  countedQty: numeric("counted_qty", { precision: 18, scale: 3 }).notNull(),
  difference: numeric("difference", { precision: 18, scale: 3 }).notNull(),
  reason: text("reason").notNull(),
  createdAt: createdAt(),
});

export const inventoryMovements = pgTable(
  "inventory_movements",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id").notNull().references(() => products.id),
    batchId: integer("batch_id"),
    type: text("type").notNull(),
    qtyChange: numeric("qty_change", { precision: 18, scale: 3 }).notNull(),
    prevQty: numeric("prev_qty", { precision: 18, scale: 3 }).notNull(),
    newQty: numeric("new_qty", { precision: 18, scale: 3 }).notNull(),
    refType: text("ref_type"),
    refId: integer("ref_id"),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [index("movements_product_idx").on(t.productId, t.createdAt)],
);
