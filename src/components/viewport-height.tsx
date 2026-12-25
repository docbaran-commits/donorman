"use client"

import { useEffect } from "react"

/**
 * Drive --app-height from visualViewport for a correct first portrait paint.
 *
 * Numbers are entered on the app's own pad, so the phone keyboard only opens
 * for the optional label. The layout keeps its full height while it is open.
 */
export function ViewportHeight() {
  useEffect(() => {
    const root = document.documentElement
    let settleTimer = 0

    const shell = () => document.querySelector<HTMLElement>(".phone-shell")
    const typing = () => document.activeElement instanceof HTMLInputElement

    const sync = () => {
      if (typing()) return
      // Whole CSS pixels only. Fractional heights blur the header on iOS, and so
      // does following visualViewport.offsetTop, so --app-top stays at 0.
      const height = Math.round(window.visualViewport?.height ?? window.innerHeight)
      if (height > 0) root.style.setProperty("--app-height", `${height}px`)
      root.style.setProperty("--app-top", "0px")
    }

    // viewport-boot in layout.tsx also holds still while this is set.
    const onFocusIn = () => {
      window.clearTimeout(settleTimer)
      if (typing()) shell()?.setAttribute("data-editing", "label")
    }
    const onFocusOut = () => {
      settleTimer = window.setTimeout(() => {
        if (typing()) return
        shell()?.removeAttribute("data-editing")
        sync()
      }, 80)
    }

    sync()
    // iOS reports the final height only after the first few frames.
    const timers = [0, 50, 250, 1000].map((ms) => window.setTimeout(sync, ms))

    window.addEventListener("resize", sync)
    window.addEventListener("orientationchange", sync)
    window.visualViewport?.addEventListener("resize", sync)
    document.addEventListener("focusin", onFocusIn)
    document.addEventListener("focusout", onFocusOut)
    return () => {
      timers.forEach((id) => window.clearTimeout(id))
      window.clearTimeout(settleTimer)
      window.removeEventListener("resize", sync)
      window.removeEventListener("orientationchange", sync)
      window.visualViewport?.removeEventListener("resize", sync)
      document.removeEventListener("focusin", onFocusIn)
      document.removeEventListener("focusout", onFocusOut)
    }
  }, [])

  return null
}
