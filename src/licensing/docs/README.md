# Trial and one-time purchase

A free download, a full 30-day trial, then a one-time purchase. No subscription, server, account or analytics. It uses only Apple's StoreKit 2 on the device, so it also fits apps that must never send anything anywhere.

## The parts

| Part | File |
| --- | --- |
| Settings of one app | `src/lib/license-config.ts`, outside this folder |
| Rules: trial dates, states, reminder, wording of the status | `policy.ts` |
| License manager: launch, foreground, buying, restoring, unfinished work | `license-manager.ts` |
| Connection to the iPhone | `storekit.ts` |
| Welcome, trial ended, verification, settings section, reminder | `react.tsx`, `licensing.css` |
| StoreKit 2: verified transactions, purchases, restore | `ios/App/App/Licensing/LicenseStore.swift` |
| Record in the Keychain | `LicenseVault.swift` |
| The one local notification | `LicenseReminder.swift` |
| Capacitor plugin | `LicensingPlugin.swift` |

Swift finds facts and `decide()` in `policy.ts` says what they mean. No other place decides about access, and none of this touches clinical code.

### States

| State | Access |
| --- | --- |
| `verification-pending`: Apple has not answered yet | no |
| `not-activated` | no |
| `trial-active` | yes |
| `trial-expired` | no |
| `permanent` | yes |
| `purchase-pending`: for example Ask to Buy | only while a trial is active |
| `verification-error`: the clock, a signature, or no answer | no |

If access ends in the middle of a piece of work, that work can be finished for up to `finishMinutes`. Starting over ends it at once. While the work stays open, its values can still be changed.

## What protects the trial

- It starts only when the user taps **Start Free Trial**. That "buys" a free non-consumable product.
- Its date is `originalPurchaseDate` in a transaction signed by Apple and verified by StoreKit. It ends exactly `trialDays` × 24 hours later. Install dates, `UserDefaults` and `localStorage` play no part.
- A non-consumable is bought once per Apple Account. After reinstalling, updating or changing phones, Apple returns the same transaction with the same date.
- The Keychain record only fills gaps:
  - If Apple's list comes back empty, a remembered trial keeps its original date.
  - A remembered purchase is trusted for `offlineGraceDays` after Apple last confirmed it. After that, the app asks to verify it.
- The phone remembers the latest time it has seen.
  - Turning the clock back never adds time.
  - If it goes back more than a day, the app asks for verification. **Try Again** compares the clock with the time in a fresh signature from Apple.
- Refunded or revoked purchases end permanent access as soon as StoreKit reports them.
- A failed check is never taken for "nothing bought", and never starts a trial.

## Known limits

- Someone with a second Apple Account can get a second trial on a device whose Keychain has no record of the first.
- A modified (jailbroken) device can defeat any check made on the device.
- A clock that is turned back before the app has seen a later time cannot be noticed offline.
- On iOS 15 there is no fresh signature to compare the clock with. If the phone's date had been wrong, a trial there may need the purchase to continue.
- A purchase that waits for approval is forgotten when the app restarts. It still unlocks when it is approved.
- A user who deletes the app keeps the small Keychain record. It holds dates and yes/no values only.
- The notification appears only if the user switches it on in License & Access. The reminder inside the app needs no permission.

## Earlier customers

Decide this for each app **before** its first release with a trial.

**DonorMan:** the owner confirmed on December 26, 2026 that it was never sold as a paid download. Nobody is owed access, so there is no code for it. The rules if that is ever different, or for another app:

1. Anyone whose first download was a paid version gets permanent access without paying.
2. The proof is Apple's signed `AppTransaction` (iOS 16 or later), after verification: `originalAppVersion`, which on iOS is the build number (`CFBundleVersion`), is lower than the first free build.
3. `AppTransaction` in sandbox and TestFlight always reports `1.0`, so the check must apply only when `environment` is `.production`.
4. On iOS 15 there is no `AppTransaction`. Those customers need the older app receipt or a promo code.
5. If verification fails, the app asks to try again. It never treats the person as a new customer in the meantime.
6. A free download is never proof of a purchase.

Write the last paid build number here before writing the code, and add it as one more fact next to `lifetime` in `StoreFacts`.

## Using it in another app

For a Capacitor 8 app with React, such as HemoMan or ReferMan:

1. Copy `src/licensing/` and `ios/App/App/Licensing/`. Do not change them; bring improvements back to every app.
2. In Xcode, add the four Swift files to the app target.
3. In the bridge view controller, add `bridge?.registerPluginInstance(LicensingPlugin())` to `capacitorDidLoad()`.
4. Write the app's `license-config.ts`. Use products that belong to that app only, for example `com.baransoftware.hemoman.trial30` and `com.baransoftware.hemoman.lifetime`. Trials and purchases are then independent.
5. Import `licensing.css`. It uses these CSS variables: `--paper`, `--card`, `--ink`, `--muted`, `--key`, `--action`, `--on-action`, `--good` and `--font-heading`.
6. Wrap the app in `<LicenseProvider config={…}>`. Then:
   - Put `<LicenseGate existing={…}>` next to the content, and make the content `inert` while `useLicense()` is not `open`. Use `existing` to reach saved data. If the app saves data, viewing, exporting and deleting it must keep working without a license.
   - Put `<LicenseSettings />` in Settings under "License & Access".
   - Put `<TrialReminder />` only on a screen between two pieces of work.
   - Call `useWorkInProgress(…)` while something is being entered, scanned or calculated.
7. Copy `Products.storekit`, change the products, and choose it in the scheme. Change the app-specific checks in `licensing.test.ts`.
8. Vite: the module needs no extra settings. For the preview, replace the `NODE_ENV` check in `licensed.tsx` with `import.meta.env.DEV`.
9. Follow `app-store/IN_APP_PURCHASE.md` for that app, and settle "Earlier customers" above first.
