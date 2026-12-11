# STOCKWISE Offline Android Migration — Project Audit

## Current status

This is a migration audit and implementation plan, not a claim that the application has already been converted or that an APK exists.

The supplied source archive contains a Next.js 16.4.6 / React 19.2.6 application using Drizzle ORM 0.45.2 and the `pg` Node.js driver. It currently requires `DATABASE_URL` at module initialization (`src/db/index.ts`). The app has around 54 source/config files and contains substantial existing grocery inventory functionality.

## Existing functionality worth preserving

- Product catalog, categories, units, variants, stock thresholds and stock valuation.
- Purchase receiving, sales, returns, weighted-average cost, and stock movements.
- Batch-level expiry tracking and expiry-aware stock rotation.
- Physical stock counts, adjustments, waste, suppliers and operating expenses.
- Dashboard, reports, CSV export, backup/restore and the inventory guide.
- Fixed-point quantity and money helpers (`src/lib/fixed.ts`) and centralized input validation (`src/lib/validation.ts`).

These features are present in the supplied source, but have not yet been verified as working on Android or offline.

## Why a direct APK wrapper is not enough

The current application uses Next.js Server Components and Server Actions. Database reads occur in server-rendered route pages, and writes are routed through `src/app/actions.ts` with `"use server"`. The API routes under `src/app/api` also expect a running Next.js server and the PostgreSQL database.

A Capacitor WebView containing static web assets does not provide a Next.js Node server. Next.js static export also does not support Server Actions, and dynamic routes require static params. Therefore, simply adding Capacitor or creating an APK around the current hosted site would not deliver a self-contained offline app.

## Proposed on-device database direction

Evaluate PGlite + Drizzle as the first migration option:

- PGlite runs PostgreSQL in WebAssembly in the browser.
- PGlite documents IndexedDB-backed persistence using an `idb://` data directory.
- Drizzle documents a PGlite adapter (`drizzle-orm/pglite`).
- The existing schema uses Drizzle's PostgreSQL table definitions, so this route may preserve more of the schema and SQL business logic than a conversion to SQLite.

This is a proposed architecture, not yet integrated or device-tested. IndexedDB persistence, initialization behavior, migrations, transaction rollback, storage durability and performance must be tested inside the target Android WebView before selecting it as the final storage engine. If it proves unreliable, evaluate Capacitor SQLite instead.

## Required conversion work

1. **Client-side database initialization**
   - Replace the Node `pg` pool and mandatory `DATABASE_URL` with a browser-safe, asynchronous local database initializer.
   - Use one local database per app installation; do not add shared cloud sync or accounts.
   - Add schema versioning and safe migrations.
   - Ensure database initialization completes before any page or action reads data.

2. **Move business operations onto the device**
   - Convert Server Actions into client-callable local services.
   - Retain the existing validation and fixed-point calculation modules where compatible.
   - Keep each stock-changing workflow atomic: validate, write all related records, update stock/batches, record movements, then commit; otherwise roll back.
   - Preserve audit history and avoid silent stock changes.

3. **Convert server-rendered screens**
   - Move data loading for dashboard, inventory, product detail, purchases, sales, expenses, waste, reports, settings and guide to client-side local queries.
   - Replace server-only route/API dependencies for backup and CSV export with local file operations.
   - Handle dynamic record details using client-side route state or static route shells.

4. **Android packaging**
   - Add Capacitor only after the browser build is genuinely static/client-side.
   - Configure Android app ID, icons, splash assets and status/navigation bar behavior.
   - Add a GitHub Actions workflow to build and retain APK artifacts after a successful build.

5. **Testing before distribution**
   - Test on an actual Android device with Wi-Fi/mobile data disabled.
   - Verify data persists after force close and restart.
   - Verify each device starts with its own empty independent database.
   - Test backup and restore, app upgrade/migration behavior, database rollback and all inventory acceptance cases.

## Known blockers in the current environment

- Dependency installation from npm was attempted but this environment could not resolve `registry.npmjs.org` (`EAI_AGAIN`). New dependencies and a real production build cannot be verified here at present.
- The original ZIP is available in this conversation and has been inspected. The GitHub repository currently contains migration planning documentation and `.gitignore`, but not the application source tree.
- The available GitHub connection can create and update text files, but does not provide a bulk source-archive upload or local Git push operation. The application source still needs to be transferred into the repository before GitHub Actions can build it.
- No APK has been built or tested.

## Acceptance checklist

- [ ] App launches in airplane mode after installation.
- [ ] App can be used without an account, backend, or `DATABASE_URL`.
- [ ] One carton of 24 bottles minus 3 sold leaves 21 bottles.
- [ ] 5 kg of rice minus 500 g sold leaves 4.5 kg.
- [ ] Separate product variants maintain separate stock.
- [ ] Expiry batches remain separate and stock rotation respects earliest expiry.
- [ ] Multi-item sale with one insufficient item changes no stock.
- [ ] Physical count requires confirmation and records a movement.
- [ ] Waste reduces stock and is recorded.
- [ ] Revenue, COGS, gross profit, expenses and estimated net profit reconcile.
- [ ] Records remain after force close/restart and device reboot.
- [ ] Exported backup can be restored with relationships and quantities intact.
- [ ] Failed stock-changing operations roll back completely.
- [ ] Each tester's device has independent data.
