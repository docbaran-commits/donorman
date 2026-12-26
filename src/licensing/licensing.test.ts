import assert from "node:assert/strict"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { afterEach, describe, it } from "node:test"

import { LicenseManager } from "./license-manager.ts"
import {
  DAY_MS,
  countdownText,
  notificationTime,
  statusText,
  trialAt,
  type LicenseConfig,
} from "./policy.ts"
import { FakeApple, FakePhone } from "./testing/fake-app-store.ts"

const HOUR = DAY_MS / 24
const MINUTE = HOUR / 60
/** Noon, so that adding days never gets close to midnight. */
const START = new Date(2027, 0, 10, 12).getTime()

const configFor = (app: string): LicenseConfig => ({
  appName: app,
  trialProductId: `com.example.${app.toLowerCase()}.trial30`,
  lifetimeProductId: `com.example.${app.toLowerCase()}.lifetime`,
  trialDays: 30,
  reminderDays: 7,
  offlineGraceDays: 30,
  finishMinutes: 60,
  whenItEnds: "new calculations stop",
  whatStays: "Saved cases stay.",
  supportUrl: "https://example.com/support",
  privacyUrl: "https://example.com/privacy",
})
const APP = configFor("DonorMan")

const open: (() => void)[] = []
afterEach(() => open.splice(0).forEach((stop) => stop()))

const settle = () => new Promise((resolve) => setImmediate(resolve))

/** Opens the app the way the phone does, new or again. */
async function launch(phone: FakePhone, config = APP) {
  const manager = new LicenseManager(config, phone.install(config), phone.clock)
  const stop = manager.start()
  open.push(stop)
  await settle()
  return manager
}

async function withTrial(daysAgo = 0) {
  const apple = new FakeApple(START)
  const phone = new FakePhone(apple)
  const first = await launch(phone)
  await first.startTrial()
  apple.now += daysAgo * DAY_MS
  return { apple, phone, app: await launch(phone) }
}

const stateOf = (manager: LicenseManager) => manager.getView().license.state

describe("starting the trial", () => {
  it("shows the welcome to someone new, and starts nothing by itself", async () => {
    const apple = new FakeApple(START)
    const app = await launch(new FakePhone(apple))
    assert.equal(stateOf(app), "not-activated")
    assert.equal(app.getView().open, false)
    assert.equal(apple.sales.size, 0)
    assert.equal(app.getView().price, "$1.23")
  })

  it("opens everything for exactly 30 days from Apple's date", async () => {
    const { app } = await withTrial()
    const { license, open } = app.getView()
    assert.equal(license.state, "trial-active")
    assert.equal(open, true)
    assert.equal(license.trial?.startedAt, START)
    assert.equal(license.trial?.expiresAt, START + 30 * DAY_MS)
    assert.equal(license.trial?.daysRemaining, 30)
  })

  it("counts days and ends on the moment", () => {
    const at = (now: number) => trialAt(START, 30 * DAY_MS, now)
    assert.equal(at(START + 7 * DAY_MS).daysRemaining, 23)
    assert.equal(at(START + 30 * DAY_MS - 1).active, true)
    assert.equal(at(START + 30 * DAY_MS - 1).daysRemaining, 1)
    assert.equal(at(START + 30 * DAY_MS).active, false)
    assert.equal(at(START + 30 * DAY_MS).daysRemaining, 0)
  })

  it("says how it stands", async () => {
    const { app } = await withTrial(7)
    const { license } = app.getView()
    assert.equal(statusText(license), "Free Trial — 23 days remaining")
    assert.equal(countdownText(license), "23 days left in trial")
  })
})

describe("no second trial", () => {
  it("keeps the date after an update of the app", async () => {
    const { phone } = await withTrial(10)
    const updated = await launch(phone)
    assert.equal(updated.getView().license.trial?.daysRemaining, 20)
  })

  it("keeps the date after deleting and reinstalling, even with an empty keychain", async () => {
    const { phone } = await withTrial(31)
    phone.keychain = { remembered: null, latestSeen: 0, reminderDismissed: false }
    const app = await launch(phone)
    assert.equal(stateOf(app), "trial-expired")
    await app.startTrial()
    assert.equal(stateOf(app), "trial-expired")
    assert.match(app.getView().notice ?? "", /already used/)
  })

  it("keeps the date on another device with the same account", async () => {
    const { apple } = await withTrial(12)
    const app = await launch(new FakePhone(apple))
    assert.equal(app.getView().license.trial?.daysRemaining, 18)
  })

  it("does not start again when Apple's list is missing", async () => {
    const { phone } = await withTrial(31)
    phone.listMissing = true
    assert.equal(stateOf(await launch(phone)), "trial-expired")
  })
})

