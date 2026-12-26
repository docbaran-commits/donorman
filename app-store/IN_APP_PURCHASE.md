# Setting up DonorMan's trial and purchase in App Store Connect

DonorMan needs two products. The app finds them by their Product ID, so copy those exactly. A Product ID can never be changed or used again.

| | Trial | Permanent access |
| --- | --- | --- |
| Type | Non-Consumable | Non-Consumable |
| Reference Name | `30-day Trial` | `Permanent Access` |
| Product ID | `com.docbaran.donorman.trial30` | `com.docbaran.donorman.lifetime` |
| Price | $0.00 | your choice |
| Display Name | `30-day Trial` | `Permanent Access` |
| Description | `All of DonorMan for 30 days. No charge.` | `All of DonorMan. One-time purchase.` |
| Family Sharing | off | off |

The owner reported on December 26, 2026 that the trial is already listed and the permanent product is not.

## Before you start

1. **Business** (Agreements, Tax, and Banking): the **Paid Apps** agreement must be active. Without it, the products don't load. Only the account holder can accept it.
2. **DonorMan → Pricing and Availability**: the app itself is **Free**.

## Check the trial

1. Open **Apps → DonorMan → Monetization → In-App Purchases → 30-day Trial**.
2. Compare it with the table. Apple asks for exactly this kind of name, "30-day Trial".
3. **Availability**: the same countries as the app.
4. Add the review screenshot and notes (below), then **Save**.

If its type is not Non-Consumable, stop: the type can't be changed, and it needs a new Product ID, here and in the app.

## Create permanent access

1. **In-App Purchases → +**. Choose **Non-Consumable**, enter the Reference Name and Product ID from the table, and create it.
2. **Availability**: the same countries as the app.
3. **Price Schedule → Add Pricing**: choose the United States and your price. Apple works out the other countries. The app always shows the price from here.
4. **App Store Localization → +**: English (U.S.), with the Display Name and Description from the table.
5. Leave **Family Sharing** off. Once on, it can't be switched off.
6. Add the review screenshot and notes, then **Save**. The status should become **Ready to Submit**.

## Review screenshots and notes

Take them on an iPhone from the TestFlight build:

- Trial: the welcome screen, with Start Free Trial and the price in sight.
- Permanent access: **?** at the top, then **License & Access**, during the trial.

Review notes for the trial:

> Free 30-day trial of all features, as described in Guideline 3.1.1. It is offered on the first screen after installing. That screen states the length, what is no longer available afterwards, and the price of permanent access. There is no automatic charge.

Review notes for permanent access:

> One-time purchase of permanent access to all features. Shown on the first screen, under “?” > License & Access, and when the trial has ended. Restore Purchases is in the same places.

Notes for the app itself are in [LISTING.md](LISTING.md).

## Submit

1. On the app version page, under **In-App Purchases and Subscriptions**, select **both** products. The first ones must be submitted together with a version of the app.
2. **App Privacy** stays **Data Not Collected**. Apple handles the purchase, and the app sends nothing to the publisher.
3. In the description, say that the download is free with a 30-day trial, and that continued use needs a one-time purchase.

## Check before submitting

Go through the TestFlight table in [TESTING.md](../src/licensing/docs/TESTING.md). New products can take a while to appear. If the price is missing, check the agreement, the Product ID and the availability first.

The rules for earlier paying customers are in [the licensing guide](../src/licensing/docs/README.md#earlier-customers). DonorMan was never sold as a paid download, so nobody needs special treatment.
