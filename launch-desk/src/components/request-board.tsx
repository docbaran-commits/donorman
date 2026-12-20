"use client";

import { useState, useTransition } from "react";
import { deleteFeatureRequest, saveFeatureRequest, setFeatureRequestStatus, updateFeatureRequest } from "@/lib/actions";
import { formatDay } from "@/lib/format";
import type { FeatureRequest, Product } from "@/lib/types";

const sourceLabels: Record<string, string> = {
  email: "Email",
  "app-store": "App Store",
  conversation: "Conversation",
  other: "Other",
};

const statusLabels: Record<string, string> = {
  new: "New",
  planned: "Planned",
  done: "Done",
  declined: "Declined",
};

export function RequestBoard({
  products,
  requests,
  today,
}: {
  products: Product[];
  requests: FeatureRequest[];
  today: string;
}) {
  return (
    <div className="grid gap-5">
      <RequestForm products={products} today={today} />
      <section className="grid gap-3">
        <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Logged requests</h2>
        {requests.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No requests logged yet.</p>
        ) : (
          <ul className="grid gap-3">
            {requests.map((request) => (
              <RequestRow key={request.id} request={request} products={products} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function RequestForm({ products, today }: { products: Product[]; today: string }) {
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
          const result = await saveFeatureRequest(new FormData(form));
          if (result.error) {
            setError(result.error);
            return;
          }
          form.reset();
          setSaved(true);
        });
      }}
    >
      <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Log a request</h2>
      <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
        Request
        <input
          name="title"
          required
          maxLength={120}
          className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
          Product
          <select name="productId" defaultValue={products[0]?.id ?? ""} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal">
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
          Source
          <select name="source" defaultValue="email" className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal">
            <option value="email">Email</option>
            <option value="app-store">App Store</option>
            <option value="conversation">Conversation</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
          Date
          <input name="requestedOn" type="date" required defaultValue={today} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal" />
        </label>
      </div>
      <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
        Notes
        <textarea
          name="notes"
          maxLength={500}
          rows={3}
          className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal"
        />
      </label>
      <button type="submit" disabled={pending} className="justify-self-start rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">
        Save request
      </button>
      {saved ? <p className="text-sm text-[var(--teal)]">Request saved</p> : null}
      {error ? <p className="text-sm text-[var(--navy)]">{error}</p> : null}
    </form>
  );
}

function RequestRow({ request, products }: { request: FeatureRequest; products: Product[] }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);

  return (
    <li className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--teal)]">
            {statusLabels[request.status] ?? request.status}
          </p>
          <p className="mt-1 font-semibold text-[var(--navy)]">{request.title}</p>
          <p className="text-sm text-[var(--muted)]">
            {formatDay(request.requested_on)} · {request.product_name} · {sourceLabels[request.source] ?? request.source}
          </p>
        </div>
        <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
          Status
          <select
            value={request.status}
            disabled={pending}
            className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal"
            onChange={(event) => {
              const status = event.target.value;
              setError("");
              startTransition(async () => {
                const result = await setFeatureRequestStatus(request.id, status);
                if (result.error) setError(result.error);
              });
            }}
          >
            <option value="new">New</option>
            <option value="planned">Planned</option>
            <option value="done">Done</option>
            <option value="declined">Declined</option>
          </select>
        </label>
      </div>
      {request.notes ? <p className="mt-2 text-sm text-[var(--muted)]">{request.notes}</p> : null}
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
                  const result = await deleteFeatureRequest(request.id);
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
              const result = await updateFeatureRequest(new FormData(form));
              if (result.error) {
                setError(result.error);
                return;
              }
              setOpen(false);
            });
          }}
        >
          <input type="hidden" name="id" value={request.id} />
          <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
            Request
            <input name="title" required maxLength={120} defaultValue={request.title} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal" />
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
              Product
              <select name="productId" defaultValue={request.product_id} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal">
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
              Source
              <select name="source" defaultValue={request.source} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal">
                <option value="email">Email</option>
                <option value="app-store">App Store</option>
                <option value="conversation">Conversation</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
              Date
              <input name="requestedOn" type="date" required defaultValue={request.requested_on} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal" />
            </label>
          </div>
          <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
            Notes
            <textarea name="notes" maxLength={500} rows={3} defaultValue={request.notes} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal" />
          </label>
          <button type="submit" disabled={pending} className="justify-self-start rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">
            Save request
          </button>
        </form>
      ) : null}
      {error ? <p className="mt-2 text-sm text-[var(--navy)]">{error}</p> : null}
    </li>
  );
}