describe("buying", () => {
  it("works during the trial and removes everything about it at once", async () => {
    const { phone, app } = await withTrial(5)
    await app.turnOnNotification()
    assert.notEqual(phone.notification, null)
    await app.purchase()
    const view = app.getView()
    assert.equal(view.license.state, "permanent")
    assert.equal(statusText(view.license), "Permanent Access — Purchased")
    assert.equal(view.license.trial, null)
    assert.equal(countdownText(view.license), null)
    assert.equal(view.reminderDue, false)
    assert.equal(phone.notification, null)
  })

  it("works after the trial", async () => {
    const { apple, app } = await withTrial(45)
    assert.equal(app.getView().open, false)
    await app.purchase()
    assert.equal(app.getView().open, true)
    apple.now += 1000 * DAY_MS
    await app.resume()
    assert.equal(app.getView().open, true)
  })

  it("works without ever starting the trial", async () => {
    const app = await launch(new FakePhone(new FakeApple(START)))
    await app.purchase()
    assert.equal(stateOf(app), "permanent")
  })

  for (const outcome of ["failed", "cancelled", "unverified", "unavailable", "not-allowed"] as const) {
    it(`unlocks nothing when it is ${outcome}`, async () => {
      const { apple, app } = await withTrial(45)
      apple.next = outcome
      await app.purchase()
      const view = app.getView()
      assert.equal(view.license.state, "trial-expired")
      assert.equal(view.open, false)
      assert.equal(view.busy, null)
      assert.ok(view.notice)
    })
  }

  it("waits for approval, then unlocks by itself", async () => {
    const { apple, phone, app } = await withTrial(45)
    apple.next = "pending"
    await app.purchase()
    assert.equal(stateOf(app), "purchase-pending")
    assert.equal(app.getView().open, false)
    apple.approve(phone.account, APP.lifetimeProductId)
    await settle()
    assert.equal(stateOf(app), "permanent")
    assert.equal(app.getView().notice, null)
  })

  it("keeps an active trial open while it waits", async () => {
    const { apple, app } = await withTrial(3)
    apple.next = "pending"
    await app.purchase()
    assert.equal(stateOf(app), "purchase-pending")
    assert.equal(app.getView().open, true)
  })

  it("a trial that waits for approval opens nothing until then", async () => {
    const apple = new FakeApple(START)
    const phone = new FakePhone(apple)
    const app = await launch(phone)
    apple.next = "pending"
    await app.startTrial()
    assert.equal(app.getView().open, false)
    apple.approve(phone.account, APP.trialProductId)
    await settle()
    assert.equal(stateOf(app), "trial-active")
  })

  it("a refund ends permanent access, also without a restart", async () => {
    const { apple, phone, app } = await withTrial(45)
    await app.purchase()
    apple.refund(phone.account, APP.lifetimeProductId)
    await settle()
    assert.equal(stateOf(app), "trial-expired")
    assert.equal(app.getView().license.revoked, true)
    assert.equal(app.getView().open, false)
  })

  it("a refund during the trial goes back to the trial", async () => {
    const { apple, phone, app } = await withTrial(5)
    await app.purchase()
    apple.refund(phone.account, APP.lifetimeProductId)
    await settle()
    assert.equal(stateOf(app), "trial-active")
  })

  it("a trial that Apple took back is over", async () => {
    const { apple, phone, app } = await withTrial(5)
    apple.refund(phone.account, APP.trialProductId)
    await settle()
    assert.equal(stateOf(app), "trial-expired")
  })
})

describe("restoring", () => {
  it("finds the purchase on another device", async () => {
    const { apple, app } = await withTrial(2)
    await app.purchase()
    const other = new FakePhone(apple)
    other.listMissing = true
    const there = await launch(other)
    assert.equal(stateOf(there), "not-activated")
    await there.restore()
    assert.equal(stateOf(there), "permanent")
    assert.match(there.getView().notice ?? "", /restored/)
  })

  it("says so when there is nothing", async () => {
    const app = await launch(new FakePhone(new FakeApple(START)))
    await app.restore()
    assert.equal(stateOf(app), "not-activated")
    assert.match(app.getView().notice ?? "", /No permanent purchase/)
  })
})

