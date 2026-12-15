# Pocket

An Android expense tracker for INR bank alerts, transfers, card statements and recurring payments. Start with the standalone local build below.

Open app/src/main/assets/index.html in a browser. A fresh installation starts with a four-step setup. Select Settings to change accounts, card cycles, the primary account, reimbursement preferences, recurring items and SMS access. Existing prototype data migrates to Personal. Each installation has one active ledger.

For a previously exported configuration, open Backup & restore and choose Import Pocket JSON. Select your own backup file. Keep this file private and outside the APK. Import replaces local data after confirmation. Browser JSON exports are unencrypted.

Choose Try sample alerts to exercise SMS parsing. Demo entries persist in browser local storage where supported. Choose Monthly bill and use today's day number to try Due. Choose an existing expense to settle a bill without adding a second charge. Due includes earlier months. Stopping a schedule leaves already generated entries intact.

Run `node test.js && node sms.test.js && node onboarding.test.js` for local tests. To build with JDK 17, Android SDK 35 and Gradle 8.9 installed, set ANDROID_HOME and run `gradle :app:assembleDebug` from this folder. The IDE-generated wrapper uses Gradle 9.6 and has not been verified with this plugin. The debug APK should appear under app/build/outputs/apk/debug/. SMS access depends on installer and runtime permission.

Android scans on launch, resume and manual refresh. Network permission is used for opt-in Google backups. The app stores parsed entries, sender, account suffix and reference in WebView local storage. Clearing app data loses entries and edits. There is no separate app-level encryption. The inbox query runs synchronously and may pause the UI. No background receiver.

Treat totals as estimates. English INR heuristics can miss alerts, import unrelated messages, mistake refunds for income or count multiple alerts for one purchase. Matched transfers appear once. Mark unmatched legs Transfer manually. Review lists uncategorised expenses and income. Ignored includes skipped and matched bill placeholders. If a bank alert arrives after manual payment confirmation, mark the duplicate Ignored. Check real bank formats with redacted fixtures before relying on totals.

## Android Drive setup

1. Enable the Google Drive API for your Google Cloud project, configure the consent screen and add test users if in testing. Register an Android OAuth client for in.pocket.ledger and each signing certificate SHA-1. Get fingerprints with gradle :app:signingReport. No client secret belongs in this project.
2. Test on a Google Play services device. Open Settings → Backup & restore → Connect & back up daily. Confirm the account and consent. Check the reported last successful upload before relying on backup.
3. Each successful upload creates a separate JSON file in appDataFolder with the drive.appdata scope. Only the newest file is offered for restore. Old copies remain and consume storage. Stopping backups cancels scheduled work without deleting remote copies or revoking Google consent. The worker uses the most recent local snapshot, including profile, rules, transactions, parsed payment identifiers and card statements. It does not scan SMS or upload inbox text. Android controls timing and requires connectivity.
4. Test Restore from Drive using a disposable second installation signed for the same project. Inspect the profile name and record count before confirming replacement. Restore disables SMS and daily backups. Re-enable each separately. The last successful inbox scan is the cutoff for restored SMS imports. Check entries at the cutoff manually.
5. Use synthetic data to test cancellation, denied permissions, offline retry, account switching, reauthorization and device migration before using personal records. The browser cannot exercise Google Play services. Run node onboarding.test.js for a simulated form smoke test.

## Monthly plan and credit cards

Configure recurring transfers between your accounts under Monthly. Link an imported bank transfer to a pending allocation in Due. Pocket does not move money.

Tap a card to enter the latest statement date, full statement amount and due date. Update every month. The current estimate uses the statement balance plus later purchases minus confirmed repayments. Confirm just one alert per payment. Explicit manual primary-account-to-card transfers count immediately. The statement day is included in the starting balance. Missed alerts, refunds, fees, same-day activity and duplicate confirmations can affect estimates. Check the issuer statement for actual dues. No notifications or automatic payments are configured.

## Standalone local APK for macOS

Run `./build-local.sh` with Android Studio, SDK platform android-37.0 and build-tools 36.0.0. The signed APK is at app/build/local/Pocket-local.apk. This build uses the local file bridge and omits the network permission and Drive dependencies. Keep .local-signing/debug.jks private and available to sign updates. Export a backup before changing signing keys or uninstalling. Importing a profile disables SMS until you enable it in Settings and choose Scan SMS.

The installer only copies a profile if you explicitly pass a backup path as its first argument. Keep all real backups outside version control. Use fictional data for examples, test fixtures and screenshots.
