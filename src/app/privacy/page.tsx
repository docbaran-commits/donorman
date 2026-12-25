import type { Metadata } from "next"
import Link from "next/link"

import { PrivacyPolicy } from "@/components/privacy-policy"

export const metadata: Metadata = {
  title: "Privacy Policy — DonorMan",
  description:
    "DonorMan privacy policy: on-device clinical calculator with no accounts, analytics, or data collection.",
}

export default function PrivacyPage() {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overscroll-y-contain bg-paper text-ink">
      <main className="mx-auto max-w-2xl px-5 py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-[max(2.5rem,env(safe-area-inset-top))]">
        <p className="font-heading text-3xl">DonorMan</p>
        <h1 className="mt-2 mb-2 text-2xl font-bold tracking-tight">Privacy Policy</h1>
        <PrivacyPolicy />
        <p className="mt-6">
          <Link
            className="font-semibold text-recipient underline underline-offset-2"
            href="/"
          >
            DonorMan home
          </Link>
        </p>
        <p className="mt-10 text-sm text-muted">© 2026 David Baran · DonorMan</p>
      </main>
    </div>
  )
}