describe("without a connection", () => {
  it("keeps the trial and the purchase", async () => {
    const { apple, phone, app } = await withTrial(3)
    apple.online = false
    assert.equal(stateOf(await launch(phone)), "trial-active")
    apple.online = true
    await app.purchase()
    apple.online = false
    phone.listMissing = true
    const again = await launch(phone)
    assert.equal(stateOf(again), "permanent")
    await again.restore()
    assert.equal(stateOf(again), "permanent")
  })

  it("asks to verify an old record that Apple's list no longer confirms", async () => {
    const { apple, phone, app } = await withTrial(3)
    await app.purchase()
    phone.listMissing = true
    apple.now += 31 * DAY_MS
    const later = await launch(phone)
    assert.equal(stateOf(later), "verification-error")
    assert.equal(later.getView().open, false)
    await later.retry()
    assert.equal(stateOf(later), "permanent")
  })

  it("starts no trial, and says why", async () => {
    const apple = new FakeApple(START)
    apple.online = false
    const app = await launch(new FakePhone(apple))
    assert.equal(app.getView().offline, true)
    await app.startTrial()
    assert.equal(stateOf(app), "not-activated")
    assert.match(app.getView().notice ?? "", /can’t be reached/)
  })

  it("no answer is an error with a way out, not a missing trial", async () => {
    const { phone } = await withTrial(3)
    phone.broken = true
    const app = await launch(phone)
    assert.equal(stateOf(app), "verification-error")
    phone.broken = false
    await app.retry()
    assert.equal(stateOf(app), "trial-active")
    phone.broken = true
    await app.resume()
    assert.equal(stateOf(app), "trial-active")
  })

  it("a signature that does not check out opens nothing", async () => {
    const phone = new FakePhone(new FakeApple(START))
    phone.tampered = true
    const app = await launch(phone)
    assert.equal(stateOf(app), "verification-error")
    assert.equal(app.getView().open, false)
  })
})

describe("a changed clock", () => {
  it("turning it back asks for verification instead of giving time", async () => {
    const { phone } = await withTrial(31)
    phone.clockError = -20 * DAY_MS
    const app = await launch(phone)
    assert.equal(stateOf(app), "verification-error")
    assert.equal(app.getView().license.problem, "clock")
    await app.retry()
    assert.equal(app.getView().license.problem, "clock")
    assert.match(app.getView().notice ?? "", /Set Automatically/)
    phone.clockError = 0
    await app.retry()
    assert.equal(stateOf(app), "trial-expired")
  })

  it("turning it back before the trial began is noticed on a new device too", async () => {
    const { apple } = await withTrial(10)
    const other = new FakePhone(apple)
    other.clockError = -15 * DAY_MS
    assert.equal((await launch(other)).getView().license.problem, "clock")
  })

  it("a small change gives nothing back either", async () => {
    const { phone } = await withTrial(30)
    phone.clockError = -20 * HOUR
    assert.equal(stateOf(await launch(phone)), "trial-expired")
  })

  it("an honest mistake can be put right", async () => {
    const { phone } = await withTrial(3)
    phone.clockError = 60 * DAY_MS
    assert.equal(stateOf(await launch(phone)), "trial-expired")
    phone.clockError = 0
    const app = await launch(phone)
    assert.equal(app.getView().license.problem, "clock")
    await app.retry()
    assert.equal(app.getView().license.trial?.daysRemaining, 27)
  })

  it("never matters to someone who bought it", async () => {
    const { phone, app } = await withTrial(3)
    await app.purchase()
    phone.clockError = -500 * DAY_MS
    assert.equal(stateOf(await launch(phone)), "permanent")
  })
})

describe("the reminder", () => {
  it("comes at seven days, not before", async () => {
    const { apple, app } = await withTrial(22)
    assert.equal(app.getView().reminderDue, false)
    apple.now += DAY_MS
    await app.resume()
    assert.equal(app.getView().license.trial?.daysRemaining, 7)
    assert.equal(app.getView().reminderDue, true)
  })

  it("comes at the next launch if the app was closed that day", async () => {
    const { app } = await withTrial(27)
    assert.equal(app.getView().reminderDue, true)
  })

  it("stays away once dismissed", async () => {
    const { phone, app } = await withTrial(24)
    await app.dismissReminder()
    assert.equal(app.getView().reminderDue, false)
    assert.equal((await launch(phone)).getView().reminderDue, false)
  })

  it("is not shown after the trial", async () => {
    const { app } = await withTrial(31)
    assert.equal(app.getView().reminderDue, false)
  })

  it("the notification is for mid-morning on day 23, and only if asked for", async () => {
    const { phone, app } = await withTrial(1)
    assert.equal(phone.notification, null)
    await app.turnOnNotification()
    assert.equal(app.getView().notification, "on")
    assert.equal(phone.notification, new Date(2027, 1, 2, 10).getTime())
    assert.equal((await launch(phone)).getView().notification, "on")
  })

  it("is not offered when the day has passed, and accepts a no", async () => {
    const trial = trialAt(START, 30 * DAY_MS, START + 24 * DAY_MS)
    assert.equal(notificationTime(trial, APP, START + 24 * DAY_MS), null)
    const { phone, app } = await withTrial(1)
    phone.notificationsAllowed = false
    await app.turnOnNotification()
    assert.equal(app.getView().notification, "denied")
  })
})

