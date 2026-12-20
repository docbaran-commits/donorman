"use client";

import { useState, useTransition } from "react";
import { deleteReminder, saveReminder, updateReminder } from "@/lib/actions";
import { nextDueOn } from "@/lib/calendar";
import { formatDay } from "@/lib/format";
import type { Reminder } from "@/lib/types";

export function ReminderBoard({ reminders, today }: { reminders: Reminder[]; today: string }) {
  return (
    <div className="grid gap-5">
      <ReminderForm />
      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Saved reminders</h2>
          {reminders.length > 0 ? (
            <a
              href="/reminders/calendar"
              className="rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white no-underline"
              style={{ color: "#ffffff" }}
            >
              Add all to iPhone Calendar
            </a>
          ) : null}
        </div>
        {reminders.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No reminders yet.</p>
        ) : (
          <ul className="grid gap-3">
            {reminders.map((reminder) => (
              <ReminderRow key={reminder.id} reminder={reminder} today={today} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ReminderForm() {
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
          const result = await saveReminder(new FormData(form));
          if (result.error) {
            setError(result.error);
            return;
          }
          form.reset();
          setSaved(true);
        });
      }}
    >
      <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--navy)]">Add a reminder</h2>
      <ReminderFields />
      <button type="submit" disabled={pending} className="justify-self-start rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">
        Save reminder
      </button>
      {saved ? <p className="text-sm text-[var(--teal)]">Reminder saved</p> : null}
      {error ? <p className="text-sm text-[var(--navy)]">{error}</p> : null}
    </form>
  );
}

function ReminderRow({ reminder, today }: { reminder: Reminder; today: string }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const due = nextDueOn(reminder, today);

  return (
    <li className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-4">
      <p className="font-semibold text-[var(--navy)]">{reminder.title}</p>
      <p className="text-sm text-[var(--muted)]">
        Due {formatDay(due)}
        {reminder.repeat_yearly ? " · repeats yearly" : ""}
        {` · reminds ${reminder.remind_days} day${reminder.remind_days === 1 ? "" : "s"} before`}
      </p>
      {reminder.notes ? <p className="mt-2 text-sm text-[var(--muted)]">{reminder.notes}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={`/reminders/${reminder.id}/calendar`}
          className="rounded-full bg-[var(--navy)] px-3 py-1.5 text-sm font-semibold text-white no-underline"
          style={{ color: "#ffffff" }}
        >
          Add to iPhone Calendar
        </a>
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
                  const result = await deleteReminder(reminder.id);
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
              const result = await updateReminder(new FormData(form));
              if (result.error) {
                setError(result.error);
                return;
              }
              setOpen(false);
            });
          }}
        >
          <input type="hidden" name="id" value={reminder.id} />
          <ReminderFields reminder={reminder} />
          <button type="submit" disabled={pending} className="justify-self-start rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">
            Save reminder
          </button>
        </form>
      ) : null}
      {error ? <p className="mt-2 text-sm text-[var(--navy)]">{error}</p> : null}
    </li>
  );
}

function ReminderFields({ reminder }: { reminder?: Reminder }) {
  return (
    <>
      <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
        Reminder
        <input name="title" required maxLength={120} defaultValue={reminder?.title} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal" />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
          Date
          <input name="dueOn" type="date" required defaultValue={reminder?.due_on} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
          Remind days before
          <input
            name="remindDays"
            type="number"
            min={0}
            max={60}
            required
            defaultValue={reminder?.remind_days ?? 14}
            className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal"
          />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold text-[var(--navy)]">
        <input type="checkbox" name="repeatYearly" value="yes" defaultChecked={reminder?.repeat_yearly ?? false} />
        Repeat every year
      </label>
      <label className="grid gap-1 text-sm font-semibold text-[var(--navy)]">
        Notes
        <textarea name="notes" maxLength={500} rows={3} defaultValue={reminder?.notes} className="rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2 font-normal" />
      </label>
    </>
  );
}
