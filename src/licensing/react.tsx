"use client"

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"

import { LicenseManager, type LicenseStore, type LicenseView } from "./license-manager.ts"
import { countdownText, daysText, formatDate, statusText, type LicenseConfig } from "./policy.ts"
import { appStore, hasAppStore } from "./storekit.ts"

const ManagerContext = createContext<LicenseManager | null>(null)

/**
 * Wrap the app in this. Without an App Store, as in a browser, there is no
 * license to check and nothing below shows anything.
 */
export function LicenseProvider({
  config,
  preview,
  children,
}: {
  config: LicenseConfig
  /** Development only: a pretend App Store to look at the screens with. */
  preview?: (config: LicenseConfig) => Promise<LicenseStore | null>
  children: ReactNode
}) {
  const [manager, setManager] = useState<LicenseManager | null>(null)

  useEffect(() => {
    let open = true
    let stop = () => {}
    const begin = (store: LicenseStore | null) => {
      if (!open || !store) return
      const next = new LicenseManager(config, store)
      stop = next.start()
      setManager(next)
    }
    if (hasAppStore()) begin(appStore(config))
    else if (preview) void preview(config).then(begin)
    return () => {
      open = false
      stop()
    }
  }, [config, preview])

  useEffect(() => {
    if (!manager) return
    const onVisible = () => {
      if (document.visibilityState === "visible") void manager.resume()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [manager])

  return <ManagerContext.Provider value={manager}>{children}</ManagerContext.Provider>
}

const never = () => () => {}
const nothing = () => null

export type LicenseHandle = LicenseView & { manager: LicenseManager }

/** null where there is nothing to buy, such as in a browser. */
export function useLicense(): LicenseHandle | null {
  const manager = useContext(ManagerContext)
  const view = useSyncExternalStore(
    manager?.subscribe ?? never,
    manager?.getView ?? nothing,
    nothing
  )
  return manager && view ? { ...view, manager } : null
}

/** Tell the license whether the user is in the middle of something. */
export function useWorkInProgress(working: boolean) {
  const manager = useContext(ManagerContext)
  useEffect(() => manager?.setWorking(working), [manager, working])
}

/** "23 days left in trial", or null. */
export function useCountdown() {
  const license = useLicense()
  return license && countdownText(license.license)
}

/* ── Pieces ────────────────────────────────────────────────────────────── */

const BENEFITS = [
  "Full access to all features",
  "No subscription",
  "No automatic charges",
  "One-time purchase for permanent access",
]

function PurchaseButton({ license, primary }: { license: LicenseHandle; primary?: boolean }) {
  const { price, busy, manager } = license
  return (
    <button
      type="button"
      className={primary ? "license-button license-primary" : "license-button"}
      disabled={busy !== null}
      onClick={() => void manager.purchase()}
    >
      {busy === "lifetime" ? "Please wait…" : `Purchase Full Access${price ? ` —\u00a0${price}` : ""}`}
    </button>
  )
}

function RestoreButton({ license }: { license: LicenseHandle }) {
  const { busy, manager } = license
  return (
    <button
      type="button"
      className="license-button"
      disabled={busy !== null}
      onClick={() => void manager.restore()}
    >
      {busy === "restore" ? "Please wait…" : "Restore Purchases"}
    </button>
  )
}

/** What just happened, and what is in the way. */
function Notices({ license }: { license: LicenseHandle }) {
  const { notice, offline, busy, manager } = license
  return (
    <div role="status">
      {notice && <p className="license-notice">{notice}</p>}
      {offline && !notice && (
        <p className="license-notice">
          The App Store can’t be reached, so the price isn’t shown.{" "}
          <button
            type="button"
            className="license-link"
            disabled={busy !== null}
            onClick={() => void manager.retry()}
          >
            Try again
          </button>
        </p>
      )}
    </div>
  )
}

function Links({ config }: { config: LicenseConfig }) {
  return (
    <p className="license-links">
      <a className="license-link" href={config.supportUrl} target="_blank" rel="noreferrer">
        Support
      </a>
      <a className="license-link" href={config.privacyUrl} target="_blank" rel="noreferrer">
        Privacy policy
      </a>
    </p>
  )
}

/* ── Screens ───────────────────────────────────────────────────────────── */

/**
 * Covers the app when it may not be used: the welcome, the end of the trial, or a
 * license that has to be verified. Shows nothing to anyone with a valid license.
 */
export function LicenseGate({
  existing,
}: {
  /** What the user already has in the app stays within reach, even without a license. */
  existing?: { label: string; onOpen: () => void } | null
}) {
  const license = useLicense()
  const titleId = useId()
  if (!license || license.open) return null

  const { manager, busy } = license
  const { state, trial, problem, revoked } = license.license
  const { config } = manager
  const screen =
    state === "verification-pending"
      ? "checking"
      : state === "verification-error"
        ? "verify"
        : trial
          ? "expired"
          : "welcome"
  const refunded = revoked && (
    <p className="license-notice">Apple refunded or withdrew the purchase of permanent access.</p>
  )

  return (
    <div
      className="license-screen"
      data-screen={screen}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="license-card">
        {screen === "checking" && (
          <h1 id={titleId} className="license-title">
            Checking with the App Store…
          </h1>
        )}

        {screen === "welcome" && (
          <>
            <div>
              <p className="license-app">{config.appName}</p>
              <h1 id={titleId} className="license-title">
                {config.trialDays}-Day Free Trial
              </h1>
              <p className="license-lead">
                Experience every feature of the application for {config.trialDays} days.
              </p>
              <ul className="license-benefits">
                {BENEFITS.map((benefit) => (
                  <li key={benefit}>{benefit}</li>
                ))}
              </ul>
              <p className="license-text">
                <strong>When the trial ends:</strong> {config.whenItEnds} until you buy permanent
                access. {config.whatStays}
              </p>
            </div>
            <div>
              {refunded}
              <Notices license={license} />
              <button
                type="button"
                className="license-button license-primary"
                disabled={busy !== null}
                onClick={() => void manager.startTrial()}
              >
                {busy === "trial" ? "Starting…" : "Start Free Trial"}
              </button>
              <PurchaseButton license={license} />
              <RestoreButton license={license} />
              <Links config={config} />
            </div>
          </>
        )}

        {screen === "expired" && (
          <>
            <div>
              <p className="license-app">{config.appName}</p>
              <h1 id={titleId} className="license-title">
                Your {config.trialDays}-day free trial has ended.
              </h1>
              <p className="license-lead">
                Continue using the application with a one-time purchase. No subscription or
                recurring fees.
              </p>
              <p className="license-text">Until then, {config.whenItEnds}.</p>
              {existing && (
                <button type="button" className="license-link" onClick={existing.onOpen}>
                  {existing.label}
                </button>
              )}
            </div>
            <div>
              {refunded}
              <Notices license={license} />
              <PurchaseButton license={license} primary />
              <RestoreButton license={license} />
              <Links config={config} />
            </div>
          </>
        )}

        {screen === "verify" && (
          <>
            <div>
              <p className="license-app">{config.appName}</p>
              <h1 id={titleId} className="license-title">
                {problem === "clock" ? "Check the date on this device" : "Please verify your access"}
              </h1>
              <p className="license-lead">
                {problem === "clock"
                  ? "The date is earlier than the last time the app was used. In the Settings app, open General, then Date & Time, and turn on Set Automatically. Then connect to the internet and tap Try Again."
                  : problem === "store"
                    ? "The App Store didn’t answer. This doesn’t mean that your trial or purchase is gone."
                    : "Your trial or purchase has to be confirmed with the App Store. Connect to the internet and tap Try Again. Nothing you bought is lost."}
              </p>
              {existing && (
                <button type="button" className="license-link" onClick={existing.onOpen}>
                  {existing.label}
                </button>
              )}
            </div>
            <div>
              <Notices license={license} />
              <button
                type="button"
                className="license-button license-primary"
                disabled={busy !== null}
                onClick={() => void manager.retry()}
              >
                {busy === "restore" ? "Please wait…" : "Try Again"}
              </button>
              <PurchaseButton license={license} />
              {problem === "store" && <RestoreButton license={license} />}
              <Links config={config} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** "License & Access", for the settings of the app. */
export function LicenseSettings() {
  const license = useLicense()
  if (!license) return null
  const { manager, notification, finishing } = license
  const { state, trial, revoked } = license.license
  const { config } = manager
  const status = (
    <div className="license-status">
      <p className="license-label">Status</p>
      <p className="license-value">{statusText(license.license)}</p>
    </div>
  )

  if (state === "permanent") {
    return (
      <div className="license-section">
        {status}
        {license.notice && <Notices license={license} />}
      </div>
    )
  }

  return (
    <div className="license-section">
      {status}
      {trial && state !== "verification-error" && (
        <div className="license-status">
          <p className="license-label">{trial.active ? "Trial ends" : "Trial ended"}</p>
          <p className="license-value">
            {formatDate(trial.expiresAt)}
            {trial.active && state === "purchase-pending" && ` (${daysText(trial.daysRemaining)} left)`}
          </p>
        </div>
      )}
      {revoked && (
        <p className="license-notice">Apple refunded or withdrew the purchase of permanent access.</p>
      )}
      {finishing && (
        <p className="license-notice">
          You can finish what you are working on. After that, {config.appName} needs a one-time
          purchase.
        </p>
      )}
      <p className="license-text">
        When the trial ends, {config.whenItEnds} until you buy permanent access. It is a one-time
        purchase. There is no subscription and no automatic charge.
      </p>
      <Notices license={license} />
      <PurchaseButton license={license} primary />
      <RestoreButton license={license} />
      {state === "trial-active" && notification !== "too-late" && (
        <div>
          <button
            type="button"
            role="switch"
            aria-checked={notification === "on"}
            className="license-switch"
            onClick={() =>
              void (notification === "on"
                ? manager.turnOffNotification()
                : manager.turnOnNotification())
            }
          >
            <span>Notify me {daysText(config.reminderDays)} before the trial ends</span>
            <span className="license-toggle" aria-hidden="true" />
          </button>
          {notification === "denied" && (
            <p className="license-text">
              Notifications are off for {config.appName}. You can allow them in the Settings app.
            </p>
          )}
        </div>
      )}
      <Links config={config} />
    </div>
  )
}

/**
 * The reminder near the end of the trial. Put it only where the user is between
 * two pieces of work, never next to something being entered or calculated.
 */
export function TrialReminder() {
  const license = useLicense()
  if (!license?.reminderDue || !license.license.trial) return null
  const { manager } = license
  return (
    <aside className="license-reminder" aria-label="Trial reminder">
      <p>
        <strong>{daysText(license.license.trial.daysRemaining)} left in your free trial.</strong>{" "}
        Keep {manager.config.appName} with a one-time purchase.
      </p>
      <Notices license={license} />
      <div className="license-reminder-buttons">
        <PurchaseButton license={license} primary />
        <button
          type="button"
          className="license-button"
          onClick={() => void manager.dismissReminder()}
        >
          Not now
        </button>
      </div>
    </aside>
  )
}
