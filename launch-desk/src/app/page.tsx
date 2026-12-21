import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { SignInRequired } from "@/components/sign-in-required";
import { getChecklist, getWork } from "@/lib/queries";
import { currentViewer } from "@/lib/viewer";

const areas = [
  {
    href: "/launch",
    label: "Launch",
    detail: "Product status, checklist, and open pull requests.",
  },
  {
    href: "/partners",
    label: "Partners",
    detail: "Site links, renewals, and whether each site answers.",
  },
  {
    href: "/money",
    label: "Money",
    detail: "Income, expenses, receipts, and monthly totals.",
  },
  {
    href: "/requests",
    label: "Requests",
    detail: "Feature requests, with product, source, and status.",
  },
  {
    href: "/reminders",
    label: "Reminders",
    detail: "Filing dates you can add to iPhone Calendar.",
  },
];

export default function HomePage() {
  return (
    <Suspense fallback={<p className="text-[var(--muted)]">Loading home…</p>}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  await connection();
  if (!(await currentViewer())) return <SignInRequired />;
  const [checklist, work] = await Promise.all([getChecklist(), getWork()]);
  const openCount = checklist.filter((item) => !item.done).length;

  return (
    <div className="grid gap-5">
      <section className="rounded-[1.75rem] border border-[var(--line)] bg-[var(--card)] px-5 py-6 sm:px-7">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Baran Dashboard</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl leading-tight text-[var(--navy)] sm:text-4xl">
          The business, in one place.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          On iPhone, open this page in Safari, tap Share, then Add to Home Screen.
        </p>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          {openCount} launch items are still open. {work.length} pull requests are waiting. Partner logins will stay in 1Password.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        {areas.map((area) => (
          <Link
            key={area.href}
            href={area.href}
            className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-5 no-underline"
          >
            <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">{area.label}</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{area.detail}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
