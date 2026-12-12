# STOCKWISE

**An Offline Inventory Management App for Small Grocery Stores**

STOCKWISE is a mobile inventory management application developed as a school research project. It is intended to help small grocery stores keep track of their products, stock levels, purchases, sales, and other day-to-day inventory records.

The app is designed to work without a constant internet connection. Each installed copy keeps its own records on that device.

## What the app can do

- Add and manage products, categories, units, and product variants.
- Record incoming stock, purchases, and sales.
- Monitor stock levels and low-stock items.
- Track product batches and expiry dates.
- Record returns, damaged or wasted goods, and stock adjustments.
- Review inventory movements, expenses, and reports.
- Back up and restore inventory data.

The available features can be explored through the app's pages and guide.

## Using STOCKWISE

1. Download the latest Android test APK from the [Releases page](https://github.com/earljosephjusay-gif/STOCKWISE-android/releases/tag/testing).
2. Install the APK on an Android device. Android may ask you to allow installation from the app used to open the file.
3. Open STOCKWISE and enter your own sample inventory records.
4. Use the backup option in the app to keep a copy of your data.

Each device has its own local data. Records entered on one phone do not automatically appear on another phone.

## Testing notes

This is a test build for checking the app on actual Android devices. Before using it for important records, test the main tasks and make a backup.

Suggested checks:
- Add, edit, and remove a sample product.
- Record a purchase and a sale, then check the updated stock.
- Close and reopen the app to check that records are still there.
- Try the app with internet turned off.
- Export a backup and restore it.
- Install the app on another device and confirm that its records are separate.

A successful APK build does not by itself confirm that every feature works correctly on every device. Testing results should be recorded as the app is checked.

## Project information

- **App name:** STOCKWISE
- **Platform:** Android
- **App ID:** `ph.edu.stockwise.app`
- **Mobile packaging:** Capacitor
- **Local data:** PGlite with browser-based local persistence
- **Build:** GitHub Actions

## Development

The project source is maintained in this repository. The Android test APK is produced by the build workflow and published on the [testing release](https://github.com/earljosephjusay-gif/STOCKWISE-android/releases/tag/testing).

