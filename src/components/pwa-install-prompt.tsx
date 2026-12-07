"use client"

import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import QRCode from "qrcode"

import { cn } from "@/lib/cn"
import {
  DONORMAN_PUBLIC_URL,
  detectPlatform,
  getAppIconSrc,
  isInstallDismissed,
  isStandaloneDisplay,
  setInstallDismissed,
  shareAppText,
  type PwaPlatform,
} from "@/lib/pwa"

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>
}

type SheetView = "install" | "qr"

function ShareSquareIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden>
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="16 6 12 2 8 6" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="12" y1="2" x2="12" y2="15" strokeLinecap="round" />
    </svg>
  )
}

function HomeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden>
      <path d="M3 10.5 12 3l9 7.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 10v10h14V10" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 20v-6h4v6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function PlusSquareIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M12 8v8M8 12h8" strokeLinecap="round" />
    </svg>
  )
}

function QrIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M3 3h8v8H3V3zm2 2v4h4V5H5zm8-2h8v8h-8V3zm2 2v4h4V5h-4zM3 13h8v8H3v-8zm2 2v4h4v-4H5zm10 0h2v2h-2v-2zm4 0h2v2h-2v-2zm-4 4h2v2h-2v-2zm2 2h2v2h-2v-2zm2-2h2v2h-2v-2z" />
    </svg>
  )
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} className={className} aria-hidden>
      <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
    </svg>
  )
}

function Step({
  n,
  icon,
  title,
  children,
}: {
  n: number
  icon: ReactNode
  title: string
  children: ReactNode
}) {
  return (
    <li className="flex gap-3">
      <div className="flex shrink-0 flex-col items-center gap-1">
        <span className="flex size-8 items-center justify-center rounded-full bg-[#011752] text-[0.8rem] font-bold text-white">
          {n}
        </span>
        <span className="mt-1 text-[#011752]">{icon}</span>
      </div>
      <div className="min-w-0 flex-1 pb-3">
        <p className="text-[0.95rem] font-bold text-stone-900">{title}</p>
        <p className="mt-0.5 text-[0.85rem] leading-relaxed text-stone-600">{children}</p>
      </div>
    </li>
  )
}

