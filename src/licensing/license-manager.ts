/**
 * Keeps the license up to date and carries out what the user asks for. The App
 * Store is behind `LicenseStore`, so whole histories can be tested with a pretend one.
 */
import {
  CHECKING,
  decide,
  notificationTime,
  reminderIsDue,
  type License,
  type LicenseConfig,
  type StoreFacts,
} from "./policy.ts"

export type Outcome =
  /** Done and verified. For a restore: Apple answered. */
  | "done"
  | "cancelled"
  | "pending"
  /** No connection to the App Store. */
  | "offline"
  /** The product is not in the App Store, or not in this country. */
  | "unavailable"
  /** Purchases are switched off on this phone. */
  | "not-allowed"
  | "unverified"
  | "failed"

export type StoreAnswer = { outcome: Outcome; facts: StoreFacts }

export type LicenseStore = {
  /** What Apple's records on this phone say. Never asks the user anything. */
  read(): Promise<StoreFacts>
  /** The localized price of permanent access. Rejects without a connection. */
  price(): Promise<string | null>
  buy(which: "trial" | "lifetime"): Promise<StoreAnswer>
  /** Asks Apple for everything again. May ask for the Apple Account password. */
  restore(): Promise<StoreAnswer>
  dismissReminder(): Promise<void>
  /** Whether the phone will show the notification. Asks for permission if `ask` is set. */
  notify(at: number, ask: boolean): Promise<boolean>
  cancelNotification(): Promise<void>
  /** Something was bought, approved, refunded or taken back. */
  onChange(listener: () => void): () => void
}

export type Task = "trial" | "lifetime" | "restore"

export type LicenseView = {
  license: License
  /** Work that was under way when access ended may be finished. */
  finishing: boolean
  /** Whether the calculator, or whatever the app does, is open. */
  open: boolean
  price: string | null
  /** The App Store could not be reached for the price. */
  offline: boolean
  busy: Task | null
  notice: string | null
  reminderDue: boolean
  notification: "on" | "off" | "denied" | "too-late"
}

const START: LicenseView = {
  license: CHECKING,
  finishing: false,
  open: false,
  price: null,
  offline: false,
  busy: null,
  notice: null,
  reminderDue: false,
  notification: "off",
}

/** Days left are counted again at least this often while the app stays open. */
const TICK_MS = 60 * 60 * 1000
/** How long the phone may take to answer at launch. */
const ANSWER_LIMIT_MS = 10_000

export class LicenseManager {
  readonly config: LicenseConfig
  private store: LicenseStore
  private clock: () => number
  private view: LicenseView = START
  private facts: StoreFacts | null = null
  private listeners = new Set<() => void>()
  private timer: ReturnType<typeof setTimeout> | undefined
  private working = false
  /** When unfinished work has to be done. */
  private finishBy: number | null = null
  /** What is waiting for someone's approval. */
  private pending: Task | null = null
  /** Goes up with every question to the store, so a late answer never replaces a newer one. */
  private question = 0

