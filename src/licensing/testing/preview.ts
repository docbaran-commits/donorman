import type { LicenseStore } from "../license-manager.ts"
import { DAY_MS, type LicenseConfig } from "../policy.ts"
import { FakeApple, FakePhone } from "./fake-app-store.ts"

/**
 * Development only: open the app in a browser with ?license=welcome, trial, ending,
 * expiring, expired, permanent, refunded, clock, unverified, offline or pending.
 */
export function previewStore(config: LicenseConfig): LicenseStore | null {
  const scene = new URLSearchParams(window.location.search).get("license")
  if (!scene) return null
  const now = Date.now()
  const apple = new FakeApple(now)
  const phone = new FakePhone(apple)
  const length = config.trialDays * DAY_MS
  const trialStarted = (ago: number) => {
    apple.now = now - ago
    apple.sell(phone.account, config.trialProductId)
    apple.now = now
  }
  if (scene === "trial") trialStarted(7 * DAY_MS)
  if (scene === "ending" || scene === "pending") trialStarted(length - 5 * DAY_MS)
  if (scene === "expiring") trialStarted(length - 40_000)
  if (scene === "expired") trialStarted(length + DAY_MS)
  if (scene === "permanent" || scene === "refunded") {
    apple.sell(phone.account, config.lifetimeProductId)
  }
  if (scene === "refunded") apple.refund(phone.account, config.lifetimeProductId)
  if (scene === "clock") {
    trialStarted(7 * DAY_MS)
    phone.keychain.latestSeen = now + 5 * DAY_MS
  }
  if (scene === "unverified") phone.tampered = true
  if (scene === "offline") apple.online = false
  if (scene === "pending") apple.next = "pending"
  const store = phone.install(config)
  // The pretend time stands still; the screens need the real one.
  return { ...store, read: () => ((apple.now = Date.now()), store.read()) }
}
