# STOCKWISE — Development and Testing Notes

## Project overview

STOCKWISE is an inventory management app intended for small grocery stores. This project focuses on keeping everyday stock records organized and making common inventory tasks easier to track.

The Android version is designed to store its records locally on the device. Each installation has its own data, so information entered on one phone is not automatically shared with another.

## Main features

The project includes pages and tools for:

- Managing products, categories, units, and product variants.
- Recording purchases and incoming stock.
- Recording sales and returns.
- Monitoring stock levels and inventory movements.
- Tracking batches and expiry dates.
- Recording physical counts, adjustments, and waste.
- Managing suppliers and expenses.
- Viewing summaries and reports.
- Backing up and restoring records.

## How the app stores information

The Android app uses PGlite for its local database, with browser-based storage for keeping data on the device. The app is packaged for Android using Capacitor.

There is no shared inventory account between installations. Testers should use sample records when checking the app.

## Inventory rules to check

These examples are useful when testing whether quantities and stock updates are handled correctly:

| Test | Expected result |
|---|---|
| Start with 24 bottles and record 3 bottles sold | 21 bottles remain |
| Start with 5 kg of rice and record 500 g sold | 4.5 kg remain |
| Keep two variants of the same product | Each variant has its own stock |
| Record stock in separate expiry batches | Batch quantities remain separate |
| Record a sale that cannot be completed because an item has insufficient stock | No partial stock deduction |
| Record damaged or wasted stock | Available stock is reduced and the movement is recorded |

The app also includes checks for purchase and sales records, stock adjustments, cost calculations, and backup/restore.

## Testing on an Android phone

Use the latest test APK from the [STOCKWISE testing release](https://github.com/earljosephjusay-gif/STOCKWISE-android/releases/tag/testing).

Suggested testing steps:

1. Install the APK on an Android phone.
2. Open STOCKWISE and add a few sample products.
3. Record a purchase, then record a sale.
4. Check whether the displayed stock quantity changes correctly.
5. Close the app and open it again to check whether the records remain.
6. Turn off Wi-Fi and mobile data, then try the main inventory tasks.
7. Create a backup and try restoring it.
8. Repeat the test on another phone and check that the records are separate.

A successful build and automated test do not replace testing on actual phones. Device behavior, storage persistence, and the different Android versions used by testers should still be checked.

## Automated checks

The project includes automated inventory acceptance tests and a GitHub Actions workflow for checking the code and building the Android APK.

The acceptance tests cover quantity conversions, product variants, expiry batches, stock updates, transaction rollback, profit calculations, and backup/restore.

## Current limitations to keep in mind

- This is a test build, not a Play Store release.
- The app should be tested on actual Android devices before relying on it for real store records.
- Test data should be backed up before reinstalling or replacing the app.
- Each device stores its own records; there is no automatic syncing between phones.

## Testing checklist

- [ ] App opens successfully on the test phone.
- [ ] Main inventory pages can be opened.
- [ ] Products can be added and edited.
- [ ] Purchases and sales update stock correctly.
- [ ] Unit conversions give the expected remaining quantity.
- [ ] Different product variants keep separate quantities.
- [ ] Expiry batches remain separate.
- [ ] Insufficient stock does not cause a partial transaction.
- [ ] Physical counts and waste are reflected in stock records.
- [ ] Reports show the expected totals.
- [ ] Records remain after closing and reopening the app.
- [ ] Main tasks work with internet turned off.
- [ ] Backup and restore work as expected.
- [ ] A second phone has its own separate records.
