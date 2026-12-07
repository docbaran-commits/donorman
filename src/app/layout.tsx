import type { Metadata, Viewport } from "next"
import { Fraunces, IBM_Plex_Sans } from "next/font/google"
import Script from "next/script"

import { PwaInstallPrompt } from "@/components/pwa-install-prompt"
import { PwaRegister } from "@/components/pwa-register"
import { ViewportHeight } from "@/components/viewport-height"

import "./globals.css"

const plexSans = IBM_Plex_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
})

const fraunces = Fraunces({
  variable: "--font-heading",
  subsets: ["latin"],
  // Fixed weight (not the variable Soft/opsz axes) — variable Fraunces softens
  // the top half of “DonorMan” on iOS WKWebView / retina.
  weight: "700",
})

const themeBoot = `
try {
  document.documentElement.classList.remove("dark");
} catch (e) {}
`

const viewportBoot = `
try {
  var baselineH = 0;
  var baselineO = window.innerWidth > window.innerHeight ? "l" : "p";
  var sync = function () {
    var vv = window.visualViewport;
    var h = Math.round((vv && vv.height) || window.innerHeight || 0);
    if (h <= 0) return;
    var o = window.innerWidth > window.innerHeight ? "l" : "p";
    if (o !== baselineO) {
      baselineO = o;
      baselineH = h;
    } else if (!document.querySelector(".phone-shell[data-editing]")) {
      // Full layout baseline; focus-mode sizing is handled by ViewportHeight.
      baselineH = h;
    }
    if (!document.querySelector(".phone-shell[data-editing]")) {
      // Whole CSS pixels — fractional height blurs the header on iOS.
      document.documentElement.style.setProperty("--app-height", Math.round(baselineH) + "px");
      // Keep top at 0 — offsetTop makes the header text blurry on iOS.
      document.documentElement.style.setProperty("--app-top", "0px");
    }
  };
  sync();
  window.addEventListener("resize", sync);
  window.addEventListener("orientationchange", sync);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", sync);
    window.visualViewport.addEventListener("scroll", sync);
  }
} catch (e) {}
`

export const metadata: Metadata = {
  title: "DonorMan",
  description:
    "Predicted heart mass matching for donor and recipient sizing in heart transplantation.",
  applicationName: "DonorMan",
  appleWebApp: {
    capable: true,
    title: "DonorMan",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light",
  // Overlay the keyboard instead of resizing the layout — paired with
  // ViewportHeight freezing --app-height while an input is focused.
  interactiveWidget: "overlays-content",
  themeColor: "#f3efe6",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plexSans.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-dvh text-[16px] leading-snug tracking-[0.01em]">
        <Script id="theme-boot" strategy="beforeInteractive">
          {themeBoot}
        </Script>
        <Script id="viewport-boot" strategy="beforeInteractive">
          {viewportBoot}
        </Script>
        <ViewportHeight />
        {children}
        <PwaInstallPrompt />
        <PwaRegister />
      </body>
    </html>
  )
}
