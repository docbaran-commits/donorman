import { Suspense } from "react";
import { connection } from "next/server";
import { MoneyForms } from "@/components/money-forms";
import { formatDay, formatUsd } from "@/lib/format";
import { getExpenses, getIncome } from "@/lib/queries";

const categoryLabels: Record<string, string> = {
  hosting: "Hosting",
  domains: "Domains",
  email: "Email",
  apple: "Apple fees",
  software: "Software",
  equipment: "Equipment",
  other: "Other",
};

export default function MoneyPage() {
  return (
    <Suspense fallback={<p className="text-[var(--muted)]">Loading money…</p>}>
      <MoneyContent />
    </Suspense>
  );
}

async function MoneyContent() {
  await connection();
  const [expenses, income] = await Promise.all([getExpenses(), getIncome()]);

  return (
    <div className="grid gap-5">
      <header className="rounded-[1.75rem] border border-[var(--line)] bg-[var(--card)] px-5 py-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Money</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">Income and expenses</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          Record money in and money out. An expense can include a receipt photo or PDF. Monthly totals come in the next money phase.
        </p>
      </header>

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
