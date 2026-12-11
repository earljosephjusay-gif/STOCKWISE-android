/**
 * Browser-only STOCKWISE database.
 *
 * Each app installation gets its own IndexedDB-backed PostgreSQL database.
 * No account, network connection, remote server, or shared inventory is used.
 * Import this module only from client-side code.
 */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./schema";
import { OFFLINE_MIGRATIONS } from "./offline-migrations";

const DATABASE_URL = "idb://stockwise-device-v1";
const MIGRATION_TABLE = "stockwise_migrations";

type OfflineConnection = {
  client: PGlite;
  db: ReturnType<typeof drizzle>;
};

let connectionPromise: Promise<OfflineConnection> | undefined;

async function applyMigrations(client: PGlite): Promise<void> {
  await client.exec(`
    CREATE TABLE IF NOT EXISTS ${MIGRATION_TABLE} (
      version INTEGER PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const result = await client.query<{ version: number }>(
    `SELECT version FROM ${MIGRATION_TABLE} ORDER BY version DESC LIMIT 1`,
  );
  let currentVersion = Number(result.rows[0]?.version ?? 0);

  for (const migration of OFFLINE_MIGRATIONS) {
    if (migration.version <= currentVersion) continue;

    await client.exec("BEGIN");
    try {
      await client.exec(migration.sql);
      await client.query(
        `INSERT INTO ${MIGRATION_TABLE} (version) VALUES ($1)`,
        [migration.version],
      );
      await client.exec("COMMIT");
      currentVersion = migration.version;
    } catch (error) {
      await client.exec("ROLLBACK").catch(() => undefined);
      throw error;
    }
  }
}

export async function getOfflineDatabase(): Promise<OfflineConnection> {
  const testRuntime = typeof window === "undefined" && process.env.NODE_ENV === "test";
  if (typeof window === "undefined" && !testRuntime) {
    throw new Error("The on-device STOCKWISE database can only be opened in the app.");
  }

  if (!connectionPromise) {
    connectionPromise = (async () => {
      const client = testRuntime ? new PGlite() : new PGlite(DATABASE_URL);
      await client.waitReady;
      await applyMigrations(client);
      const db = drizzle({ client, schema });
      return { client, db };
    })().catch((error) => {
      connectionPromise = undefined;
      throw error;
    });
  }

  return connectionPromise;
}

/** Close the database cleanly when the app needs to release its local store. */
export async function closeOfflineDatabase(): Promise<void> {
  const active = connectionPromise;
  connectionPromise = undefined;
  if (!active) return;
  const connection = await active;
  await connection.client.close();
}
