import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ChecklistList } from "@/components/checklist-list";
import { StatusPill } from "@/components/status-pill";
import { formatDay, percent } from "@/lib/format";
import { SignInRequired } from "@/components/sign-in-required";
import { getChecklist, getProduct, getWork } from "@/lib/queries";
import { currentViewer } from "@/lib/viewer";

export default function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<p className="text-[var(--muted)]">Loading product…</p>}>
      <ProductContent params={params} />
    </Suspense>
  );
}

async function ProductContent({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  if (!(await currentViewer())) return <SignInRequired />;
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const [items, work] = await Promise.all([getChecklist(product.id), getWork(product.id)]);
  const doneCount = items.filter((item) => item.done).length;

  return (
    <div className="grid gap-5">
      <Link href="/launch" className="text-sm font-semibold text-[var(--teal)] no-underline">
        Back to launch
      </Link>
      <header className="rounded-[1.6rem] bg-white p-5 ring-1 ring-[var(--line)]">
        <div className="flex items-start gap-4">
          {product.icon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/${product.icon}`} alt="" className="h-16 w-16 rounded-2xl" />
          ) : null}
          <div>
            <StatusPill status={product.status} label={product.status_label} />
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">{product.name}</h1>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{product.summary}</p>
            {product.href ? (
              <a href={product.href} className="mt-3 inline-block text-sm font-semibold text-[var(--teal)]" rel="noreferrer" target="_blank">
                Open public page
              </a>
            ) : null}
          </div>
        </div>
        <p className="mt-4 text-sm font-semibold text-[var(--muted)]">
          {doneCount} of {items.length} checklist items done · {percent(doneCount, items.length)}%
        </p>
      </header>

      {work.length > 0 ? (
        <section className="grid gap-3">
          <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Open work</h2>
          {work.map((item) => (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-[1.4rem] bg-white p-4 no-underline ring-1 ring-[var(--line)]"
            >
              <p className="font-semibold text-[var(--navy)]">{item.title}</p>
              <p className="mt-1 text-sm text-[var(--muted)]">Opened {formatDay(item.opened_on)}</p>
            </a>
          ))}
        </section>
      ) : null}

      <section className="grid gap-3">
        <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Checklist</h2>
        <ChecklistList items={items} />
      </section>
    </div>
  );
}
