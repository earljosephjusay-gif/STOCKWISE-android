# QA status and reproduction

## Automated tests

The source-validation job in GitHub Actions passed on the STOCKWISE feature branch. The suite covers:

- Inventory ledger, FEFO, unit conversion, financial precision, discounts, stock availability and transaction rollback.
- Beverage recipes, sizes, add-ons, prepared batches, substitutions and historical price snapshots.
- Backup integrity and cross-application backup rejection.
- Safe permanent deletion, stock and recipe-reference safeguards, and historical transaction preservation.
- Four Android application IDs, manifests, project files and launcher image dimensions.
- SQLite host schema uniqueness, rollback and atomic replacement behavior.
- Clean first-run source checks, Reset Workspace presence, and product deletion wiring.

The optional Playwright browser workflow is included in `tests/browser.mjs`, but has not been run in the CI workflow because Playwright is not installed there. Run it separately after installing Playwright and pointing `CHROME` to a Chromium executable.

## Android debug build status

GitHub Actions successfully built all four debug QA APKs on 19 December 2026. The build scripts verified APK integrity, debug signatures, application IDs and required bundled assets. These packages are **debug-signed QA builds**, not production release packages.

## Direct release build status

The repository now contains release signing configuration, a four-app signed release script, and a tag-triggered GitHub Actions workflow. It reads the private keystore and passwords from repository Actions secrets; no keystore or signing password is stored in source control.

No owner-signed release APK has been generated yet. The owner must create and securely back up the keystore, add the four documented Actions secrets, then create the `stockwise-v1.0.0` tag on the reviewed feature-branch commit. The workflow creates a draft release only after all four signed builds pass.

## Physical-device QA still required

No Android installation, WebView runtime test, physical-device test, real-world inventory workflow test, or long-duration storage test has been completed. Before publishing the draft release, install each APK independently on a physical Android device, verify the four application IDs and launcher icons, use airplane mode from first start, create and delete inventory records, reset each workspace, validate purchases and sales, verify database isolation, force-stop and reboot, and round-trip backup and restore with each matching application.

Also test larger histories, Android file-picker behavior, accessibility, keyboard handling, screen sizes, and performance on the target device. The database is stored locally and is not encrypted by the app; users should use trusted, individually locked devices and keep private backups.
