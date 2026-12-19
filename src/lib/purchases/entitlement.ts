import type { EntitlementSnapshot } from "./types"

const DAY_MS = 24 * 60 * 60 * 1000

/** Trial window from a verified StoreKit original purchase date. */
export function trialWindow(
  originalPurchaseDate: Date,
  durationMs: number,
  now = new Date()
) {
  const expiresAt = new Date(originalPurchaseDate.getTime() + durationMs)
  const remainingMs = expiresAt.getTime() - now.getTime()
  const daysRemaining = Math.max(0, Math.ceil(remainingMs / DAY_MS))
  return {
    expiresAt,
    active: remainingMs > 0,
    daysRemaining: remainingMs > 0 ? daysRemaining : 0,
  }
}

export function webEntitlement(): EntitlementSnapshot {
  return {
    status: "web",
    hasAccess: true,
    trialStartedAt: null,
    trialExpiresAt: null,
    daysRemaining: null,
    unlockOwned: false,
    trialOwned: false,
    source: "web",
    message: null,
  }
}

export function formatTrialCountdown(entitlement: EntitlementSnapshot) {
  if (entitlement.status !== "trial" || entitlement.daysRemaining == null) {
    return null
  }
  if (entitlement.daysRemaining <= 0) return "Trial ends today"
  if (entitlement.daysRemaining === 1) return "1 day left in trial"
  return `${entitlement.daysRemaining} days left in trial`
}