describe("work in progress when the trial ends", () => {
  it("may be finished, and nothing new begun", async () => {
    const { apple, app } = await withTrial(29)
    app.setWorking(true)
    apple.now += DAY_MS
    await app.resume()
    assert.equal(stateOf(app), "trial-expired")
    assert.equal(app.getView().open, true)
    app.setWorking(false)
    assert.equal(app.getView().open, false)
    app.setWorking(true)
    assert.equal(app.getView().open, false)
  })

  it("does not stay open for good", async () => {
    const { apple, app } = await withTrial(29)
    app.setWorking(true)
    apple.now += DAY_MS
    await app.resume()
    apple.now += 59 * MINUTE
    await app.resume()
    assert.equal(app.getView().open, true)
    apple.now += 2 * MINUTE
    await app.resume()
    assert.equal(app.getView().open, false)
  })
})

describe("three apps", () => {
  it("each has its own trial and purchase", async () => {
    const apple = new FakeApple(START)
    const [donor, hemo, refer] = await Promise.all(
      ["DonorMan", "HemoMan", "ReferMan"].map((name) =>
        launch(new FakePhone(apple), configFor(name))
      )
    )
    await donor.purchase()
    await hemo.startTrial()
    await Promise.all([donor, hemo, refer].map((app) => app.resume()))
    assert.deepEqual([donor, hemo, refer].map(stateOf), ["permanent", "trial-active", "not-activated"])
  })
})

/* ── What only the files can tell ──────────────────────────────────────── */

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")
const SWIFT = "../../ios/App/App/Licensing/"

describe("the files", () => {
  it("DonorMan's products are the same in the app and in the Xcode test store", async () => {
    const { LICENSE } = await import("../lib/license-config.ts")
    const { products } = JSON.parse(read("../../ios/App/App/Products.storekit"))
    const found = products.map((p: { productID: string; type: string; displayPrice: string }) => [
      p.productID,
      p.type,
      Number(p.displayPrice) === 0,
    ])
    assert.deepEqual(found, [
      [LICENSE.trialProductId, "NonConsumable", true],
      [LICENSE.lifetimeProductId, "NonConsumable", false],
    ])
    assert.equal(LICENSE.trialDays, 30)
    assert.equal(LICENSE.reminderDays, 7)
  })

  it("a shorter trial exists in development builds only", () => {
    const uses = readdirSync(new URL(SWIFT, import.meta.url)).flatMap((name) => {
      const text = read(SWIFT + name)
      const outside = text.replace(/#if DEBUG[\s\S]*?#endif/g, "")
      assert.doesNotMatch(outside, /LICENSING_TRIAL_SECONDS|shortTrialMs/, name)
      return text.includes("LICENSING_TRIAL_SECONDS") ? [name] : []
    })
    assert.deepEqual(uses, ["LicensingPlugin.swift"])
  })

  it("the module knows nothing about the app it is in", () => {
    for (const name of readdirSync(new URL("./", import.meta.url))) {
      if (!/\.(ts|tsx|css)$/.test(name) || name.endsWith(".test.ts")) continue
      assert.doesNotMatch(read(`./${name}`), /donorman|\bphm\b|from "@\/|from "\.\.\//i, name)
    }
    for (const name of readdirSync(new URL(SWIFT, import.meta.url))) {
      assert.doesNotMatch(read(SWIFT + name), /donorman/i, name)
    }
  })

  it("the pretend App Store is not in a finished build", () => {
    const chunks = new URL("../../out/_next/static/chunks/", import.meta.url)
    if (!existsSync(chunks)) return
    for (const name of readdirSync(chunks)) {
      if (!name.endsWith(".js")) continue
      assert.doesNotMatch(readFileSync(new URL(name, chunks), "utf8"), /StoreKit did not answer/, name)
    }
  })
})
