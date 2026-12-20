import { Suspense } from "react";
import { connection } from "next/server";
import { RequestBoard } from "@/components/request-board";
import { SignInRequired } from "@/components/sign-in-required";
import { getFeatureRequests, getProducts } from "@/lib/queries";
import { currentViewer } from "@/lib/viewer";

export default function RequestsPage() {
  return (
    <Suspense fallback={<p className="text-[var(--muted)]">Loading requests…</p>}>
      <RequestsContent />
    </Suspense>
  );
}

async function RequestsContent() {
  await connection();
  if (!(await currentViewer())) return <SignInRequired />;
  const [products, requests] = await Promise.all([getProducts(), getFeatureRequests()]);

  return (
    <div className="grid gap-5">
      <header className="rounded-[1.75rem] border border-[var(--line)] bg-[var(--card)] px-5 py-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Requests</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">Feature requests</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          Log each request when it arrives, with the product, where it came from, and its status. A saved request can be corrected or removed.
        </p>
      </header>
      <RequestBoard
        products={products}
        requests={requests}
        today={new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })}
      />
    </div>
  );
}