export function PwaInstallPrompt() {
  const titleId = useId()
  const [ready, setReady] = useState(false)
  const [standalone, setStandalone] = useState(false)
  const [platform, setPlatform] = useState<PwaPlatform>("desktop")
  const [dismissed, setDismissed] = useState(true)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetView, setSheetView] = useState<SheetView>("install")
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [installBusy, setInstallBusy] = useState(false)
  const [copyFlash, setCopyFlash] = useState<string | null>(null)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const deferredRef = useRef<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    const sync = () => {
      setStandalone(isStandaloneDisplay())
      setPlatform(detectPlatform())
      setDismissed(isInstallDismissed())
      setReady(true)
    }
    sync()

    const onBip = (event: Event) => {
      event.preventDefault()
      const bip = event as BeforeInstallPromptEvent
      deferredRef.current = bip
      setDeferred(bip)
    }
    window.addEventListener("beforeinstallprompt", onBip)

    const onInstalled = () => {
      deferredRef.current = null
      setDeferred(null)
      setStandalone(true)
      setSheetOpen(false)
    }
    window.addEventListener("appinstalled", onInstalled)

    const mq = window.matchMedia("(display-mode: standalone)")
    const onMq = () => setStandalone(isStandaloneDisplay())
    mq.addEventListener?.("change", onMq)

    return () => {
      window.removeEventListener("beforeinstallprompt", onBip)
      window.removeEventListener("appinstalled", onInstalled)
      mq.removeEventListener?.("change", onMq)
    }
  }, [])

  useEffect(() => {
    if (sheetView !== "qr" || !sheetOpen) return
    let cancelled = false
    QRCode.toDataURL(DONORMAN_PUBLIC_URL, {
      width: 280,
      margin: 2,
      color: { dark: "#011752", light: "#ffffff" },
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [sheetView, sheetOpen])

  const showBanner = ready && !standalone && !dismissed
  const showFab = ready && !sheetOpen && (standalone || dismissed)

  useEffect(() => {
    if (!ready) return
    // Keep calculator/footer clear of the fixed install chrome.
    const inset = sheetOpen ? "0px" : showBanner ? "6.25rem" : showFab ? "4.5rem" : "0px"
    document.documentElement.style.setProperty("--pwa-chrome-inset", inset)
    return () => {
      document.documentElement.style.removeProperty("--pwa-chrome-inset")
    }
  }, [ready, sheetOpen, showBanner, showFab])

  if (!ready) return null

  const iconSrc = getAppIconSrc()

  async function handleNativeInstall() {
    const promptEvent = deferredRef.current ?? deferred
    if (!promptEvent) {
      setSheetOpen(true)
      setSheetView("install")
      return
    }
    setInstallBusy(true)
    try {
      await promptEvent.prompt()
      await promptEvent.userChoice
      deferredRef.current = null
      setDeferred(null)
    } catch {
      setSheetOpen(true)
      setSheetView("install")
    } finally {
      setInstallBusy(false)
    }
  }

  async function handleShareApp() {
    const payload = shareAppText()
    try {
      if (navigator.share) {
        await navigator.share(payload)
        return
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return
    }
    try {
      await navigator.clipboard.writeText(DONORMAN_PUBLIC_URL)
      setCopyFlash("Link copied")
      window.setTimeout(() => setCopyFlash(null), 2000)
    } catch {
      setCopyFlash("Copy this link: " + DONORMAN_PUBLIC_URL)
      window.setTimeout(() => setCopyFlash(null), 4000)
    }
  }

  function dismissBanner() {
    setInstallDismissed(true)
    setDismissed(true)
  }

  function openSheet(view: SheetView = standalone ? "qr" : "install") {
    setSheetView(view)
    setSheetOpen(true)
  }

  const sheetTitle =
    sheetView === "qr" ? "Share via QR" : standalone ? "Share DonorMan" : "Install DonorMan"

  return (
    <>
      {showBanner && (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          role="region"
          aria-label="Install DonorMan"
        >
          <div className="pointer-events-auto relative flex w-full max-w-md items-center gap-3 rounded-2xl border border-stone-200/90 bg-[#efe8dc] p-3 shadow-[0_-8px_32px_rgba(28,25,23,0.12)] ring-1 ring-[#011752]/8">
            <img
              src={iconSrc}
              alt=""
              width={48}
              height={48}
              className="size-12 shrink-0 rounded-xl shadow-sm"
            />
            <div className="min-w-0 flex-1">
              <p className="font-heading text-[1.05rem] leading-tight text-stone-900">Install DonorMan</p>
              <p className="mt-0.5 text-[0.78rem] leading-snug text-stone-600">
                Keep the calculator on your home screen — works offline.
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-stretch gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (platform === "ios") {
                    openSheet("install")
                    return
                  }
                  void handleNativeInstall()
                }}
                disabled={installBusy}
                className="rounded-lg bg-[#011752] px-3 py-1.5 text-[0.8rem] font-bold text-white hover:bg-[#011752]/90 disabled:opacity-60"
              >
                {installBusy ? "…" : "Install"}
              </button>
              <button
                type="button"
                onClick={dismissBanner}
                className="rounded-lg px-2 py-1 text-[0.72rem] font-semibold text-stone-500 hover:bg-stone-900/5 hover:text-stone-800"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      )}

      {sheetOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-stone-900/40 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSheetOpen(false)
          }}
        >
          <div className="max-h-[min(92dvh,40rem)] w-full max-w-lg overflow-y-auto overscroll-y-contain rounded-t-3xl bg-[#f3efe6] shadow-2xl sm:rounded-3xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-stone-200/80 bg-[#efe8dc] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <img src={iconSrc} alt="" width={36} height={36} className="size-9 rounded-lg" />
                <div>
                  <h2 id={titleId} className="font-heading text-[1.15rem] text-stone-900">
                    {sheetTitle}
                  </h2>
                  <p className="text-[0.72rem] font-medium text-stone-500">
                    {platform === "ios" ? "iPhone / iPad" : platform === "android" ? "Android" : "Desktop"}
                    {standalone ? " · Installed" : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSheetOpen(false)}
                className="flex size-9 items-center justify-center rounded-full text-stone-600 hover:bg-stone-900/8"
              >
                <CloseIcon className="size-5" />
              </button>
            </div>

            <div className="space-y-4 px-4 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {sheetView === "install" && (
                <>
                  {!standalone && (platform === "android" || platform === "desktop") && deferred && (
                    <button
                      type="button"
                      onClick={() => void handleNativeInstall()}
                      disabled={installBusy}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#011752] px-4 py-3 text-[0.95rem] font-bold text-white hover:bg-[#011752]/90 disabled:opacity-60"
                    >
                      {installBusy ? "Opening…" : "Install DonorMan"}
                    </button>
                  )}

                  {!standalone && platform === "ios" && (
                    <ol className="space-y-1 rounded-2xl bg-white/80 p-3 ring-1 ring-stone-200/90">
                      <Step n={1} icon={<ShareSquareIcon className="size-5" />} title="Tap Share">
                        In Safari, tap the <strong>Share</strong> button (square with an upward arrow) at the bottom
                        of the screen — or at the top on iPad.
                      </Step>
                      <Step n={2} icon={<PlusSquareIcon className="size-5" />} title="Add to Home Screen">
                        Scroll the share sheet and choose <strong>Add to Home Screen</strong>.
                      </Step>
                      <Step n={3} icon={<HomeIcon className="size-5" />} title="Open as Web App">
                        If you see <strong>Open as Web App</strong>, leave it on. Then tap <strong>Add</strong> in
                        the top-right corner.
                      </Step>
                    </ol>
                  )}

                  {!standalone && platform === "android" && !deferred && (
                    <ol className="space-y-1 rounded-2xl bg-white/80 p-3 ring-1 ring-stone-200/90">
                      <Step n={1} icon={<ShareSquareIcon className="size-5" />} title="Open the browser menu">
                        Tap the <strong>⋮</strong> menu in Chrome (or your browser’s menu).
                      </Step>
                      <Step n={2} icon={<PlusSquareIcon className="size-5" />} title="Install app / Add to Home screen">
                        Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>, then confirm.
                      </Step>
                      <Step n={3} icon={<HomeIcon className="size-5" />} title="Open from your home screen">
                        Launch <strong>DonorMan</strong> from the new icon — it opens full-screen without the browser
                        chrome.
                      </Step>
                    </ol>
                  )}

                  {!standalone && platform === "desktop" && !deferred && (
                    <ol className="space-y-1 rounded-2xl bg-white/80 p-3 ring-1 ring-stone-200/90">
                      <Step n={1} icon={<ShareSquareIcon className="size-5" />} title="Look for Install in the address bar">
                        In Chrome or Edge, click the <strong>Install</strong> icon near the right side of the address
                        bar (a screen with a download arrow).
                      </Step>
                      <Step n={2} icon={<PlusSquareIcon className="size-5" />} title="Confirm install">
                        Click <strong>Install</strong> in the dialog. DonorMan opens in its own window.
                      </Step>
                      <Step n={3} icon={<HomeIcon className="size-5" />} title="Or bookmark this page">
                        If Install isn’t offered, bookmark{" "}
                        <span className="break-all font-semibold text-stone-800 [hyphens:none] [overflow-wrap:anywhere]">
                          {DONORMAN_PUBLIC_URL}
                        </span>{" "}
                        for quick access.
                      </Step>
                    </ol>
                  )}

                  {standalone && (
                    <p className="rounded-2xl bg-white/80 px-3 py-3 text-[0.9rem] leading-relaxed text-stone-600 ring-1 ring-stone-200/90">
                      You’re using the installed DonorMan app. Share the link or a QR code so colleagues can open it
                      in their browser and install it too.
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleShareApp()}
                      className="flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-[0.85rem] font-bold text-stone-800 hover:bg-stone-50"
                    >
                      <ShareSquareIcon className="size-4" />
                      Share App
                    </button>
                    <button
                      type="button"
                      onClick={() => setSheetView("qr")}
                      className="flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-[0.85rem] font-bold text-stone-800 hover:bg-stone-50"
                    >
                      <QrIcon className="size-4" />
                      Share via QR
                    </button>
                  </div>

                  {copyFlash && (
                    <p
                      className="rounded-lg bg-emerald-50 px-3 py-2 text-center text-[0.8rem] font-semibold text-emerald-800"
                      role="status"
                    >
                      {copyFlash}
                    </p>
                  )}

                  {!standalone && (
                    <p className="text-center text-[0.75rem] leading-relaxed text-stone-500">
                      Already installed? Open DonorMan from your home screen. This banner hides itself in the
                      installed app.
                    </p>
                  )}
                </>
              )}

              {sheetView === "qr" && (
                <div className="flex flex-col items-center gap-3">
                  <p className="text-center text-[0.9rem] text-stone-600">
                    Scan with another phone to open DonorMan.
                  </p>
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="QR code linking to DonorMan"
                      width={280}
                      height={280}
                      className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200"
                    />
                  ) : (
                    <div className="flex size-[280px] items-center justify-center rounded-2xl bg-white text-stone-500 ring-1 ring-stone-200">
                      Preparing QR…
                    </div>
                  )}
                  <p className="break-all text-center text-[0.75rem] font-medium text-stone-500">
                    {DONORMAN_PUBLIC_URL}
                  </p>
                  <div className="flex w-full gap-2">
                    <button
                      type="button"
                      onClick={() => setSheetView("install")}
                      className="flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-[0.85rem] font-bold text-stone-800 hover:bg-stone-50"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareApp()}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#011752] px-3 py-2.5 text-[0.85rem] font-bold text-white hover:bg-[#011752]/90"
                    >
                      <ShareSquareIcon className="size-4" />
                      Share link
                    </button>
                  </div>
                  {copyFlash && (
                    <p
                      className="w-full rounded-lg bg-emerald-50 px-3 py-2 text-center text-[0.8rem] font-semibold text-emerald-800"
                      role="status"
                    >
                      {copyFlash}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showFab && (
        <button
          type="button"
          onClick={() => openSheet("install")}
          className={cn(
            "fixed z-[55] flex items-center gap-1.5 rounded-full border border-stone-300/90 bg-[#efe8dc]/95 px-3 py-2 text-[0.75rem] font-bold text-stone-800 shadow-md backdrop-blur-sm hover:bg-[#efe8dc]",
            "bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-[max(0.75rem,env(safe-area-inset-right))]"
          )}
          aria-label={standalone ? "Share DonorMan" : "Install or share DonorMan"}
        >
          <img src={iconSrc} alt="" width={20} height={20} className="size-5 rounded" />
          {standalone ? "Share" : "Install"}
        </button>
      )}
    </>
  )
}
