# Experimental Google Drive build

The standalone beta excludes these dependencies. This integration still needs device testing.

1. Enable the Google Drive API for your Google Cloud project, configure the consent screen and add test users if in testing. Register an Android OAuth client for in.pocket.ledger and each signing certificate SHA-1. Get fingerprints with gradle :app:signingReport. No client secret belongs in this project.
2. Test on a Google Play services device. Open Settings → Backup & restore → Connect & back up daily. Confirm the account and consent. Check the reported last successful upload before relying on backup.
3. Each successful upload creates a separate JSON file in appDataFolder with the drive.appdata scope. Only the newest file is offered for restore. Old copies remain and consume storage. Stopping backups cancels scheduled work without deleting remote copies or revoking Google consent. The worker uses the most recent local snapshot, including profile, rules, transactions, parsed payment identifiers and card statements. It does not scan SMS or upload inbox text. Android controls timing and requires connectivity.
4. Test Restore from Drive using a disposable second installation signed for the same project. Inspect the profile name and record count before confirming replacement. Restore disables SMS and daily backups. Re-enable each separately. The last successful inbox scan is the cutoff for restored SMS imports. Check entries at the cutoff manually.
5. Use synthetic data to test cancellation, denied permissions, offline retry, account switching, reauthorization and device migration before using personal records. The browser cannot exercise Google Play services. Run node onboarding.test.js for a simulated form smoke test.
