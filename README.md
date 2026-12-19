# STOCKWISE · four offline Android applications

Four separately buildable Android projects. No sign-in, cloud service, online API, analytics, or runtime npm dependencies. All fresh installations and the browser preview start with empty, independent stores. Each app uses its own local Android SQLite database or browser IndexedDB database. The browser preview is for evaluation, not a production Android database. Its edition selector is preview-only; the four Android applications are separate installs with no in-app application switcher.

|Project|Application ID|Home workflow|
|---|---|---|
|[Grocery Classic](apps/grocery-classic)|`ph.edu.stockwise.app`|Stock overview, lots, quick receiving and sales|
|[Beverage Classic](apps/beverage-classic)|`ph.edu.stockwise.beverage`|Ingredient alerts and recipe-first sale entry|
|[Grocery Next](apps/grocery-next)|`ph.edu.stockwise.grocery.next`|Register, cart and atomic multi-item stocktake|
|[Beverage Next](apps/beverage-next)|`ph.edu.stockwise.beverage.next`|Drink register, customization and run planning|

The application logic is a new implementation, not a migration of the previous inventory database. The launcher and in-app marks use the original icon from the existing STOCKWISE repository as their shared identity, with subtle per-app color variations. No legacy data migration is claimed.

## Build and install

From this directory use Linux, Bash 5, Node 22.x (tests), JDK 17, Gradle 8.11.1 on PATH, Android command line tools, `unzip`, AGP 8.9.2, API 35, Build Tools 35.0.0. Set JAVA_HOME and ANDROID_HOME. Accept the SDK licenses. Fetching the SDK and Gradle plugins initially requires network access. Runtime does not. No wrapper binary or JS package install is required for a build.

```sh
sdkmanager 'platforms;android-35' 'build-tools;35.0.0' 'platform-tools'
bash scripts/validate-all
bash scripts/build grocery-classic
bash scripts/build beverage-classic
bash scripts/build grocery-next
bash scripts/build beverage-next
# or all four, reporting individual failures:
bash scripts/build-all
```

The scripts invoke `assembleDebug`, test ZIP integrity, verify the APK signature, assert the manifest ID and check bundled assets. Expected files (not shipped here):

- `dist/STOCKWISE-Grocery-Classic.apk`
- `dist/STOCKWISE-Beverage-Classic.apk`
- `dist/STOCKWISE-Grocery-Next.apk`
- `dist/STOCKWISE-Beverage-Next.apk`

Install separately using `adb install -r dist/<filename>.apk` on Android 8+ (API 26 or higher) **with updated Android System WebView 111+**. Build scripts output debug-signed packages for QA only. Do not publish those. For owner-controlled direct APK distribution, follow the [release guide](documentation/release.md). Release builds use a private keystore supplied through GitHub Actions secrets; never commit the keystore or passwords. Keep the same signing key for every update and increment versionCode for each release. Back up before changing signatures or uninstalling: uninstalling clears the local database.

`.github/workflows/android-build.yml` runs four independent non-fail-fast debug QA build jobs for `astra-four-apps-final`, each with its own APK artifact. `.github/workflows/direct-apk-release.yml` is a separate tag-triggered workflow for signed direct-distribution APKs; it creates a draft GitHub release and never publishes it automatically.

## Try locally without Android

Run `node scripts/preview.mjs` from here and visit http://127.0.0.1:4080. Use the edition selector to inspect the four editions in the preview. The preview starts with no demo products or transactions. Settings → Reset workspace clears records for the current edition only. Android bundles the assets and stores records in its own app-private SQLite database. No remote database is used.

Read the [operating guide](documentation/operations.md), [architecture and security](documentation/architecture.md), [branding](documentation/branding.md), [QA status](documentation/testing.md), and [direct APK release guide](documentation/release.md).
