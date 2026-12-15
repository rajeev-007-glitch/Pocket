# Pocket

![Pocket for Android. Illustrated dashboard showing sample expenses, income and an internal transfer.](docs/pocket.svg)

**An offline Android expense tracker for Indian bank alerts.** Start with manual entries or let Pocket pick up recent INR payments from SMS. Edit categories when you have time and keep transfers between your own accounts out of spending totals.

[**Download the Android preview**](https://github.com/rajeev-007-glitch/Pocket/releases/download/v0.7.0-preview.8/Pocket-0.7.0-preview.8.apk) · [Release notes](releases/v0.7.0-preview.8/NOTES.md) · [Report an issue](https://github.com/rajeev-007-glitch/Pocket/issues/new)

| Android | Version in Settings | SMS access | Internet access | Backup |
| --- | --- | --- | --- | --- |
| 8.0+ | 0.7.0-preview.8 · build 16 | Optional | None in this APK | Manual JSON |

## Interface preview · 0.7

![Illustrated Pocket home, settings and searchable bank picker](docs/preview.svg)

Run `node preview.js` and open `app/build/preview/Pocket.html` for seven interactive examples. Each uses a temporary sample ledger. In **Appearance**, switch **Liquid glass** on or off to compare the treatments. The 0.7 preview follows device appearance by default. Tap the profile initial in the top right to manage accounts, cards, recurring payments, SMS, backups or **Appearance**. Android Back dismisses the top sheet before returning to earlier screens.

Swipe the month on Home or Activity to change months. Tap the month name to open the calendar, then choose a day to view its activity. Tap a type total in Activity to filter expenses, income, transfers or investments. Tap it again to clear the filter. The profile menu now includes a direct Liquid Glass switch.

Tap **+** to add a transaction or open a row to edit it. Choose the type, enter the amount and check the account. Expand **Category or note** for shortcuts or custom text. **Delete transaction** asks for confirmation and offers Undo for 10 seconds. This removes both sides of a paired transfer. Deleting one scheduled entry keeps future months intact. Pocket remembers deleted source IDs across scans and leaves your phone’s SMS untouched.

The glass effect uses displacement maps and highlights inspired by [Kube’s Liquid Glass article](https://kube.io/blog/liquid-glass-css-svg/). WebViews without the required filter support use the frosted style.

The installation instructions below apply to the linked 0.6 beta.

## First run

1. Download **Pocket-0.7.0-preview.8.apk** on your Android phone. On the [Releases page](https://github.com/rajeev-007-glitch/Pocket/releases), choose the APK under **Assets**. The source archives are for developers.
2. Open the APK from **Files → Downloads**. If Android asks, allow this browser or file manager to install the app only if you trust the source. You can turn that permission off again after installation.
3. Open **Pocket**. No login, Google account, bank password, card number or OTP is required.

> **Fastest way to try Pocket:** Enter a profile name, one bank name and a purpose such as General. Tap **Continue** through the optional card and recurring payment screens. Leave SMS off, tap **Save profile**, then use **+** to record a sample expense.

### Your four setup screens

| Step | What to enter | What you can skip |
| --- | --- | --- |
| **1 · Accounts** | Give your profile a name. Add at least one bank, with a distinct name and a default spending purpose. For SMS matching, use the bank name as it appears in alerts. | Additional accounts. You can add them later in Settings. |
| **2 · Credit cards** | For each card, enter a name, issuer, statement day and due day. Use day numbers from 1 to 31. | The entire step. Tap **Continue** if you have no cards. |
| **3 · Monthly items** | Add the amount, payment day and source. For a bill, leave **To** set to **Expense**. For an allocation, choose another account in **To**. | The entire step. You can add items from **Plans** later. |
| **4 · Preferences** | Choose the main account for salary and card payments. Tap **Save profile** to open Home. | Leave the reimbursed debit card at **None** unless you pay with one account and regularly transfer money back to it. SMS is optional. |

Already have a Pocket backup? Choose **Backup & restore → Import Pocket JSON** on the welcome screen. Confirm the profile and entry count before replacing local data. Importing turns SMS scanning off.

### Enable automatic tracking

1. In step 4, select **Scan recent SMS on this device** and save. To do this later, tap your profile name in the top right and continue to step 4.
2. On **Home**, tap **Scan SMS**, confirm the explanation and grant Android's SMS permission if available. Checking the box alone does not grant permission.
3. Check **Activity → To review** for missing categories and **Ignored** for filtered entries. Compare the first few imports against your bank history.

Pocket scans up to **30 days** when it opens, resumes or you scan manually. There is no background receiver in this build. It recognises selected English INR alerts from [30 Indian banks](docs/banks.md), including Punjab National Bank. Choose a suggested bank name in settings to help match your SMS sender. A valid alert may still be missed. If Android restricts SMS permission, manual entry still works.

## Find your way around

| Home | Activity | Plans | Cards |
| --- | --- | --- | --- |
| Change months, see spending by purpose and scan SMS. | Search by merchant, account, category or amount. Tap an entry to edit it. | Check **Due**, link existing payments or edit **Recurring** rules. | Enter the latest statement balance and dates, then confirm repayments. |

Tap **+** from any screen for a new entry. Tap the sun or moon to change theme. Slide across the bottom tabs or tap a destination.

### How Pocket counts money

```mermaid
flowchart LR
  A[Bank alert] --> B{What happened?}
  B -->|Purchase| C[Expense]
  B -->|Salary| D[Income]
  B -->|Matched movement between accounts| E[Transfer]
  C --> F[Monthly spending]
  E --> G[Excluded from spending and income]
```

- **Transfers.** Matching references take priority. When a reference is missing, a unique pair across different configured accounts can match within two minutes if there is a transfer signal or a matching allocation. Tap an unmatched entry to check pairing suggestions.
- **Recurring bills.** A scheduled item waits for confirmation. If SMS already captured the payment, link it in **Plans → Due** to avoid a second expense. Stopping a rule leaves earlier items intact. Pocket never initiates a payment.
- **Cards.** A purchase counts when charged. Update the statement each month. The balance estimate adds purchases after the statement day and subtracts confirmed repayments. Confirm only one alert if both banks report the same payment. Check actual dues with the card issuer.

## Privacy and backups

The local APK requests only SMS access. It stores your profile, rules, parsed entries and payment identifiers on the device. It does not include Google Drive, a cloud account or separate app-level encryption.

**Before uninstalling or clearing app storage**, go to **Settings → Backup & restore → Export JSON**. Keep the file private. JSON exports are unencrypted. Share only the APK with friends.

## Help test the beta

- [ ] Save a profile, restart Pocket and confirm your entries remain.
- [ ] Try the top buttons near the camera cutout and switch themes.
- [ ] Add a bill, link a payment and check it counts once.
- [ ] If using SMS, check transfers, promotional messages, refunds and duplicate alerts.

[Open an issue](https://github.com/rajeev-007-glitch/Pocket/issues/new) with your phone model, Android version, steps, expected result and actual result. **Use fictional examples.** Never post real SMS, account details, UPI IDs, transaction references, OTPs, backups or unredacted screenshots.

<details>
<summary><strong>Build, test and copy the APK from macOS</strong></summary>

The standalone build uses Android Studio's bundled Java runtime, SDK platform android-37.0 and build-tools 36.0.0. Run from the project root with Node.js installed.

```sh
node test.js && node sms.test.js && node onboarding.test.js && node glass.test.js
./build-local.sh
```

The output is `app/build/local/Pocket-local.apk`. Keep the generated debug signing key private. Installing updates over existing data requires the same certificate. A fresh checkout creates a different local key.

| Command | Result |
| --- | --- |
| `./Copy-Pocket.command` | Copies the build to **Internal storage → Download → Pocket-local.apk** and verifies its SHA-256 digest. No installation. |
| `./Update-Pocket.command` | Installs on a connected Vivo, opens Pocket and runs the copy step. |
| `./Install-Pocket.command` | Installs on a connected Vivo. A backup is copied only if supplied explicitly as an argument. |

Connect one unlocked Android phone with USB debugging enabled and authorise the Mac. If the Downloads shortcut is stale, browse **Internal storage → Download** directly.

For a browser preview, open `app/src/main/assets/index.html`, complete setup and select **Try sample alerts**. Sample data persists in browser storage. The browser cannot read Android SMS.

The separate [experimental Drive integration](docs/drive.md) requires Google OAuth setup and device testing. It is excluded from the downloadable beta.

</details>
