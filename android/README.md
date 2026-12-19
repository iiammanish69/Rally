# RALLY for Android

The Android app opens https://rally.orbitat.in/ using Android Browser Helper 2.7.4 and the
Trusted Web Activity protocol. Version 1.0.0 (code 1) targets API 36 and supports API 26+.
The Gradle project is maintained directly, with the same browser library used by Bubblewrap.
No WebView, native login, extra analytics SDK, embedded API key or separate data store is required.

The browser owns session persistence, scrolling, rendering, external navigation and the back stack.
The launcher accepts only HTTPS links on the production host at the root path, preserving the
fragment and query for invitations and sign-in. Use the same browser profile to share an existing
session. Clearing browser storage can remove sessions, drafts and device-only results.
The production website supplies the UI and game registry. A web change on a branch becomes
visible in the app only after an approved website deployment.

## Preview

Install Android Studio with SDK platform 36, build-tools 35.0.0, command-line tools and
platform-tools, plus JDK 17. Set ANDROID_HOME to the SDK directory. From the repository root:

```sh
npm ci
npm run lint && npm run typecheck && npm test && npm run build
node --test android/tests/*.mjs
cd android
./gradlew clean :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

On Windows use `gradlew.bat`. The preview runs as `in.orbitat.rally.preview` and shows
“RALLY Preview”. Each clean CI runner may use a different debug identity. If Android refuses
to update a preview with a different signature, uninstall the old preview first. Never add a
debug certificate to the live domain. Expect browser controls until a production build verifies.
The preview connects to real RALLY, so avoid changing real club data during testing.

The Android preview workflow runs on pull requests, Android branches and main. It accepts
manual runs once merged. It uses no release secrets, verifies the APK and produces a seven-day
preview artifact on trusted pushes and manual runs. The emulator job installs that artifact
on an ephemeral device on Android branches and manual runs. It does not sign in to an account.

## Permanent signing identity

For a first release use your own Windows 11 computer. If you have already signed a production
APK, use the original key. Check for any previous keystore, including
`$HOME\RallySigning\rally-release.p12`, before starting. Do not generate a replacement.
The Windows helper expects a PKCS12 store, alias `rally`, and the same key and store password.

Install JDK 17 and GitHub CLI if needed, then close and reopen PowerShell.

```powershell
winget install --id EclipseAdoptium.Temurin.17.JDK -e
winget install --id GitHub.cli -e
```

Sign in as the repository owner, review the helper, then run it from the repository root.

```powershell
gh auth login --hostname github.com --web
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\android\scripts\Setup-Rally.ps1
```

Enter a unique password of 20 to 128 printable ASCII characters without spaces at the hidden
prompts. The helper creates a 4096-bit RSA key in `%LOCALAPPDATA%\RALLY-Signing` and
generates the public association file. It reuses an existing store in that location on retry.
Use the optional `-LocalOnly` switch to skip GitHub setup entirely.

In normal mode the helper configures the GitHub environment `rally-android-signing` with the
repository owner as required reviewer and only the `android/twa-v1.0.0` branch allowed.
It pins the public certificate in `RALLY_SIGNING_SHA256` and sends the encrypted keystore
and password to GitHub CLI through standard input for storage as environment secrets
`RALLY_KEYSTORE_BASE64` and `RALLY_STORE_PASSWORD`. It stops on a conflicting fingerprint
or unexpected protection rules. An environment reviewer should check the exact commit,
workflow and requested permissions before granting access to signing secrets.

```powershell
$dir = Join-Path $env:LOCALAPPDATA 'RALLY-Signing'
$key = Join-Path $dir 'rally-release.p12'
keytool -list -v -keystore $key -alias rally
```

Back up the encrypted keystore in two secure locations. Save the password and alias in a password
manager, separately from the backups. Test a backup with `keytool -list -keystore <backup-path>`.
Losing the private key can prevent future direct APK updates. Never send it through chat, Git,
release assets or build logs. The DER file contains only the public certificate.

## Link the production domain

The Windows helper writes `assetlinks.json` beside the keystore. Only that JSON file is
needed by the website. To generate the same file in the project, use
`node android/scripts/assetlinks.mjs generate "$dir/rally-public.der"` from PowerShell.
This project generator creates `public/.well-known/assetlinks.json` from the certificate.
It rejects invalid or debug certificates and refuses to overwrite an existing file. Confirm
the fingerprint against `keytool -list -v -keystore $key -alias rally`. Only commit the generated
JSON. Preserve approved existing statements if another signing identity is also needed.
For Play App Signing, the Play app signing certificate may differ from the upload certificate.

1. Build and inspect `dist/.well-known/assetlinks.json`. Deploy the approved static file to the
   existing website alongside its assets. Give this exact path precedence over any SPA fallback.
   Never return a login page or redirect, and never use a debug fingerprint.
2. From the project root run `npm run build` and
   `node android/scripts/assetlinks.mjs verify "YOUR_CERTIFICATE_SHA256"` using the actual
   fingerprint printed earlier. It checks both local copies, HTTPS status 200, JSON content
   type, no redirect, relation, package and exact certificate at
   [the live endpoint](https://rally.orbitat.in/.well-known/assetlinks.json).
3. If the host masks dot directories, configure an exact same-origin static route for that URL
   ahead of the SPA rewrite. If the host cannot serve it, keep using browser controls or the
   installable PWA until the same domain can serve JSON. A different host cannot verify this origin.
4. With the release installed on Android 12+, run
   `adb shell pm verify-app-links --re-verify in.orbitat.rally`, wait for verification, then run
   `adb shell pm get-app-links in.orbitat.rally`. Confirm the host shows verified. Separately
   test in a TWA-capable browser for a toolbar-free launch. Android App Links and browser TWA
   verification are independent checks.

## Release preparation

Preview CI never uses the release secrets. The Windows smoke test exercises local generation
and checks that a repeated run preserves the disposable identity. Do not publish a build
until you have verified domain ownership and tested the signed app.

For a local release on a trusted computer, set RALLY_KEYSTORE to the absolute path to your
keystore and RALLY_KEY_ALIAS to its alias. Supply RALLY_STORE_PASSWORD and RALLY_KEY_PASSWORD
through a secure local environment. For the PKCS12 command above both passwords are the same.
Never put these values in tracked files or shell history. From the android directory run:

```sh
./gradlew --no-daemon clean :app:assembleRelease :app:bundleRelease :app:lintRelease
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --verbose --print-certs app/build/outputs/apk/release/app-release.apk
jarsigner -verify -verbose -certs app/build/outputs/bundle/release/app-release.aab
```

Compare the APK certificate digest with your backed-up certificate and the live domain's
statement. Keep the AAB private. On a public GitHub repository, Actions artifacts should be
treated as public. Use private storage for release bundles and signing keys. Never give
pull request jobs access to signing keys.

## First draft and updates

The [signed draft workflow](../.github/workflows/android-release.yml) runs on the Android
branch when the release definition, certificate association or version changes. With no
association file it only validates an unsigned package. The signing job requires the exact
live signing fingerprint and the protected GitHub environment. Check the commit in Actions,
then approve the waiting deployment for `rally-android-signing` only if it matches your review.

The job checks the original PKCS12 identity and the signed APK, creates a SHA-256 checksum,
then saves a **draft** containing the APK and SHA256SUMS.txt. It downloads both files again
to verify their contents. It never publishes. Review the draft and complete the device checks
before any separate publication decision. If an existing draft blocks a rerun, inspect that
draft before making changes.

For each native update increment VERSION_CODE and change VERSION_NAME, for example to 2 and
1.0.1. Add `android/releases/v1.0.1.md`, merge through review, then repeat with tag
`v1.0.1`. Use the same production signing key for every update. After the first public release,
link the download badge to `https://github.com/iiammanish69/Rally/releases/latest` so it
follows future versioned filenames. The latest version badge can use
`https://img.shields.io/github/v/release/iiammanish69/Rally`.

## Device acceptance checklist

- Check the adaptive and themed icons, cold splash, toolbar-free verified launch, dark and light
  system bars, cutouts, large text, rotation, tablet layout, keyboard, gestures and app switching.
- Sign in with a dedicated test identity. Confirm Google opens in the browser, the callback
  returns to RALLY, an invitation survives, and restart, logout and account switching work.
- In a non-production test workspace verify rosters, scoring, rankings, edit conflicts,
  cross-device updates and offline draft recovery. Interrupt a save and retry from the same
  draft. Check that exactly one result exists. No unattended cloud writes are queued.
- Verify safeguards against stale versions, network loss and browser cache eviction.
- Verify APK checksums, install over the previous signed version with a higher version code,
  recheck history and auth. Never substitute a debug install for this release test.

The Gradle wrapper is from Gradle 8.13 under the [Apache License 2.0](gradle/wrapper/LICENSE).
[Android Browser Helper](https://github.com/GoogleChrome/android-browser-helper) uses the Apache License 2.0.
