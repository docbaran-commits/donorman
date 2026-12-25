"use client"

import { createContext, useEffect, useRef, useState, type ReactNode } from "react"

import { PURCHASE_CONFIG } from "@/lib/purchases/config"
import {
  isNativeIosPurchaseHost,
  loadEntitlement,
  loadProducts,
  onEntitlementChanged,
  purchaseUnlock,
  restorePurchases,
  startTrial,
} from "@/lib/purchases/bridge"
import { formatTrialCountdown } from "@/lib/purchases/entitlement"
import type { EntitlementSnapshot, StoreProduct } from "@/lib/purchases/types"

type GateMode = "loading" | "open" | "start-trial" | "locked"

/**
 * Days left in the trial, shown by the calculator under its title. It used to
 * float over the top of the screen, where it covered the PHM ratio.
 */
export const TrialCountdownContext = createContext<string | null>(null)

export function PurchaseGate({ children }: { children: ReactNode }) {
  const [native, setNative] = useState(false)
  const [entitlement, setEntitlement] = useState<EntitlementSnapshot | null>(null)
  const [products, setProducts] = useState<StoreProduct[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const sessionHold = useRef(false)
  const [holdActive, setHoldActive] = useState(false)

  useEffect(() => {
    setNative(isNativeIosPurchaseHost())
  }, [])

  useEffect(() => {
    if (!native) return
    let cancelled = false
    let remove: (() => Promise<void>) | undefined

    const apply = (next: EntitlementSnapshot) => {
      if (cancelled) return
      setEntitlement(next)
      if (next.hasAccess) {
        sessionHold.current = true
        setHoldActive(true)
      }
    }

    loadEntitlement()
      .then(apply)
      .catch(() => {
        if (!cancelled) {
          setEntitlement({
            status: "unknown",
            hasAccess: false,
            trialStartedAt: null,
            trialExpiresAt: null,
            daysRemaining: null,
            unlockOwned: false,
            trialOwned: false,
            source: "storekit",
            message: "Purchases are unavailable right now.",
          })
        }
      })

    loadProducts()
      .then((list) => {
        if (!cancelled) setProducts(list)
      })
      .catch(() => {})

    onEntitlementChanged(apply).then((handle) => {
      remove = handle.remove
    })

    const onVisibility = () => {
      if (document.visibilityState !== "hidden") return
      // A trial that ends mid-session must not interrupt the current calculation.
      // Recheck only after the app leaves the foreground.
      loadEntitlement()
        .then((next) => {
          if (!next.hasAccess) {
            sessionHold.current = false
            setHoldActive(false)
          }
          apply(next)
        })
        .catch(() => {})
    }
    document.addEventListener("visibilitychange", onVisibility)

    return () => {
      cancelled = true
      document.removeEventListener("visibilitychange", onVisibility)
      void remove?.()
    }
  }, [native])

  if (!native) return <>{children}</>

  const mode: GateMode = !entitlement
    ? "loading"
    : entitlement.hasAccess || (holdActive && sessionHold.current)
      ? "open"
      : entitlement.status === "expired" || entitlement.trialOwned
        ? "locked"
        : "start-trial"

  const unlock = products.find((p) => p.id === PURCHASE_CONFIG.unlockProductId)
  const trial = products.find((p) => p.id === PURCHASE_CONFIG.trialProductId)
  const countdown = entitlement ? formatTrialCountdown(entitlement) : null

  async function run(action: () => Promise<{ entitlement: EntitlementSnapshot; message: string | null; outcome: string }>) {
    setBusy(true)
    setNotice(null)
    try {
      const result = await action()
      setEntitlement(result.entitlement)
      if (result.entitlement.hasAccess) {
        sessionHold.current = true
        setHoldActive(true)
      }
      if (result.outcome === "cancelled") setNotice("Purchase cancelled.")
      else if (result.outcome === "pending") {
        setNotice("Purchase is pending approval. DonorMan will unlock when Apple completes it.")
      } else if (result.outcome === "failed") {
        setNotice(result.message || "Purchase could not be completed.")
      } else if (result.message) {
        setNotice(result.message)
      }
    } catch {
      setNotice("Purchase could not be completed.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {/* Keep the calculator mounted so entered values survive trial expiry. */}
      <div aria-hidden={mode === "start-trial" || mode === "locked" ? true : undefined}>
        <TrialCountdownContext.Provider value={mode === "open" ? countdown : null}>
          {children}
        </TrialCountdownContext.Provider>
      </div>

      {(mode === "loading" || mode === "start-trial" || mode === "locked") && (
        <div
          className="purchase-screen"
          data-mode={mode}
          role="dialog"
          aria-modal="true"
          aria-labelledby="purchase-title"
        >
          <div className="purchase-card">
            <div>
              <p className="font-heading text-[1.6rem] text-ink">DonorMan</p>
              <h1 id="purchase-title" className="mt-2 text-[1.25rem] font-bold text-ink">
                {mode === "loading"
                  ? "Checking purchase status…"
                  : mode === "locked"
                    ? "Trial ended"
                    : "Start your free trial"}
              </h1>
              {mode !== "loading" && (
                <>
                  <p className="purchase-text mt-3">
                    DonorMan is a free download with a {PURCHASE_CONFIG.trialDurationDays}-day free
                    trial. During the trial the calculator is fully functional. When the trial ends,
                    new calculations require a one-time purchase. There is no subscription and no
                    automatic charge.
                  </p>
                  <ul className="purchase-text mt-3 list-disc space-y-1 pl-5">
                    <li>
                      Trial: {trial?.displayName || PURCHASE_CONFIG.trialDisplayName}
                      {trial?.displayPrice ? ` — ${trial.displayPrice}` : " — free"}
                    </li>
                    <li>
                      Permanent access: {unlock?.displayPrice || "price loads from the App Store"}
                    </li>
                    <li>Values already entered stay on this device session and are not uploaded.</li>
                  </ul>
                </>
              )}
            </div>
            {mode !== "loading" && (
              <div>
                {/* Above the buttons, where it is in sight on every screen. */}
                {notice && (
                  <p className="mt-3 text-[0.9375rem] font-semibold text-ink" role="status">
                    {notice}
                  </p>
                )}
                {entitlement?.message && !notice && (
                  <p className="mt-3 text-[0.85rem] text-muted">{entitlement.message}</p>
                )}
                {mode === "start-trial" && (
                  <button
                    type="button"
                    className="purchase-primary"
                    disabled={busy}
                    onClick={() => void run(startTrial)}
                  >
                    {busy ? "Starting…" : `Start ${PURCHASE_CONFIG.trialDisplayName}`}
                  </button>
                )}
                <button
                  type="button"
                  className={mode === "locked" ? "purchase-primary" : "purchase-secondary"}
                  disabled={busy}
                  onClick={() => void run(purchaseUnlock)}
                >
                  {busy
                    ? "Please wait…"
                    : unlock?.displayPrice
                      ? `Unlock DonorMan — ${unlock.displayPrice}`
                      : "Unlock DonorMan"}
                </button>
                <button
                  type="button"
                  className="purchase-secondary"
                  disabled={busy}
                  onClick={() => void run(restorePurchases)}
                >
                  Restore Purchases
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
