/**
 * The rules of the license: what a user may do, given what Apple says. No phone,
 * no React and no clock of its own, so every rule can be tested directly.
 *
 * This folder knows nothing about the app it is in. `docs/README.md` says how it
 * works and how to use it in another app.
 */

export const DAY_MS = 24 * 60 * 60 * 1000

/** Everything that differs from one app to the next. */
export type LicenseConfig = {
  appName: string
  /** Non-consumable, free. Starting the trial means "buying" this. */
  trialProductId: string
  /** Non-consumable, paid. The price comes from App Store Connect. */
  lifetimeProductId: string
  trialDays: number
  /** The reminder appears when this many days are left. */
  reminderDays: number
  /**
   * How long the phone may rely on its own record of a verified purchase when Apple's
   * list comes back empty.
   */
  offlineGraceDays: number
  /** Work in progress when the trial ends may be finished within this time. */
  finishMinutes: number
  /** What stops working when the trial ends, in the words of this app. */
  whenItEnds: string
  /** What stays available, in the words of this app. */
  whatStays: string
  supportUrl: string
  privacyUrl: string
}

/** What the phone found out. Times are milliseconds since 1970. */
export type StoreFacts = {
  /** From transactions whose signature by Apple was checked. */
  lifetime: "owned" | "revoked" | "none"
  /** The original purchase date of the trial, signed by Apple. */
  trialStartedAt: number | null
  trialRevoked: boolean
  /** Apple's list held something of ours whose signature did not check out. */
  unverified: boolean
  /** What an earlier check on this phone found. Only fills gaps, never overrules Apple. */
  remembered: {
    lifetime: boolean
    trialStartedAt: number | null
    /** When Apple's list last confirmed the permanent purchase. */
    verifiedAt: number
  } | null
  now: number
  /** The latest moment this phone is known to have reached. */
  latestSeen: number
  reminderDismissed: boolean
  /** Set by development builds only, to make a trial pass quickly. */
  shortTrialMs?: number | null
}

export type LicenseState =
  /** Apple has not answered yet. */
  | "verification-pending"
  | "not-activated"
  | "trial-active"
  | "trial-expired"
  | "permanent"
  /** Waiting for someone else's approval, such as a parent's. */
  | "purchase-pending"
  | "verification-error"

export type VerificationProblem =
  /** The phone's date went backwards. */
  | "clock"
  /** A signature did not check out, or an old record needs confirming. */
  | "unconfirmed"
  /** The App Store part of the phone did not answer. */
  | "store"

export type Trial = {
  startedAt: number
  expiresAt: number
  daysRemaining: number
  active: boolean
}

export type License = {
  state: LicenseState
  /** Whether everything in the app may be used. */
  access: boolean
  trial: Trial | null
  problem: VerificationProblem | null
  /** Apple refunded the permanent purchase or took it back. */
  revoked: boolean
}

export const CHECKING: License = {
  state: "verification-pending",
  access: false,
  trial: null,
  problem: null,
  revoked: false,
}

/** A clock may be this far off before it counts as changed. */
export const CLOCK_TOLERANCE_MS = DAY_MS

export const trialLength = (config: LicenseConfig, facts?: StoreFacts | null) =>
  facts?.shortTrialMs || config.trialDays * DAY_MS

export function trialAt(startedAt: number, lengthMs: number, now: number): Trial {
  const expiresAt = startedAt + lengthMs
  const left = expiresAt - now
  return {
    startedAt,
    expiresAt,
    daysRemaining: Math.max(0, Math.ceil(left / DAY_MS)),
    active: left > 0,
  }
}

/** The one place that decides about access. */
export function decide(facts: StoreFacts, config: LicenseConfig, purchasePending = false): License {
  const { lifetime, remembered, latestSeen } = facts
  const revoked = lifetime === "revoked"
  const result = (
    state: LicenseState,
    access: boolean,
    trial: Trial | null,
    problem: VerificationProblem | null = null
  ): License => ({ state, access, trial, problem, revoked })

  if (lifetime === "owned") return result("permanent", true, null)

  // Turning the clock back never gives time back.
  const now = Math.max(facts.now, latestSeen)
  const mayRemember = lifetime === "none" && remembered?.lifetime === true
  if (mayRemember && now - remembered.verifiedAt <= config.offlineGraceDays * DAY_MS) {
    return result("permanent", true, null)
  }

  const startedAt = facts.trialStartedAt ?? remembered?.trialStartedAt ?? null
  const found = startedAt === null ? null : trialAt(startedAt, trialLength(config, facts), now)
  const trial = found && facts.trialRevoked ? { ...found, active: false, daysRemaining: 0 } : found

  if (mayRemember) return result("verification-error", false, trial, "unconfirmed")

  if (trial) {
    const seen = Math.max(latestSeen, trial.startedAt)
    if (facts.now < seen - CLOCK_TOLERANCE_MS) {
      return result("verification-error", false, trial, "clock")
    }
  }
  if (purchasePending) return result("purchase-pending", trial?.active ?? false, trial)
  if (trial) return result(trial.active ? "trial-active" : "trial-expired", trial.active, trial)
  if (facts.unverified) return result("verification-error", false, null, "unconfirmed")
  return result("not-activated", false, null)
}

export function reminderIsDue(license: License, facts: StoreFacts, config: LicenseConfig) {
  const { state, trial } = license
  return (
    state === "trial-active" &&
    trial !== null &&
    !facts.reminderDismissed &&
    trial.daysRemaining <= config.reminderDays
  )
}

/** When the phone should show its one notification: mid-morning on the day, or never. */
export function notificationTime(trial: Trial, config: LicenseConfig, now: number): number | null {
  const day = new Date(trial.expiresAt - config.reminderDays * DAY_MS)
  day.setHours(10, 0, 0, 0)
  const at = day.getTime()
  return at > now && at < trial.expiresAt ? at : null
}

/* ── Words ─────────────────────────────────────────────────────────────── */

export const daysText = (days: number) => `${days} ${days === 1 ? "day" : "days"}`

export const formatDate = (time: number) =>
  new Date(time).toLocaleDateString("en-US", { dateStyle: "long" })

/** The status line in License & Access. */
export function statusText({ state, trial, problem }: License): string {
  switch (state) {
    case "permanent":
      return "Permanent Access — Purchased"
    case "trial-active":
      return `Free Trial — ${daysText(trial?.daysRemaining ?? 0)} remaining`
    case "trial-expired":
      return "Free Trial — Ended"
    case "purchase-pending":
      return "Purchase waiting for approval"
    case "verification-pending":
      return "Checking with the App Store…"
    case "verification-error":
      return problem === "clock" ? "Check the date on this device" : "Needs to be verified"
    case "not-activated":
      return "Trial not started"
  }
}

/** The small line under the app's name, during the trial only. */
export function countdownText({ state, trial }: License): string | null {
  if (state !== "trial-active" || !trial) return null
  return `${daysText(trial.daysRemaining)} left in trial`
}
