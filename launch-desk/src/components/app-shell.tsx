import { Suspense } from "react";
import Link from "next/link";
import { PrimaryNav } from "@/components/primary-nav";
import { PwaRegister } from "@/components/pwa-register";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pb-24 pt-4 sm:px-6 lg:pb-10">
      <PwaRegister />
      <header className="mb-6 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3 no-underline">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[var(--navy)] text-sm font-bold text-white">
            B
          </span>
          <span>
            <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
              Baran Software
            </span>
            <span className="block font-[family-name:var(--font-display)] text-xl leading-none text-[var(--navy)]">
              Dashboard
            </span>
          </span>
        </Link>
        <Suspense fallback={<div className="hidden h-10 w-72 lg:block" />}>
          <PrimaryNav variant="header" />
        </Suspense>
      </header>

      <main className="flex-1">{children}</main>

      <Suspense fallback={null}>
        <PrimaryNav variant="bottom" />
      </Suspense>
    </div>
  );
}
