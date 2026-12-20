import { Suspense } from "react";
import { connection } from "next/server";
import { ReminderBoard } from "@/components/reminder-board";
import { SignInRequired } from "@/components/sign-in-required";
import { getReminders } from "@/lib/queries";
import { currentViewer } from "@/lib/viewer";

export default function RemindersPage() {
  return (
    <Suspense fallback={<p className="text-[var(--muted)]">Loading reminders…</p>}>
      <RemindersContent />
    </Suspense>
  );
}

async function RemindersContent() {
  await connection();
  if (!(await currentViewer())) return <SignInRequired />;
  const reminders = await getReminders();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

  return (
    <div className="grid gap-5">
      <header className="rounded-[1.75rem] border border-[var(--line)] bg-[var(--card)] px-5 py-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Reminders</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">Calendar reminders</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          Save a filing date, then add it to iPhone Calendar. On iPhone, open the calendar file and tap Add. The reminder uses the alert you set here.
        </p>
      </header>
      <ReminderBoard reminders={reminders} today={today} />
    </div>
  );
}
