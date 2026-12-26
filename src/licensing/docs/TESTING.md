# Testing the trial and the purchase

Use made-up patient values everywhere.

## 1. On any computer: `npm test`

`licensing.test.ts` runs the real manager and rules against a pretend App Store: starting, the exact end, the reminder, buying during and after the trial, reinstalling, updating, another device, offline, a changed clock, failed, cancelled, pending, refunded and revoked purchases, unfinished work, and three independent apps. It also checks that development-only tools stay out of finished builds.

To look at the screens, run `npm run dev` and open `/?license=welcome`. The choices are `trial`, `ending`, `expiring` (40 seconds left), `expired`, `permanent`, `refunded`, `clock`, `unverified`, `offline` and `pending`.

## 2. On a Mac: Apple's local test store

`ios/App/AppTests/LicensingTests.swift` checks the Swift side with `Products.storekit`.

- In Xcode, choose a simulator and press Command-U, or
- push a tag such as `licensing-check-1`, which runs them on Codemagic. This uses build minutes, so ask the owner first. It uses Xcode 26.2 on purpose: with 27.2 the first purchase never returned, and developers report the same from 26.3 on.

By hand in Xcode: **Debug → StoreKit → Manage Transactions** refunds or approves. For a trial that lasts two minutes, edit the App scheme, switch on `LICENSING_TRIAL_SECONDS` and set it to `120`. Release builds ignore it.

## 3. On an iPhone: TestFlight and Apple's sandbox

Both products must exist in App Store Connect first. TestFlight purchases are free. For a trial that has never been used, sign in with a new Sandbox Apple Account under **Settings → Developer → Sandbox Apple Account**, or clear its purchase history in App Store Connect under **Users and Access → Sandbox**.

| Do this | Expect |
| --- | --- |
| Open the app for the first time | Welcome, with the price from App Store Connect |
| Cancel Apple's sheet | Still the welcome, with a short note |
| Start the trial | Calculator opens; "30 days left in trial" |
| Delete the app and install it again | Same days left, no new trial |
| Install on a second device, same account | Same end date |
| Airplane mode, then open the app | Trial or purchase still works |
| Set the date back a week | The app asks to check the date. Set it right again, tap Try Again |
| Set the date 24 days ahead | Reminder on the first screen; "Not now" keeps it away |
| Set the date 31 days ahead in the middle of a case | The case can be finished; Start over shows "trial has ended" |
| Set the date right again and tap Try Again | The real days left are back |
| Purchase | Unlocks at once; no countdown; "Permanent Access — Purchased" |
| Restore on the second device | Permanent access there too |
| Switch on the notification, then purchase | No notification arrives |
| Ask to Buy (sandbox family), then approve | "Waiting for approval", then unlocks by itself |
| Refund the sandbox purchase | Permanent access ends |

A real trial cannot be shortened in TestFlight; moving the phone's date is the way to test its end.
