export type PurchaseOutcome =
  | "purchased"
  | "cancelled"
  | "pending"
  | "failed"
  | "unavailable"

export type EntitlementStatus =
  | "web"
  | "none"
  | "trial"
  | "unlocked"
  | "expired"
  | "pending"
  | "unknown"

export type StoreProduct = {
  id: string
  displayName: string
  description: string
  displayPrice: string
  price: number
}

export type EntitlementSnapshot = {
  status: EntitlementStatus
  hasAccess: boolean
  trialStartedAt: string | null
  trialExpiresAt: string | null
  daysRemaining: number | null
  unlockOwned: boolean
  trialOwned: boolean
  source: "storekit" | "keychain" | "web"
  message: string | null
}

export type PurchaseResult = {
  outcome: PurchaseOutcome
  entitlement: EntitlementSnapshot
  message: string | null
}
