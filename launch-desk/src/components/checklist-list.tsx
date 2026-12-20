"use client";

import { useMemo, useState, useTransition } from "react";
import { saveChecklistNote, setChecklistDone } from "@/lib/actions";
import type { ChecklistItem } from "@/lib/types";

const filters = ["Open", "Done", "All"] as const;

export function ChecklistList({ items }: { items: ChecklistItem[] }) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("Open");
  const [area, setArea] = useState("All");
  const areas = useMemo(() => ["All", ...Array.from(new Set(items.map((item) => item.area)))], [items]);

  const visible = items.filter((item) => {
    if (filter === "Open" && item.done) return false;
    if (filter === "Done" && !item.done) return false;
    if (area !== "All" && item.area !== area) return false;
    return true;
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        {filters.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
              filter === value ? "bg-[var(--navy)] text-white" : "bg-[var(--card)] text-[var(--muted)] ring-1 ring-[var(--line)]"
            }`}
          >
            {value}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {areas.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setArea(value)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              area === value ? "bg-[var(--teal)] text-white" : "bg-[var(--card)] text-[var(--muted)] ring-1 ring-[var(--line)]"
            }`}
          >
            {value}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-3xl border border-[var(--line)] bg-[var(--card)] p-5 text-[var(--muted)]">
          No checklist items in this view.
        </p>
      ) : (
        <ul className="grid gap-3">
          {visible.map((item) => (
            <ChecklistRow key={item.id} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ChecklistRow({ item }: { item: ChecklistItem }) {
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState(item.note);
  const [saved, setSaved] = useState(false);

  return (
    <li className="rounded-3xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 h-5 w-5 accent-[var(--navy)]"
          checked={item.done}
          disabled={pending}
          aria-label={item.done ? `Mark ${item.title} open` : `Mark ${item.title} done`}
          onChange={(event) => {
            const done = event.target.checked;
            startTransition(async () => {
              await setChecklistDone(item.id, done);
            });
          }}
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--teal)]">{item.area}</p>
          <h2 className={`mt-1 text-base font-semibold ${item.done ? "text-[var(--muted)] line-through" : "text-[var(--navy)]"}`}>
            {item.title}
          </h2>
          <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{item.detail}</p>
          <label className="mt-3 block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
            Note
            <textarea
              value={note}
              maxLength={500}
              rows={2}
              onChange={(event) => {
                setNote(event.target.value);
                setSaved(false);
              }}
              className="mt-1 w-full resize-y rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm font-normal normal-case tracking-normal text-[var(--ink)]"
            />
          </label>
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              disabled={pending || note.trim() === item.note}
              onClick={() => {
                startTransition(async () => {
                  await saveChecklistNote(item.id, note);
                  setSaved(true);
                });
              }}
              className="rounded-full bg-[var(--navy)] px-3 py-1.5 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-600"
            >
              Save note
            </button>
            {saved ? <span className="text-sm text-[var(--teal)]">Saved</span> : null}
          </div>
        </div>
      </div>
    </li>
  );
}
