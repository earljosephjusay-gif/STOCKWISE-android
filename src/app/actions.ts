"use server";

import { revalidatePath } from "next/cache";
import * as engine from "@/lib/engine";
import * as catalog from "@/lib/catalog";
import { AppError, type Shortage } from "@/lib/errors";
import {
  countSchema,
  expenseSchema,
  nameSchema,
  parseInput,
  productSchema,
  purchaseSchema,
  returnSchema,
  saleSchema,
  settingsSchema,
  supplierSchema,
  unitSchema,
  voidSchema,
  wasteSchema,
} from "@/lib/validation";

export type Fail = { ok: false; error: string; shortages?: Shortage[] };
export type Ok<T = object> = { ok: true } & T;

function describe(e: unknown): Fail {
  if (e instanceof AppError) return { ok: false, error: e.message, shortages: e.shortages };
  const err = e as { code?: string; cause?: { code?: string } };
  const code = err?.code ?? err?.cause?.code;
  if (code === "23505") return { ok: false, error: "A record with the same unique value (for example SKU) already exists." };
  if (code === "23503") return { ok: false, error: "This record is linked to other records and cannot be changed that way." };
  if (code === "23514") return { ok: false, error: "The change was rejected because it would break an inventory rule (for example negative stock). Nothing was saved." };
  // Never log request data — only the error type and database code.
  console.error("Unexpected failure", (e as Error)?.name, code ?? "");
  return { ok: false, error: "Something went wrong and nothing was saved. Please try again." };
}

async function run<T extends object>(fn: () => Promise<T>): Promise<Ok<T> | Fail> {
  try {
    const r = await fn();
    revalidatePath("/", "layout");
    return { ok: true, ...r };
  } catch (e) {
    return describe(e);
  }
}

// ---- products
export async function saveProductAction(id: number | null, data: unknown) {
  return run(async () => {
    const input = parseInput(productSchema, data);
    if (id) {
      await catalog.updateProduct(id, input);
      return { id };
    }
    return catalog.createProduct(input);
  });
}
export async function setProductActiveAction(id: number, active: boolean) {
  return run(async () => {
    await catalog.setProductActive(id, !!active);
    return {};
  });
}

// ---- purchases
export async function submitPurchaseAction(data: unknown) {
  return run(() => engine.createPurchase(parseInput(purchaseSchema, data)));
}
export async function voidPurchaseAction(data: unknown) {
  return run(async () => {
    const v = parseInput(voidSchema, data);
    await engine.voidPurchase(v.id, v.reason);
    return {};
  });
}

// ---- sales
export async function submitSaleAction(data: unknown) {
  return run(() => engine.createSale(parseInput(saleSchema, data)));
}
export async function voidSaleAction(data: unknown) {
  return run(async () => {
    const v = parseInput(voidSchema, data);
    await engine.voidSale(v.id, v.reason);
    return {};
  });
}
export async function submitReturnAction(data: unknown) {
  return run(() => engine.createReturn(parseInput(returnSchema, data)));
}

// ---- waste
export async function submitWasteAction(data: unknown) {
  return run(() => engine.recordWaste(parseInput(wasteSchema, data)));
}
export async function voidWasteAction(data: unknown) {
  return run(async () => {
    const v = parseInput(voidSchema, data);
    await engine.voidWaste(v.id, v.reason);
    return {};
  });
}

// ---- stock count
export async function submitCountAction(data: unknown) {
  return run(() => engine.applyStockCount(parseInput(countSchema, data)));
}

// ---- expenses
export async function submitExpenseAction(data: unknown) {
  return run(async () => {
    const e = await engine.createExpense(parseInput(expenseSchema, data));
    return { id: e.id };
  });
}
export async function voidExpenseAction(data: unknown) {
  return run(async () => {
    const v = parseInput(voidSchema, data);
    await engine.voidExpense(v.id, v.reason);
    return {};
  });
}

// ---- categories, suppliers, units, settings
export async function addCategoryAction(name: unknown) {
  return run(async () => {
    await catalog.addCategory(parseInput(nameSchema, name));
    return {};
  });
}
export async function renameCategoryAction(id: number, name: unknown) {
  return run(async () => {
    await catalog.renameCategory(id, parseInput(nameSchema, name));
    return {};
  });
}
export async function deleteCategoryAction(id: number) {
  return run(async () => {
    await catalog.deleteCategory(id);
    return {};
  });
}
export async function saveSupplierAction(data: unknown) {
  return run(async () => {
    await catalog.saveSupplier(parseInput(supplierSchema, data));
    return {};
  });
}
export async function addUnitAction(data: unknown) {
  return run(async () => {
    const u = parseInput(unitSchema, data);
    await catalog.addPackagingUnit(u.code, u.label);
    return {};
  });
}
export async function deleteUnitAction(code: string) {
  return run(async () => {
    await catalog.deletePackagingUnit(String(code));
    return {};
  });
}
export async function saveSettingsAction(data: unknown) {
  return run(async () => {
    const v = parseInput(settingsSchema, data);
    await catalog.saveSettings({
      businessName: v.businessName,
      businessType: v.businessType,
      address: v.address ?? "",
      phone: v.phone ?? "",
      currencySymbol: v.currencySymbol,
      currencyCode: v.currencyCode,
      timezone: v.timezone,
      defaultMinStock: v.defaultMinStock,
      nearExpiryDays: String(v.nearExpiryDays),
    });
    return {};
  });
}
