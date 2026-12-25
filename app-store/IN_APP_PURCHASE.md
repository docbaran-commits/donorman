# DonorMan in-app purchases

The browser / GitHub Pages app stays fully usable and does not show App Store purchase screens. Purchases exist only in the Capacitor iOS app.

## Business model

- Free App Store download
- 30-day free trial, started by the zero-price non-consumable **30-day Trial**
- One-time non-consumable unlock for permanent access
- No subscriptions and no automatic charges
- Trial expiry uses the verified StoreKit `originalPurchaseDate`, not the install date or `localStorage`
- Deleting and reinstalling the app does not reset the trial for the same Apple Account
- Restore Purchases uses the same Apple Account on another device
- Calculator values are not sent to Apple or to any analytics service

Product identifiers (edit `src/lib/purchases/config.ts` if Connect uses different IDs):

| Product | Identifier | Type | Price |
| --- | --- | --- | --- |
| 30-day Trial | `com.docbaran.donorman.trial30` | Non-Consumable | Free (Price Tier 0) |
| DonorMan Unlock | `com.docbaran.donorman.unlock` | Non-Consumable | Set in App Store Connect |

The unlock price shown in the app comes from StoreKit `displayPrice`. The `$4.99` value in `Products.storekit` is only a local Xcode test price.

## App Store Connect

1. Open the DonorMan app record (`com.docbaran.donorman`).
2. Confirm the App ID has the **In-App Purchase** capability. Regenerate provisioning profiles after that change, including the Codemagic profile.
3. Go to **Monetization → In-App Purchases → +**.
4. Create the trial:
   - Type: **Non-Consumable**
   - Reference Name: `30-day Trial`
   - Product ID: `com.docbaran.donorman.trial30`
   - Price: **Free** / USD 0.00
   - Display Name: `30-day Trial`
   - Description: starts the 30-day DonorMan trial; no charge
   - Review screenshot: the trial start screen
5. Create the unlock:
   - Type: **Non-Consumable**
   - Reference Name: `DonorMan Unlock`
   - Product ID: `com.docbaran.donorman.unlock`
   - Price: choose the permanent-access price
   - Display Name and Description suitable for customers
   - Review screenshot: the unlock screen showing the StoreKit price
6. Submit both products with the app version. The first in-app purchases must be reviewed with a binary.
7. The Paid Apps Agreement, tax, and banking must be active before paid in-app purchases can be sold.

App Review Guideline 3.1.1 requires the trial screen to state the duration, what stops working when the trial ends, and that permanent access requires a purchase. DonorMan shows that disclosure before the trial starts.

## Local Xcode testing

1. Build the web assets and sync: `npm run build:ios`
2. Open `ios/App/App.xcodeproj`
3. The shared **App** scheme already points at `App/Products.storekit`
4. Run on a simulator. Start the trial, confirm the calculator opens, then use **Debug → StoreKit → Manage Transactions** to refund or interrupt a purchase
5. Accelerated expiry: edit the scheme, enable `DONORMAN_TRIAL_DURATION_SECONDS`, and set it to `120` for a two-minute trial. This override is compiled only in Debug builds
6. Delete the app and reinstall. The trial must keep the original StoreKit start date
7. Use **Restore Purchases** after reinstall

## TestFlight

1. Create a Sandbox Apple Account in **Users and Access → Sandbox**
2. Upload a build that includes the StoreKit plugin. TestFlight uses the App Store Connect products, not `Products.storekit`
3. On the device, sign in with the sandbox account when the purchase sheet asks
4. Install from TestFlight and verify:
   - the trial disclosure appears before the calculator
   - **Start 30-day Trial** unlocks the calculator
   - the countdown appears
   - the unlock purchase grants permanent access
   - **Restore Purchases** works after reinstall
   - a pending Ask to Buy leaves the calculator locked until approval
   - cancelling the sheet does not start the trial
5. Sandbox purchases still use the real StoreKit purchase date. Clear or refund the sandbox purchase in Connect if you need a fresh trial on that account

## App Review submission

1. If the listing needs it, say the download is free and continued full use requires the trial or the one-time purchase
2. Paste the review notes from `app-store/LISTING.md`
3. List both product IDs and say **Restore Purchases** is on the purchase screen
4. Confirm privacy answers still say calculator data is not collected. Apple processes the purchase
5. After approval, the GitHub Pages PWA remains ungated

## What this does not change

Predicted heart mass formulas, data entry, caution bands, and share capture are unchanged. The purchase gate wraps the calculator only in the native iOS shell.
