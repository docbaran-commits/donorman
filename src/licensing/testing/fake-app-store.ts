/**
 * A pretend App Store, for the tests and for looking at the screens during
 * development. It follows what Apple documents: one trial per Apple Account and
 * app, with a date that never changes. It is never part of a production build.
 */
import type { LicenseStore, Outcome, StoreAnswer } from "../license-manager.ts"
import { CLOCK_TOLERANCE_MS, type LicenseConfig, type StoreFacts } from "../policy.ts"

type Sale = { boughtAt: number; revoked: boolean }

/** Apple's side: what each Apple Account bought. Real time passes only here. */
export class FakeApple {
  now: number
  online = true
  sales = new Map<string, Sale>()
  /** What happens to the next purchase. */
  next: Outcome = "done"
  listeners = new Set<() => void>()

  constructor(now: number) {
    this.now = now
  }

  private key = (account: string, product: string) => `${account} ${product}`

  sale = (account: string, product: string) => this.sales.get(this.key(account, product))

  sell(account: string, product: string) {
    const before = this.sale(account, product)
    if (before && !before.revoked) return
    this.sales.set(this.key(account, product), {
      // A purchase that was ever made keeps its original date.
      boughtAt: before?.boughtAt ?? this.now,
      revoked: false,
    })
  }

  /** Someone approved it later, on another device. */
  approve(account: string, product: string) {
    this.sell(account, product)
    this.listeners.forEach((tell) => tell())
  }

  refund(account: string, product: string) {
    const sale = this.sale(account, product)
    if (sale) sale.revoked = true
    this.listeners.forEach((tell) => tell())
  }
}

/** An iPhone with its keychain, which outlives the app. */
export class FakePhone {
  apple: FakeApple
  account: string
  /** How far the phone's clock is off. */
  clockError = 0
  keychain: {
    remembered: StoreFacts["remembered"]
    latestSeen: number
    reminderDismissed: boolean
  } = { remembered: null, latestSeen: 0, reminderDismissed: false }
  /** Apple's list is missing on this phone, although it has it. */
  listMissing = false
  tampered = false
  broken = false
  notification: number | null = null
  notificationsAllowed = true

  constructor(apple: FakeApple, account = "clinician") {
    this.apple = apple
    this.account = account
  }

  clock = () => this.apple.now + this.clockError

  /** Installs the app, or installs it again. */
  install(config: LicenseConfig): LicenseStore {
    const answer = async (outcome: Outcome): Promise<StoreAnswer> => ({
      outcome,
      facts: this.read(config),
    })
    return {
      read: async () => {
        if (this.broken) throw new Error("StoreKit did not answer")
        return this.read(config)
      },
      price: async () => {
        if (!this.apple.online) throw new Error("offline")
        return "$1.23"
      },
      buy: async (which) => {
        if (!this.apple.online) return answer("offline")
        const outcome = this.apple.next
        if (outcome === "done") {
          const id = which === "trial" ? config.trialProductId : config.lifetimeProductId
          this.apple.sell(this.account, id)
          if (which === "lifetime") this.notification = null
        }
        return answer(outcome)
      },
      restore: async () => {
        if (!this.apple.online) return answer("offline")
        this.listMissing = false
        const { now } = this.apple
        // Apple's signature carries the real time, which confirms the phone's own.
        if (Math.abs(now - this.clock()) < CLOCK_TOLERANCE_MS) {
          this.keychain.latestSeen = Math.max(now, this.clock())
        }
        const { remembered } = this.keychain
        if (remembered) this.keychain.remembered = { ...remembered, lifetime: false }
        return answer("done")
      },
      dismissReminder: async () => {
        this.keychain.reminderDismissed = true
      },
      notify: async (at, ask) => {
        if (!this.notificationsAllowed || (!ask && this.notification === null)) return false
        this.notification = at
        return true
      },
      cancelNotification: async () => {
        this.notification = null
      },
      onChange: (listener) => {
        this.apple.listeners.add(listener)
        return () => {
          this.apple.listeners.delete(listener)
        }
      },
    }
  }

  /** What the Swift side does: Apple's list first, then the phone's own record. */
  private read(config: LicenseConfig): StoreFacts {
    const { keychain } = this
    const now = this.clock()
    const list = (id: string) =>
      this.listMissing || this.tampered ? undefined : this.apple.sale(this.account, id)
    const trial = list(config.trialProductId)
    const lifetime = list(config.lifetimeProductId)
    if (trial || lifetime) {
      const old = keychain.remembered
      keychain.remembered = {
        lifetime: lifetime ? !lifetime.revoked : (old?.lifetime ?? false),
        trialStartedAt: trial?.boughtAt ?? old?.trialStartedAt ?? null,
        verifiedAt: lifetime && !lifetime.revoked ? now : (old?.verifiedAt ?? 0),
      }
    }
    const facts: StoreFacts = {
      lifetime: lifetime ? (lifetime.revoked ? "revoked" : "owned") : "none",
      trialStartedAt: trial?.boughtAt ?? null,
      trialRevoked: trial?.revoked ?? false,
      unverified: this.tampered,
      remembered: keychain.remembered,
      now,
      latestSeen: Math.max(keychain.latestSeen, trial?.boughtAt ?? 0),
      reminderDismissed: keychain.reminderDismissed,
    }
    keychain.latestSeen = Math.max(facts.latestSeen, now)
    return facts
  }
}
