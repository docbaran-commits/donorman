"use client";

import { useState, useTransition } from "react";
import { deletePaymentMethod, saveExpense, saveIncome, savePaymentMethod } from "@/lib/actions";
import type { PaymentMethod } from "@/lib/types";

export function MoneyForms({ methods }: { methods: PaymentMethod[] }) {
  return (
    <div className="grid gap-4">
      <PaymentMethods methods={methods} />
      <div className="grid gap-4 lg:grid-cols-2">
        <ExpenseForm methods={methods} />
        <IncomeForm />
      </div>
    </div>
  );
}

function PaymentMethods({ methods }: { methods: PaymentMethod[] }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  return (
    <section className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-5">
      <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Paid with</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Choose a saved card, Zelle, or ACH / wire on each expense. Save a card by name only.</p>
      <ul className="mt-3 grid gap-2">
        {methods.map((method) => (
          <PaymentMethodRow key={method.id} method={method} />
        ))}
      </ul>
      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          setError("");
          setSaved(false);
          startTransition(async () => {
            const result = await savePaymentMethod(new FormData(form));
            if (result.error) {
              setError(result.error);
              return;
            }
            form.reset();
            setSaved(true);
          });
        }}
      >
        <label className="grid min-w-56 flex-1 gap-1 text-sm font-semibold text-[var(--navy)]">
          Card name
          <input
            name="name"
            required
            maxLength={40}
            placeholder="Chase Sapphire"
            className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal"
          />
        </label>
        <button type="submit" disabled={pending} className="rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">
          Add card
        </button>
      </form>
      {saved ? <p className="mt-2 text-sm text-[var(--teal)]">Card saved</p> : null}
      {error ? <p className="mt-2 text-sm text-[var(--navy)]">{error}</p> : null}
    </section>
  );
}

function PaymentMethodRow({ method }: { method: PaymentMethod }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--paper)] px-3 py-2">
      <span className="text-sm font-semibold text-[var(--navy)]">{method.name}</span>
      {confirm ? (
        <span className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            className="rounded-full bg-[var(--navy)] px-3 py-1 text-sm font-semibold text-white"
            onClick={() => {
              setError("");
              startTransition(async () => {
                const result = await deletePaymentMethod(method.id);
                if (result.error) setError(result.error);
              });
            }}
          >
            Confirm remove
          </button>
          <button type="button" onClick={() => setConfirm(false)} className="rounded-full border border-[var(--line)] px-3 py-1 text-sm font-semibold text-[var(--navy)]">
            Cancel
          </button>
        </span>
      ) : (
        <button type="button" onClick={() => setConfirm(true)} className="text-sm font-semibold text-[var(--teal)]">
          Remove
        </button>
      )}
      {error ? <span className="w-full text-sm text-[var(--navy)]">{error}</span> : null}
    </li>
  );
}

function ExpenseForm({ methods }: { methods: PaymentMethod[] }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  return (
    <form
      className="grid gap-3 rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        setError("");
        setSaved(false);
        startTransition(async () => {
          const result = await saveExpense(new FormData(form));
          if (result.error) {
            setError(result.error);
            return;
          }
          form.reset();
          setSaved(true);
        });
      }}
    >
      <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Expense</h2>
      <Field label="Date" name="spentOn" type="date" required />
      <Field label="Vendor" name="vendor" required />
      <Field label="Amount" name="amount" inputMode="decimal" placeholder="12.00" required />
      <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
        Category
        <select name="category" defaultValue="software" className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal">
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
        <select name="paymentMethod" required defaultValue="" className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal">
          <option value="" disabled>
            Choose a card, Zelle, or ACH / wire
          </option>
          {methods.map((method) => (
            <option key={method.id} value={method.name}>
              {method.name}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
        Receipt
        <input
          name="receipt"
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          capture="environment"
          className="text-sm font-normal"
        />
      </label>
      <Field label="Notes" name="notes" />
      <button type="submit" disabled={pending} className="justify-self-start rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">
        Save expense
      </button>
      {saved ? <p className="text-sm text-[var(--teal)]">Expense saved</p> : null}
      {error ? <p className="text-sm text-[var(--navy)]">{error}</p> : null}
    </form>
  );
}

function IncomeForm() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  return (
    <form
      className="grid gap-3 rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        setError("");
        setSaved(false);
        startTransition(async () => {
          const result = await saveIncome(new FormData(form));
          if (result.error) {
            setError(result.error);
            return;
          }
          form.reset();
          setSaved(true);
        });
      }}
    >
      <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Income</h2>
      <Field label="Date" name="receivedOn" type="date" required />
      <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
        Source
        <select name="source" defaultValue="app-store" className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal">
          <option value="app-store">App Store</option>
          <option value="other">Other</option>
        </select>
      </label>
      <Field label="Product" name="product" placeholder="DonorMan" />
      <Field label="Amount" name="amount" inputMode="decimal" placeholder="12.00" required />
      <Field label="Notes" name="notes" />
      <button type="submit" disabled={pending} className="justify-self-start rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">
        Save income
      </button>
      {saved ? <p className="text-sm text-[var(--teal)]">Income saved</p> : null}
      {error ? <p className="text-sm text-[var(--navy)]">{error}</p> : null}
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  placeholder,
  inputMode,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  inputMode?: "decimal";
}) {
  return (
    <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
      {label}
      <input
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        inputMode={inputMode}
        className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal"
      />
    </label>
  );
}
