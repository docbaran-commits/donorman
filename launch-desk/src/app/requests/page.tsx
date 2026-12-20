export default function RequestsPage() {
  return (
    <div className="grid gap-5">
      <header className="rounded-[1.75rem] border border-[var(--line)] bg-[var(--card)] px-5 py-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Requests</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">Feature requests</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          New requests will be logged here with the product, source, and status. Capture starts in the requests phase.
        </p>
      </header>
    </div>
  );
}
