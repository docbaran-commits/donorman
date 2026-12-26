import type { LicenseConfig } from "../licensing/policy.ts"

/**
 * Everything about DonorMan's trial and purchase that can be changed, in one place.
 * The products must have the same names in App Store Connect and in
 * `ios/App/App/Products.storekit`. The price is set only in App Store Connect.
 */
export const LICENSE: LicenseConfig = {
  appName: "DonorMan",
  trialProductId: "com.docbaran.donorman.trial30",
  lifetimeProductId: "com.docbaran.donorman.lifetime",
  trialDays: 30,
  reminderDays: 7,
  offlineGraceDays: 30,
  finishMinutes: 60,
  whenItEnds: "new heart size calculations, typed or spoken, are not available",
  whatStays: "A calculation you are in the middle of can be finished first.",
  supportUrl: "https://baransoftware.app/support/",
  privacyUrl: "https://baransoftware.app/privacy/donorman/",
}
