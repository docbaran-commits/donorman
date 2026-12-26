"use client"

import type { ReactNode } from "react"

import { LICENSE } from "@/lib/license-config"
import type { LicenseConfig } from "@/licensing/policy"
import { LicenseProvider } from "@/licensing/react"

/** ?license=welcome and so on, in `npm run dev` only. Left out of every real build. */
const preview =
  process.env.NODE_ENV === "development"
    ? (config: LicenseConfig) =>
        import("@/licensing/testing/preview").then(({ previewStore }) => previewStore(config))
    : undefined

export function Licensed({ children }: { children: ReactNode }) {
  return (
    <LicenseProvider config={LICENSE} preview={preview}>
      {children}
    </LicenseProvider>
  )
}
