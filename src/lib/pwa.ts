/** Public GitHub Pages URL for share / QR (canonical install target). */
export const DONORMAN_PUBLIC_URL = "https://docbaran-commits.github.io/donorman/"

export type PwaPlatform = "ios" | "android" | "desktop"

const DISMISS_KEY = "donorman-install-dismissed"

export function getAppIconSrc() {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? ""
  return `${base}/icon-192.png`
}

export function detectPlatform(ua = typeof navigator !== "undefined" ? navigator.userAgent : ""): PwaPlatform {
  // iPadOS 13+ may report as MacIntel with touch points.
  const iPadOsDesktopUa =
    typeof navigator !== "undefined" &&
    navigator.platform === "MacIntel" &&
    navigator.maxTouchPoints > 1
  if (/iPad|iPhone|iPod/i.test(ua) || iPadOsDesktopUa) return "ios"
  if (/Android/i.test(ua)) return "android"
  return "desktop"
}

/** True when running as an installed home-screen / standalone app. */
export function isStandaloneDisplay(): boolean {
  if (typeof window === "undefined") return false
  const media = window.matchMedia("(display-mode: standalone)").matches
  const iosStandalone = "standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  const twa = document.referrer.startsWith("android-app://")
  const windowControls = window.matchMedia("(display-mode: window-controls-overlay)").matches
  return media || iosStandalone || twa || windowControls
}

export function isInstallDismissed(): boolean {
  if (typeof window === "undefined") return false
  try {
    return localStorage.getItem(DISMISS_KEY) === "1"
  } catch {
    return false
  }
}

export function setInstallDismissed(dismissed: boolean) {
  try {
    if (dismissed) localStorage.setItem(DISMISS_KEY, "1")
    else localStorage.removeItem(DISMISS_KEY)
  } catch {
    // private mode — banner may reappear next session
  }
}

export function shareAppText() {
  return {
    title: "DonorMan",
    text: "Predicted heart mass matching for donor and recipient sizing in heart transplantation.",
    url: DONORMAN_PUBLIC_URL,
  }
}
