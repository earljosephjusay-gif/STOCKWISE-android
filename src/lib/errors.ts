export type Shortage = {
  productId: number;
  name: string;
  required: string;
  available: string;
  shortage: string;
  unit: string;
  note?: string;
};

/** Expected, user-facing error. Anything else is treated as an unexpected failure. */
export class AppError extends Error {
  shortages?: Shortage[];
  constructor(message: string, shortages?: Shortage[]) {
    super(message);
    this.name = "AppError";
    this.shortages = shortages;
  }
}
