# STOCKWISE direct APK releases

This repository keeps direct-distribution release signing separate from the debug QA build. The four app IDs remain independent:

- Grocery Classic: `ph.edu.stockwise.app`
- Beverage Classic: `ph.edu.stockwise.beverage`
- Grocery Next: `ph.edu.stockwise.grocery.next`
- Beverage Next: `ph.edu.stockwise.beverage.next`

## Signing key ownership

A single owner-controlled keystore and alias are used to sign all four packages. Keep the keystore private and make at least one secure, offline backup. The private keystore and passwords must never be committed to Git, sent in chat, placed in an issue, or included in a release ZIP. The repository ignores `*.jks` and `*.keystore` files.

The same signing identity must be used for every future update of each installed package. Losing the key prevents an in-place update signed with the original identity. Android requires APKs to be signed before installation; release signing is configured from environment variables, not hard-coded in Gradle files.

## Create the keystore on Windows

Use a trusted local JDK installation. In PowerShell, run:

```powershell
keytool -genkeypair -v -keystore stockwise-release.jks -alias stockwise-release -keyalg RSA -keysize 4096 -validity 10000 -storetype JKS
```

Choose strong, unique passwords when prompted. Record the key alias and passwords in a secure password manager. Do not paste them into this chat.

Keep `stockwise-release.jks` in a private folder outside the cloned repository. Make a second encrypted offline backup before using it for a release.

## Add GitHub Actions secrets

Open the repository's **Settings → Secrets and variables → Actions → New repository secret**. Add these four repository secrets:

| Secret name | Value |
|---|---|
| `STOCKWISE_KEYSTORE_BASE64` | Base64 text of the complete `stockwise-release.jks` file |
| `STOCKWISE_STORE_PASSWORD` | Keystore password |
| `STOCKWISE_KEY_ALIAS` | `stockwise-release` |
| `STOCKWISE_KEY_PASSWORD` | Private-key password |

To copy the keystore's Base64 text to the Windows clipboard in PowerShell, run this from the folder containing the keystore:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes(".\\stockwise-release.jks")) | Set-Clipboard
```

Paste that clipboard value only into the GitHub secret named `STOCKWISE_KEYSTORE_BASE64`, then clear the clipboard. Do not put the raw keystore file in the repository. GitHub Actions decodes it into a temporary runner folder, uses it for signing, and removes the runner when the job finishes.

## Start a direct release build

After all four secrets are configured, create a tag named `stockwise-v1.0.0` on the reviewed commit of `astra-four-apps-final`. The tag push starts `.github/workflows/direct-apk-release.yml`. It does not require or modify `main`.

The workflow:

1. Runs all four Android release builds.
2. Verifies APK signatures, alignment, application IDs, version names, and bundled assets.
3. Generates SHA-256 checksums.
4. Uploads the APKs as a workflow artifact.
5. Creates a **draft** GitHub release with the APKs and checksums attached.

The release is intentionally left as a draft. Publish it only after the APKs have been installed and tested on real devices. The draft must not be treated as proof of physical-device QA.

## Before installing a release over a QA build

The QA APKs are debug-signed; production APKs use the owner-controlled release key. Android will not install a differently signed APK as an in-place update of the same package. Export a backup from each QA app first, then uninstall that QA build before installing the matching release APK. Uninstalling clears that app's local database. Restore only the matching app's backup after installing the release APK.

## Release checklist

- [ ] The keystore has a secure offline backup and passwords are stored privately.
- [ ] All four GitHub Actions secrets are present.
- [ ] The tag points to the intended reviewed source commit.
- [ ] All four signed APK jobs pass.
- [ ] SHA-256 checksums are retained with the APKs.
- [ ] Each APK installs on a physical Android device.
- [ ] First launch and core inventory flows work in airplane mode.
- [ ] Sales, purchases, recipes, batches, adjustments, reports, backup, restore, and reset are exercised.
- [ ] Data remains isolated between the four applications.
- [ ] Force-stop, reboot, keyboard, file picker, and screen-size behavior are tested.
- [ ] Users understand that records are stored locally and must be backed up; the app database is not encrypted by the app.
- [ ] The draft release is published only after these checks are complete.

## Build versioning

The first release is `versionCode 1`, `versionName 1.0.0`. Before every later public release, increment the version code in all four Android modules and set the chosen version name consistently. Do not replace the signing key between releases.
