# QA status and reproduction

## Automated tests run in the preparation environment

`bash scripts/validate-all` completed successfully on Node.js 22.16.0:

- **21 tests passed; 0 failed.**
- Inventory ledger, FEFO, unit conversion, financial precision, discounts, stock availability and transaction rollback.
- Beverage recipes, sizes, add-ons, prepared batches, substitutions and historical price snapshots.
- Backup integrity and cross-application backup rejection.
- Safe permanent deletion, stock and recipe-reference safeguards, and historical transaction preservation.
- Four Android application IDs, manifests, project files and launcher image dimensions.
- SQLite host schema uniqueness, rollback and atomic replacement behavior.
- Clean first-run source checks, removal of the in-app ZIP link, Reset Workspace presence, and product deletion wiring.

The optional Playwright browser workflow is included in `tests/browser.mjs`, but it was **not run** in this environment because the Playwright package could not be installed. The browser suite should be run after installing Playwright and pointing `CHROME` to a Chromium executable.

## Android build status

No APKs were generated in the preparation environment. Java 21 is present, but Gradle, Android SDK command-line tools, Android Build Tools, adb and an emulator are not installed. The included GitHub Actions workflow provisions JDK 17, Gradle 8.11.1 and Android SDK API 35 / Build Tools 35.0.0, then attempts four independent builds and uploads separate APK artifacts. The workflow still needs to run after the source is uploaded to GitHub.

No APK compilation, Android installation, WebView runtime test, physical-device test, Play release signing, or CI result is claimed.

## Further release checks

Before treating the builds as release-ready, install each APK independently on Android, verify the four application IDs and launcher icons, use airplane mode from first start, create and delete inventory records, reset each workspace, validate purchases and sales, verify database isolation, force-stop and reboot, and round-trip backup and restore with each matching application. Test larger histories, Android file-picker behavior, accessibility, keyboard handling, and performance on the target device.
