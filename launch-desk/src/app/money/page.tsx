export default function MoneyPage() {
  return (
    <div className="grid gap-5">
      <header className="rounded-[1.75rem] border border-[var(--line)] bg-[var(--card)] px-5 py-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Money</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">Income and expenses</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          Receipt capture, income entry, and the monthly income-versus-expense total come in the money phases. Nothing is recorded here yet.
        </p>
      </header>
    </div>
  );
}
