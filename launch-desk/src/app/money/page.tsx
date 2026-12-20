import { Suspense } from "react";
import { connection } from "next/server";
import { MoneyForms } from "@/components/money-forms";
import { formatDay, formatUsd } from "@/lib/format";
import { SignInRequired } from "@/components/sign-in-required";
import { getBooks, getExpenses, getIncome, parseBooksPeriod } from "@/lib/queries";
import { currentViewer } from "@/lib/viewer";

const categoryLabels: Record<string, string> = {
  hosting: "Hosting",
  domains: "Domains",
  email: "Email",
  apple: "Apple fees",
  software: "Software",
  equipment: "Equipment",
  other: "Other",
};

export default function MoneyPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  return (
    <Suspense fallback={<p className="text-[var(--muted)]">Loading money…</p>}>
      <MoneyContent searchParams={searchParams} />
    </Suspense>
  );
}

async function MoneyContent({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  await connection();
  if (!(await currentViewer())) return <SignInRequired />;
  const params = await searchParams;
  const requested = params.period?.trim() ?? "";
  const periodValid = requested === "" || /^\d{4}$/.test(requested) || /^\d{4}-\d{2}$/.test(requested);
  const period = parseBooksPeriod(periodValid ? requested : undefined, "2026-12");
  const [expenses, income, books] = await Promise.all([getExpenses(), getIncome(), getBooks(period)]);

  return (
    <div className="grid gap-5">
      <header className="rounded-[1.75rem] border border-[var(--line)] bg-[var(--card)] px-5 py-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Money</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">Income and expenses</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          Record money in and money out. An expense can include a receipt photo or PDF. The books below are cash basis, in dollars.
        </p>
      </header>

      <section className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Books</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">{periodLabel(period.value, period.kind)}</p>
            {periodValid ? null : (
              <p className="mt-1 text-sm text-[var(--navy)]">Use a month like 2026-12 or a year like 2026.</p>
            )}
          </div>
          <form className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
              Month or year
              <input
                name="period"
                defaultValue={period.value}
                placeholder="2026-12 or 2026"
                className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal"
              />
            </label>
            <button type="submit" className="rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">
              Show
            </button>
          </form>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Total label="Income" value={formatUsd(books.incomeCents)} />
          <Total label="Expenses" value={formatUsd(books.expenseCents)} />
          <Total label="Net" value={formatUsd(books.incomeCents - books.expenseCents)} />
        </div>
        {books.categories.length > 0 ? (
          <ul className="mt-4 grid gap-2">
            {books.categories.map((row) => (
              <li key={row.category} className="flex justify-between text-sm text-[var(--muted)]">
                <span>{categoryLabels[row.category] ?? row.category}</span>
                <span>{formatUsd(row.amount_cents)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <a
          href={`/money/export?period=${encodeURIComponent(period.value)}`}
          className="mt-4 inline-flex rounded-full border border-[var(--line)] px-4 py-2 text-sm font-semibold text-[var(--navy)] no-underline"
        >
          Download CSV
        </a>
        <ul className="mt-4 grid gap-2">
          {books.ledger.length === 0 ? (
            <li className="text-sm text-[var(--muted)]">No entries in this period.</li>
          ) : (
            books.ledger.map((row) => (
              <li key={`${row.kind}-${row.id}`} className="flex justify-between gap-3 text-sm">
                <span className="text-[var(--muted)]">
                  {formatDay(row.occurred_on)} · {row.kind === "income" ? "Income" : "Expense"} · {row.label}
                </span>
                <span className="font-semibold text-[var(--navy)]">
                  {row.kind === "expense" ? "−" : ""}
                  {formatUsd(row.amount_cents)}
                </span>
              </li>
            ))
          )}
        </ul>
      </section>

      <MoneyForms />

      <section className="grid gap-3">
        <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Recent expenses</h2>
        {expenses.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No expenses recorded yet.</p>
        ) : (
          <ul className="grid gap-3">
            {expenses.map((expense) => (
              <li key={expense.id} className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[var(--navy)]">{expense.vendor}</p>
                    <p className="text-sm text-[var(--muted)]">
                      {formatDay(expense.spent_on)} · {categoryLabels[expense.category] ?? expense.category}
                      {expense.payment_method ? ` · ${expense.payment_method}` : ""}
                    </p>
                  </div>
                  <p className="font-semibold text-[var(--navy)]">{formatUsd(expense.amount_cents)}</p>
                </div>
                {expense.notes ? <p className="mt-2 text-sm text-[var(--muted)]">{expense.notes}</p> : null}
                {expense.has_receipt ? (
                  <a href={`/money/receipts/${expense.id}`} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-[var(--teal)]">
                    View receipt
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-3">
        <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Recent income</h2>
        {income.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No income recorded yet.</p>
        ) : (
          <ul className="grid gap-3">
            {income.map((entry) => (
              <li key={entry.id} className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[var(--navy)]">{entry.source === "app-store" ? "App Store" : "Other"}</p>
                    <p className="text-sm text-[var(--muted)]">
                      {formatDay(entry.received_on)}
                      {entry.product ? ` · ${entry.product}` : ""}
                    </p>
                  </div>
                  <p className="font-semibold text-[var(--navy)]">{formatUsd(entry.amount_cents)}</p>
                </div>
                {entry.notes ? <p className="mt-2 text-sm text-[var(--muted)]">{entry.notes}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function periodLabel(value: string, kind: "month" | "year") {
  if (kind === "year") return `Year ${value}`;
  const [year, month] = value.split("-");
  const name = new Date(Number(year), Number(month) - 1, 1).toLocaleString("en-US", { month: "long" });
  return `${name} ${year}`;
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-[var(--paper)] px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--teal)]">{label}</p>
      <p className="mt-1 text-xl font-semibold text-[var(--navy)]">{value}</p>
    </div>
  );
}
