import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { LaunchNav } from "@/components/launch-nav";
import { StatusPill } from "@/components/status-pill";
import { percent } from "@/lib/format";
import { SignInRequired } from "@/components/sign-in-required";
import { getChecklist, getProgress, getWork } from "@/lib/queries";
import { currentViewer } from "@/lib/viewer";

export default function LaunchPage() {
  return (
    <Suspense fallback={<p className="text-[var(--muted)]">Loading launch board…</p>}>
      <LaunchContent />
    </Suspense>
  );
}

async function LaunchContent() {
  await connection();
  if (!(await currentViewer())) return <SignInRequired />;
  const [products, checklist, work] = await Promise.all([getProgress(), getChecklist(), getWork()]);
  const openItems = checklist
    .filter((item) => !item.done)
    .sort((a, b) => Number(a.title.startsWith("Optional")) - Number(b.title.startsWith("Optional")) || a.sort_order - b.sort_order);
  const doneCount = checklist.length - openItems.length;

  return (
    <div className="grid gap-5">
      <LaunchNav />
      <section className="rounded-[1.75rem] border border-[var(--line)] bg-[var(--card)] px-5 py-6 sm:px-7">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Launch</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl leading-tight text-[var(--navy)] sm:text-4xl">
          What still stands between the catalog and release.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          {doneCount} of {checklist.length} checklist items are done. {work.length} pull requests are open.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        {products.map((product) => (
          <Link
            key={product.id}
            href={`/products/${product.id}`}
            className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-4 no-underline"
          >
            <div className="flex items-start gap-3">
              {product.icon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/${product.icon}`} alt="" className="h-14 w-14 rounded-2xl" />
              ) : (
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[var(--paper)] text-lg font-bold text-[var(--navy)]">
                  {product.name.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0">
                <StatusPill status={product.status} label={product.status_label} />
                <h2 className="mt-2 text-lg font-semibold text-[var(--navy)]">{product.name}</h2>
                <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{product.summary}</p>
              </div>
            </div>
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-xs font-semibold text-[var(--muted)]">
                <span>
                  {product.done_count} of {product.total_count} done
                </span>
                <span>{percent(product.done_count, product.total_count)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--paper)]">
                <div
                  className="h-full rounded-full bg-[var(--teal)]"
                  style={{ width: `${percent(product.done_count, product.total_count)}%` }}
                />
              </div>
            </div>
          </Link>
        ))}
      </section>

      <section className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Next up</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">Open items, in launch order.</p>
          </div>
          <Link href="/checklist" className="text-sm font-semibold text-[var(--teal)]">
            Full checklist
          </Link>
        </div>
        <ul className="mt-4 grid gap-3">
          {openItems.slice(0, 5).map((item) => (
            <li key={item.id} className="border-t border-[var(--line)] pt-3 first:border-t-0 first:pt-0">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--teal)]">{item.area}</p>
              <p className="mt-1 font-semibold text-[var(--navy)]">{item.title}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