  constructor(config: LicenseConfig, store: LicenseStore, clock: () => number = Date.now) {
    this.config = config
    this.store = store
    this.clock = clock
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getView = () => this.view

  /** Call once at launch. Returns how to stop. */
  start() {
    const disconnect = this.store.onChange(() => void this.refresh())
    void this.refresh()
    void this.loadPrice()
    return () => {
      disconnect()
      clearTimeout(this.timer)
    }
  }

  /** At launch, on return to the app, and whenever Apple reports something. */
  async refresh() {
    const question = ++this.question
    // A late answer still counts. Until then, there is something to tap.
    const slow = setTimeout(() => {
      if (question === this.question && !this.facts) this.noAnswer()
    }, ANSWER_LIMIT_MS)
    try {
      const facts = await this.store.read()
      if (question === this.question) this.learn(facts)
    } catch {
      if (question !== this.question) return
      // What was known stays true. A failure to ask is never taken for "nothing bought".
      if (this.facts) return this.update()
      this.noAnswer()
    } finally {
      clearTimeout(slow)
    }
  }

  private noAnswer() {
    this.set({
      license: { ...CHECKING, state: "verification-error", problem: "store" },
      open: false,
    })
  }

  async loadPrice() {
    try {
      const price = await this.store.price()
      this.set({ price, offline: false })
    } catch {
      this.set({ offline: this.view.price === null })
    }
  }

  /** The app came back to the front. */
  async resume() {
    if (this.view.price === null) void this.loadPrice()
    await this.refresh()
  }

  /** "Try again" after a verification problem or without a connection. */
  async retry() {
    if (this.view.license.state === "verification-error" && this.facts) return this.restore()
    this.set({ notice: null })
    await Promise.all([this.refresh(), this.loadPrice()])
  }

  startTrial = () =>
    this.run("trial", () => this.store.buy("trial"), (outcome) => {
      const { state } = this.view.license
      if (outcome !== "done") return this.explain(outcome)
      return state === "trial-expired"
        ? "The free trial was already used with this Apple Account."
        : null
    })

  purchase = () =>
    this.run("lifetime", () => this.store.buy("lifetime"), (outcome) => this.explain(outcome))

  restore = () =>
    this.run("restore", () => this.store.restore(), (outcome) => {
      const { state, problem } = this.view.license
      if (problem === "clock" && outcome !== "cancelled" && outcome !== "offline") {
        return "The date on this device doesn’t match the App Store. In the Settings app, open General, then Date & Time, turn on Set Automatically, and try again."
      }
      if (outcome !== "done") return this.explain(outcome)
      if (state === "permanent") return "Your purchase is restored."
      const none = "No permanent purchase was found for this Apple Account."
      return state === "trial-active" ? `${none} Your free trial is still active.` : none
    })

  async dismissReminder() {
    if (!this.facts) return
    this.learn({ ...this.facts, reminderDismissed: true })
    await this.store.dismissReminder().catch(noop)
  }

  /** The user asked for the one notification, so the phone may ask for permission. */
  async turnOnNotification() {
    const at = this.notificationAt()
    if (at === null) return
    const on = await this.store.notify(at, true).catch(() => false)
    // It may have been bought while the phone was asking.
    if (on && this.notificationAt() === null) return void this.store.cancelNotification().catch(noop)
    this.set({ notification: on ? "on" : "denied" })
  }

  async turnOffNotification() {
    this.set({ notification: "off" })
    await this.store.cancelNotification().catch(noop)
  }

  /** Whether the user is in the middle of something that must not be cut off. */
  setWorking(working: boolean) {
    if (working === this.working) return
    this.working = working
    this.update()
  }

  clearNotice() {
    if (this.view.notice) this.set({ notice: null })
  }

  /* ── Inside ──────────────────────────────────────────────────────────── */

  private async run(
    task: Task,
    ask: () => Promise<StoreAnswer>,
    explain: (outcome: Outcome) => string | null
  ) {
    if (this.view.busy) return
    this.set({ busy: task, notice: null })
    try {
      const { outcome, facts } = await ask()
      this.question++
      if (task !== "restore") this.pending = outcome === "pending" ? task : null
      this.learn(facts)
      this.set({ notice: explain(outcome) })
    } catch {
      this.set({ notice: this.explain("failed") })
    } finally {
      this.set({ busy: null })
    }
    if (this.view.price === null) void this.loadPrice()
  }

  private explain(outcome: Outcome): string | null {
    switch (outcome) {
      case "done":
        return null
      case "cancelled":
        return "Cancelled. Nothing was purchased."
      case "pending":
        return `Waiting for approval. ${this.config.appName} unlocks by itself once Apple confirms it.`
      case "offline":
        return "The App Store can’t be reached. Check the internet connection and try again."
      case "unavailable":
        return "The App Store doesn’t offer this right now. Please try again later."
      case "not-allowed":
        return "Purchases are turned off on this device. Check Screen Time in the Settings app."
      case "unverified":
        return "Apple’s confirmation couldn’t be verified, so nothing was unlocked. Tap Restore Purchases to try again."
      default:
        return "That didn’t work. Please try again."
    }
  }

  private learn(facts: StoreFacts) {
    const first = this.facts === null
    this.facts = facts
    const trialApproved = this.pending === "trial" && facts.trialStartedAt !== null
    if ((this.pending && facts.lifetime === "owned") || trialApproved) {
      this.pending = null
      this.set({ notice: null })
    }
    this.update()
    const { state } = this.view.license
    if (state === "permanent" || state === "trial-expired" || state === "not-activated") {
      // Nobody who has bought it, or can no longer use it, is reminded of a trial.
      if (first || this.view.notification === "on") void this.turnOffNotification()
    } else if (state !== "trial-active") {
      return
    } else if (this.notificationAt() === null) {
      this.set({ notification: "too-late" })
    } else if (first) {
      void this.findNotification()
    }
  }

  /** Whether the notification was asked for on an earlier day. */
  private async findNotification() {
    const at = this.notificationAt()
    if (at === null) return
    const on = await this.store.notify(at, false).catch(() => false)
    if (on && this.notificationAt() === null) return this.turnOffNotification()
    if (on) this.set({ notification: "on" })
  }

  private notificationAt() {
    const { state, trial } = this.view.license
    if (state !== "trial-active" || !trial) return null
    return notificationTime(trial, this.config, this.clock())
  }

  /** Work out everything again from what is known and what time it is. */
  private update() {
    clearTimeout(this.timer)
    if (!this.facts) return
    const now = this.clock()
    this.facts = { ...this.facts, now, latestSeen: Math.max(this.facts.latestSeen, now) }
    const license = decide(this.facts, this.config, this.pending !== null)

    // Only someone who had access can have something to finish.
    if (license.access || !this.working) this.finishBy = null
    else if (this.view.license.access) this.finishBy = now + this.config.finishMinutes * 60 * 1000
    const finishing = this.finishBy !== null && now < this.finishBy

    this.set({
      license,
      finishing,
      open: license.access || finishing,
      reminderDue: reminderIsDue(license, this.facts, this.config),
    })

    const next = Math.min(
      license.trial?.active ? license.trial.expiresAt - now : TICK_MS,
      finishing && this.finishBy ? this.finishBy - now : TICK_MS,
      TICK_MS
    )
    if (license.state !== "permanent") {
      this.timer = setTimeout(() => this.update(), Math.max(next, 0) + 50)
    }
  }

  private set(change: Partial<LicenseView>) {
    this.view = { ...this.view, ...change }
    for (const listener of this.listeners) listener()
  }
}

function noop() {}
