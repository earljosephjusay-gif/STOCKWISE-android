# STOCKWISE — Offline Android Migration

**Goal:** Prepare STOCKWISE as an installable Android application that works offline, with separate local business data on each device.

## Current project audit

The uploaded source project is a Next.js 16 application using React 19, Drizzle ORM, and PostgreSQL.

The current code has:
- Grocery inventory, product variants, units, batches and expiry tracking.
- Purchases, sales, returns, stock counts, waste and expenses.
- Inventory movements, reports, backup/restore and a management guide.
- PostgreSQL-backed server queries and Server Actions.

It is **not yet an Android application**. The current repository is being prepared for the conversion; no APK is available yet.

## Offline conversion requirements

1. Remove the required remote `DATABASE_URL` dependency from the Android build.
2. Move the database and inventory operations to the device.
3. Give each installation its own local data store (no shared cloud inventory).
4. Preserve the existing inventory rules, fixed-point calculations and transaction safety.
5. Keep normal inventory, sales, purchases, expenses, reports and backup/restore usable without internet.
6. Package the mobile build with Capacitor.
7. Build a distributable APK through GitHub Actions.

## Important status

Do not treat a successful Android build as proof that the app is offline-ready. The database, stock-changing operations, and core screens must also pass the acceptance tests in `docs/OFFLINE_MIGRATION.md`.

## Privacy

This repository is private. Do not commit API keys, credentials, personal records, database files, backups, or real store data.
