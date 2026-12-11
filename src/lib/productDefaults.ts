import type { Family } from "./units";

export type ProductFormValues = {
  name: string;
  categoryId: string;
  brand: string;
  variant: string;
  sku: string;
  family: Family;
  purchaseUnit: string;
  purchaseFactor: string;
  sellingUnit: string;
  sellingFactor: string;
  purchaseCost: string;
  sellingPrice: string;
  minStock: string;
  trackExpiry: boolean;
  isSupply: boolean;
  notes: string;
  active: boolean;
};

export const emptyProduct = (defaultMin: string): ProductFormValues => ({
  name: "",
  categoryId: "",
  brand: "",
  variant: "",
  sku: "",
  family: "count",
  purchaseUnit: "pcs",
  purchaseFactor: "",
  sellingUnit: "pcs",
  sellingFactor: "",
  purchaseCost: "",
  sellingPrice: "",
  minStock: defaultMin === "0" ? "" : defaultMin,
  trackExpiry: false,
  isSupply: false,
  notes: "",
  active: true,
});

