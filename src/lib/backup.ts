import { getTableColumns, getTableName, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { getOfflineDatabase } from "@/db/offline";
import * as s from "@/db/schema";
import { AppError } from "./errors";
import { resetSeedFlag } from "./settings";

/** Tables in dependency order (parents first). */
const TABLES: [string, PgTable][] = [
  ["settings", s.settings],
  ["categories", s.categories],
  ["packagingUnits", s.packagingUnits],
  ["suppliers", s.suppliers],
  ["products", s.products],
  ["purchases", s.purchases],
  ["batches", s.batches],
  ["purchaseItems", s.purchaseItems],
  ["sales", s.sales],
  ["saleItems", s.saleItems],
  ["batchAllocations", s.batchAllocations],
  ["saleReturns", s.saleReturns],
  ["expenses", s.expenses],
  ["wasteRecords", s.wasteRecords],
  ["stockAdjustments", s.stockAdjustments],
  ["inventoryMovements", s.inventoryMovements],
];

type Data = Record<string, Record<string, unknown>[]>;
export type BackupFile = {
  app: "STOCKWISE";
  schemaVersion: number;
  backupId: string;
  exportedAt: string;
  checksum: string;
  data: Data;
};

async function checksumOf(data: Data): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join("");
}

async function readAll(): Promise<Data> {
  const { db } = await getOfflineDatabase();
  return db.transaction(
    async (tx) => {
      const data: Data = {};
      for (const [key, table] of TABLES) {
        const cols = getTableColumns(table) as Record<string, { name: string }>;
        const firstKey = "id" in cols ? "id" : "key" in cols ? "key" : "code";
        const rows = await tx.select().from(table).orderBy(sql.raw(`"${cols[firstKey].name}"`));
        data[key] = rows as Record<string, unknown>[];
      }
      return data;
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

export async function exportBackup(): Promise<BackupFile> {
  const data = JSON.parse(JSON.stringify(await readAll())) as Data;
  return { app: "STOCKWISE", schemaVersion: s.SCHEMA_VERSION, backupId: crypto.randomUUID(), exportedAt: new Date().toISOString(), checksum: await checksumOf(data), data };
}

export async function currentChecksum(): Promise<string> {
  return checksumOf(JSON.parse(JSON.stringify(await readAll())) as Data);
}

/** Upgrade hook for older backups. Version 1 is the first version, so nothing to migrate yet. */
function migrateBackup(file: BackupFile): BackupFile {
  return file;
}

type ColInfo = { name: string; dataType: string; notNull: boolean; hasDefault: boolean };

async function validateBackup(raw: unknown): Promise<BackupFile> {
  if (typeof raw !== "object" || raw === null) throw new AppError("This is not a STOCKWISE backup file");
  const f = raw as Partial<BackupFile>;
  if (f.app !== "STOCKWISE") throw new AppError("This file is not a STOCKWISE backup");
  if (typeof f.schemaVersion !== "number" || !Number.isInteger(f.schemaVersion)) throw new AppError("Backup has no valid schema version");
  if (f.schemaVersion > s.SCHEMA_VERSION) throw new AppError(`This backup was created by a newer version of STOCKWISE (schema ${f.schemaVersion}). Update the app before restoring.`);
  if (f.schemaVersion < 1) throw new AppError("Backup schema version is not supported");
  if (typeof f.checksum !== "string" || typeof f.data !== "object" || f.data === null) throw new AppError("Backup file is incomplete");
  if ((await checksumOf(f.data as Data)) !== f.checksum) throw new AppError("Backup file is damaged or was modified (checksum mismatch). Nothing was restored.");
  const file = migrateBackup(f as BackupFile);
  for (const [key, table] of TABLES) {
    const rows = file.data[key];
    if (!Array.isArray(rows)) throw new AppError(`Backup is missing the "${key}" records`);
    const cols = getTableColumns(table) as Record<string, ColInfo>;
    rows.forEach((row, i) => {
      if (typeof row !== "object" || row === null || Array.isArray(row)) throw new AppError(`${key}[${i}] is malformed`);
      for (const k of Object.keys(row)) if (!(k in cols)) throw new AppError(`${key}[${i}] has unknown field "${k}"`);
      for (const [prop, c] of Object.entries(cols)) {
        const v = (row as Record<string, unknown>)[prop];
        if (v === undefined || v === null) {
          if (c.notNull && !c.hasDefault) throw new AppError(`${key}[${i}] is missing required field "${prop}"`);
          if (v === undefined && c.notNull) throw new AppError(`${key}[${i}] is missing field "${prop}"`);
          continue;
        }
        const ok =
          (c.dataType === "string" && typeof v === "string") ||
          (c.dataType === "number" && typeof v === "number" && Number.isFinite(v)) ||
          (c.dataType === "boolean" && typeof v === "boolean") ||
          (c.dataType === "date" && typeof v === "string" && !Number.isNaN(new Date(v).getTime()));
        if (!ok) throw new AppError(`${key}[${i}].${prop} has an invalid value`);
      }
    });
  }
  return file;
}

export type RestoreResult = { counts: Record<string, number> };

export async function restoreBackup(raw: unknown): Promise<RestoreResult> {
  const file = await validateBackup(raw);
  const now = await currentChecksum();
  if (now === file.checksum) throw new AppError("This backup is identical to the data already in STOCKWISE. Nothing to restore.");
  const counts: Record<string, number> = {};
  const { db } = await getOfflineDatabase();
  try {
    await db.transaction(async (tx) => {
      const names = TABLES.map(([, t]) => `"${getTableName(t)}"`).join(", ");
      await tx.execute(sql.raw(`TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`));
      for (const [key, table] of TABLES) {
        const cols = getTableColumns(table) as Record<string, ColInfo>;
        const rows = file.data[key].map((row) => {
          const out: Record<string, unknown> = {};
          for (const [prop, c] of Object.entries(cols)) {
            const v = row[prop];
            if (v === undefined) continue;
            out[prop] = c.dataType === "date" && typeof v === "string" ? new Date(v) : v;
          }
          return out;
        });
        counts[key] = rows.length;
        for (let i = 0; i < rows.length; i += 500) {
          await tx.insert(table).values(rows.slice(i, i + 500) as never);
        }
        if ("id" in cols) {
          await tx.execute(
            sql.raw(`select setval(pg_get_serial_sequence('"${getTableName(table)}"', 'id'), coalesce((select max(id) from "${getTableName(table)}"), 1), (select count(*) > 0 from "${getTableName(table)}"))`),
          );
        }
      }
    });
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError("The backup failed integrity checks (for example broken references or invalid quantities). Your existing data was not changed.");
  }
  resetSeedFlag();
  return { counts };
}
