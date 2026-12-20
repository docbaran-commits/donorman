"use client";

import { useState, useTransition } from "react";
import { deleteExpense, deleteIncome, updateExpense, updateIncome } from "@/lib/actions";
import { formatDay, formatUsd } from "@/lib/format";
import type { Expense, IncomeEntry, PaymentMethod } from "@/lib/types";

const categoryLabels: Record<string, string> = {
  hosting: "Hosting",
  domains: "Domains",
  email: "Email",
  apple: "Apple fees",
  software: "Software",
  equipment: "Equipment",
  other: "Other",
};

export function MoneyLists({
  expenses,
  income,
  methods,
}: {
  expenses: Expense[];
  income: IncomeEntry[];
  methods: PaymentMethod[];
}) {
  return (
    <>
      <section className="grid gap-3">
        <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Recent expenses</h2>
        {expenses.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No expenses recorded yet.</p>
        ) : (
          <ul className="grid gap-3">
            {expenses.map((expense) => (
              <ExpenseRow key={expense.id} expense={expense} methods={methods} />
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
              <IncomeRow key={entry.id} entry={entry} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function ExpenseRow({ expense, methods }: { expense: Expense; methods: PaymentMethod[] }) {
  const methodNames = methods.map((method) => method.name);
  const choices = expense.payment_method && !methodNames.includes(expense.payment_method)
    ? [expense.payment_method, ...methodNames]
    : methodNames;
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  return (
    <li className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-4">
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
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => setOpen((value) => !value)} className="rounded-full border border-[var(--line)] px-3 py-1.5 text-sm font-semibold text-[var(--navy)]">
          {open ? "Close" : "Edit"}
        </button>
        {confirm ? (
          <>
            <button
              type="button"
              disabled={pending}
              className="rounded-full bg-[var(--navy)] px-3 py-1.5 text-sm font-semibold text-white"
              onClick={() => {
                setError("");
                startTransition(async () => {
                  const result = await deleteExpense(expense.id);
                  if (result.error) setError(result.error);
                });
              }}
            >
              Confirm remove
            </button>
            <button type="button" onClick={() => setConfirm(false)} className="rounded-full border border-[var(--line)] px-3 py-1.5 text-sm font-semibold text-[var(--navy)]">
              Cancel
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirm(true)} className="rounded-full border border-[var(--line)] px-3 py-1.5 text-sm font-semibold text-[var(--navy)]">
            Remove
          </button>
        )}
      </div>
      {open ? (
        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            setError("");
            startTransition(async () => {
              const result = await updateExpense(new FormData(form));
              if (result.error) {
                setError(result.error);
                return;
              }
              setOpen(false);
            });
          }}
        >
          <input type="hidden" name="id" value={expense.id} />
          <Field label="Date" name="spentOn" type="date" defaultValue={expense.spent_on} required />
          <Field label="Vendor" name="vendor" defaultValue={expense.vendor} required />
          <Field label="Amount" name="amount" defaultValue={(expense.amount_cents / 100).toFixed(2)} required />
          <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
            Category
            <select name="category" defaultValue={expense.category} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal">
              <option value="hosting">Hosting</option>
              <option value="domains">Domains</option>
              <option value="email">Email</option>
              <option value="apple">Apple fees</option>
              <option value="software">Software</option>
              <option value="equipment">Equipment</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
            Paid with
            <select name="paymentMethod" required defaultValue={expense.payment_method} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal">
              {expense.payment_method === "" ? <option value="">Choose a card, Zelle, or ACH / wire</option> : null}
              {choices.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
            Replace receipt
            <input name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="text-sm font-normal" />
          </label>
          {expense.has_receipt ? (
            <label className="flex items-center gap-2 text-sm font-semibold text-[var(--navy)]">
              <input type="checkbox" name="removeReceipt" value="yes" />
              Remove saved receipt
            </label>
          ) : null}
          <Field label="Notes" name="notes" defaultValue={expense.notes} />
          <button type="submit" disabled={pending} className="justify-self-start rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">
            Save expense
          </button>
        </form>
      ) : null}
      {error ? <p className="mt-2 text-sm text-[var(--navy)]">{error}</p> : null}
    </li>
  );
}

function IncomeRow({ entry }: { entry: IncomeEntry }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  return (
    <li className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-4">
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
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => setOpen((value) => !value)} className="rounded-full border border-[var(--line)] px-3 py-1.5 text-sm font-semibold text-[var(--navy)]">
          {open ? "Close" : "Edit"}
        </button>
        {confirm ? (
          <>
            <button
              type="button"
              disabled={pending}
              className="rounded-full bg-[var(--navy)] px-3 py-1.5 text-sm font-semibold text-white"
              onClick={() => {
                setError("");
                startTransition(async () => {
                  const result = await deleteIncome(entry.id);
                  if (result.error) setError(result.error);
                });
              }}
            >
              Confirm remove
            </button>
            <button type="button" onClick={() => setConfirm(false)} className="rounded-full border border-[var(--line)] px-3 py-1.5 text-sm font-semibold text-[var(--navy)]">
              Cancel
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirm(true)} className="rounded-full border border-[var(--line)] px-3 py-1.5 text-sm font-semibold text-[var(--navy)]">
            Remove
          </button>
        )}
      </div>
      {open ? (
        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            setError("");
            startTransition(async () => {
              const result = await updateIncome(new FormData(form));
              if (result.error) {
                setError(result.error);
                return;
              }
              setOpen(false);
            });
          }}
        >
          <input type="hidden" name="id" value={entry.id} />
          <Field label="Date" name="receivedOn" type="date" defaultValue={entry.received_on} required />
          <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
            Source
            <select name="source" defaultValue={entry.source} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal">
              <option value="app-store">App Store</option>
              <option value="other">Other</option>
            </select>
          </label>
          <Field label="Product" name="product" defaultValue={entry.product} />
          <Field label="Amount" name="amount" defaultValue={(entry.amount_cents / 100).toFixed(2)} required />
          <Field label="Notes" name="notes" defaultValue={entry.notes} />
          <button type="submit" disabled={pending} className="justify-self-start rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">
            Save income
          </button>
        </form>
      ) : null}
      {error ? <p className="mt-2 text-sm text-[var(--navy)]">{error}</p> : null}
    </li>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  defaultValue,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
}) {
  return (
    <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
      {label}
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal"
      />
    </label>
  );
}
