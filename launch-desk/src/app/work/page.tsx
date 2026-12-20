import { Suspense } from "react";
import { connection } from "next/server";
import { LaunchNav } from "@/components/launch-nav";
import { StatusPill } from "@/components/status-pill";
import { formatDay } from "@/lib/format";
import { SignInRequired } from "@/components/sign-in-required";
import { getProducts, getWork } from "@/lib/queries";
import { currentViewer } from "@/lib/viewer";

export default function WorkPage() {
  return (
    <Suspense fallback={<p className="text-[var(--muted)]">Loading open work…</p>}>
      <WorkContent />
    </Suspense>
  );
}

async function WorkContent() {
  await connection();
  if (!(await currentViewer())) return <SignInRequired />;
  const [items, products] = await Promise.all([getWork(), getProducts()]);
  const names = new Map(products.map((product) => [product.id, product.name]));

  return (
    <div className="grid gap-5">
      <LaunchNav />
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Open work</p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">Pull requests</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          Snapshot from GitHub on Dec 20, 2026. This desk lists the work and does not change those repositories.
        </p>
      </header>
      <ul className="grid gap-3">
        {items.map((item) => (
          <li key={item.id} className="rounded-[1.6rem] bg-white p-5 ring-1 ring-[var(--line)]">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status="open" label={item.draft ? "Draft" : "Open"} />
              <span className="text-sm font-semibold text-[var(--muted)]">{names.get(item.product_id)}</span>
            </div>
            <h2 className="mt-3 text-lg font-semibold text-[var(--navy)]">{item.title}</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{item.summary}</p>
            <p className="mt-3 text-sm text-[var(--muted)]">
              {item.repo} · opened {formatDay(item.opened_on)}
            </p>
            <a
              href={item.url}
              className="mt-4 inline-flex rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white no-underline"
              style={{ color: "#ffffff" }}
              rel="noreferrer"
              target="_blank"
            >
              Open on GitHub
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
