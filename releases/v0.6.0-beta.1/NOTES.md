## Pocket 0.6.0 beta 1 · Bank SMS matching

**Android 8+ · build 8 · offline**

- Added support for PNB debit and credit alerts from PNBSMS. Profiles can use PNB or Punjab National Bank.
- Expanded matching to 30 banks and 70 sender codes. See [the bank list](https://github.com/rajeev-007-glitch/Pocket/blob/v0.6.0-beta.1/docs/banks.md).
- Added bank name suggestions in setup and a scan summary to distinguish permission problems, unmatched senders, filtered alerts and previously imported entries.
- Removed a duplicate inbox read when tapping Scan SMS.

### Update and test

Download **Pocket-0.6.0-beta.1.apk** under Assets. Install over the previous Pocket beta without uninstalling. Export a private JSON backup first if you have important records.

In Settings, check your bank name, enable SMS scanning in step 4 and save. Tap **Scan SMS** on Home and grant permission if prompted. Check both this month and last month in Activity. The scan covers the last 30 days.

Matching was tested with synthetic messages. Actual bank templates vary. The app may miss or misclassify transactions. If reporting a problem, include only the bank name, sender header, scan counts and a fictional example. Never share private alerts, account numbers, OTPs or backup files.
