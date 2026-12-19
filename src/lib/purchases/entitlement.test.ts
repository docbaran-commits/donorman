import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { formatTrialCountdown, trialWindow, webEntitlement } from "./entitlement.ts"

describe("trial window", () => {
  it("uses the StoreKit original purchase date, not the install date", () => {
    const started = new Date("2026-01-01T00:00:00Z")
    const now = new Date("2026-01-11T00:00:00Z")
    const window = trialWindow(started, 30 * 24 * 60 * 60 * 1000, now)
    assert.equal(window.active, true)
    assert.equal(window.daysRemaining, 20)
    assert.equal(window.expiresAt.toISOString(), "2026-01-31T00:00:00.000Z")
  })

  it("expires after the configured duration", () => {
    const started = new Date("2026-01-01T00:00:00Z")
    const now = new Date("2026-01-31T00:00:01Z")
    const window = trialWindow(started, 30 * 24 * 60 * 60 * 1000, now)
    assert.equal(window.active, false)
    assert.equal(window.daysRemaining, 0)
  })
})

describe("web entitlement", () => {
  it("leaves the browser PWA unlocked", () => {
    const entitlement = webEntitlement()
    assert.equal(entitlement.hasAccess, true)
    assert.equal(entitlement.status, "web")
  })
})

describe("countdown copy", () => {
  it("formats remaining trial days", () => {
    assert.equal(
      formatTrialCountdown({
        status: "trial",
        hasAccess: true,
        trialStartedAt: null,
        trialExpiresAt: null,
        daysRemaining: 12,
        unlockOwned: false,
        trialOwned: true,
        source: "storekit",
        message: null,
      }),
      "12 days left in trial"
    )
  })
})
