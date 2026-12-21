"use client";

import { useState, useTransition } from "react";
import { savePartner } from "@/lib/actions";
import { formatDay } from "@/lib/format";
import type { SiteCheck } from "@/lib/site-check";
import type { Partner } from "@/lib/types";

function renewalValue(value: Partner["renewal_on"]) {
  if (!value) return "";
  return typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

export function PartnerCard({
  partner,
  siteCheck,
  renewalNotice,
}: {
  partner?: Partner;
  siteCheck?: SiteCheck;
  renewalNotice?: string | null;
}) {
  const [open, setOpen] = useState(!partner);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  return (
    <li className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-5">
      {partner ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--teal)]">{partner.status}</p>
              <h2 className="mt-1 text-lg font-semibold text-[var(--navy)]">{partner.name}</h2>
              <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{partner.purpose}</p>
              {siteCheck ? (
                <p className={`mt-2 text-sm font-semibold ${siteCheck.tone === "ok" ? "text-[var(--teal)]" : "text-[var(--navy)]"}`}>
                  {siteCheck.label}
                </p>
              ) : null}
              {renewalNotice ? <p className="mt-1 text-sm font-semibold text-[var(--navy)]">{renewalNotice}</p> : null}
            </div>
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              className="rounded-full border border-[var(--line)] px-3 py-1.5 text-sm font-semibold text-[var(--navy)]"
            >
              {open ? "Close" : "Edit"}
            </button>
          </div>
          <dl className="mt-3 grid gap-1 text-sm text-[var(--muted)]">
            {partner.owner ? <div>Owner: {partner.owner}</div> : null}
            {partner.renewal_on ? <div>Renews {formatDay(partner.renewal_on)}</div> : null}
            {partner.notes ? <div>{partner.notes}</div> : null}
            <div>{partner.one_password_url ? "1Password item link saved." : "No 1Password item link yet."}</div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            {partner.site_url ? (
              <a
                href={partner.site_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white no-underline"
                style={{ color: "#ffffff" }}
              >
                Open site
              </a>
            ) : null}
            {partner.one_password_url ? (
              <a
                href={partner.one_password_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex rounded-full border border-[var(--line)] px-4 py-2 text-sm font-semibold text-[var(--navy)] no-underline"
              >
                Open in 1Password
              </a>
            ) : null}
          </div>
        </>
      ) : (
        <h2 className="text-lg font-semibold text-[var(--navy)]">Add a partner</h2>
      )}

      {open ? (
        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            setError("");
            setSaved(false);
            startTransition(async () => {
              try {
                const result = await savePartner({
                  id: partner?.id,
                  name: String(data.get("name") ?? ""),
                  purpose: String(data.get("purpose") ?? ""),
                  siteUrl: String(data.get("siteUrl") ?? ""),
                  onePasswordUrl: String(data.get("onePasswordUrl") ?? ""),
                  owner: String(data.get("owner") ?? ""),
                  renewalOn: String(data.get("renewalOn") ?? ""),
                  status: String(data.get("status") ?? "active"),
                  notes: String(data.get("notes") ?? ""),
                });
                if (result.error) {
                  setError(result.error);
                  return;
                }
                setSaved(true);
                if (!partner) event.currentTarget.reset();
              } catch {
                setError("Could not save");
              }
            });
          }}
        >
          <Field label="Name" name="name" defaultValue={partner?.name} required />
          <Field label="Purpose" name="purpose" defaultValue={partner?.purpose} />
          <Field label="Site link" name="siteUrl" defaultValue={partner?.site_url} placeholder="https://" />
          <Field
            label="1Password item link"
            name="onePasswordUrl"
            defaultValue={partner?.one_password_url}
            placeholder="https://start.1password.com/open/i?..."
          />
          <Field label="Owner" name="owner" defaultValue={partner?.owner} />
          <Field label="Renewal date" name="renewalOn" type="date" defaultValue={renewalValue(partner?.renewal_on ?? null)} />
          <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
            Status
            <select
              name="status"
              defaultValue={partner?.status ?? "active"}
              className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal"
            >
              <option value="active">Active</option>
              <option value="renew soon">Renew soon</option>
              <option value="paused">Paused</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
            Notes
            <textarea
              name="notes"
              defaultValue={partner?.notes}
              maxLength={500}
              rows={2}
              className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal"
            />
          </label>
          <button
            type="submit"
            disabled={pending}
            className="justify-self-start rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-600"
          >
            Save partner
          </button>
          {saved ? <p className="text-sm text-[var(--teal)]">Saved</p> : null}
          {error ? <p className="text-sm text-[var(--navy)]">{error}</p> : null}
        </form>
      ) : null}
    </li>
  );
}

function Field({
  label,
  name,
  defaultValue,
  placeholder,
  required,
  type = "text",
}: {
  label: string;
  name: string;
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
      {label}
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal"
      />
    </label>
  );
}
