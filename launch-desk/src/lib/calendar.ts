import type { Reminder } from "@/lib/types";

export function nextDueOn(reminder: Pick<Reminder, "due_on" | "repeat_yearly">, today: string): string {
  if (!reminder.repeat_yearly || reminder.due_on >= today) return reminder.due_on;
  const [, month, day] = reminder.due_on.split("-");
  const year = Number(today.slice(0, 4));
  let candidate = safeDate(year, month, day);
  if (candidate < today) candidate = safeDate(year + 1, month, day);
  return candidate;
}

export function reminderCalendar(reminders: Reminder[], today: string): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const events = reminders.map((reminder) => eventBlock(reminder, today, stamp));
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Baran Dashboard//EN", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR", ""].join("\r\n");
}

function eventBlock(reminder: Reminder, today: string, stamp: string): string {
  const due = nextDueOn(reminder, today).replaceAll("-", "");
  const lines = [
    "BEGIN:VEVENT",
    `UID:${reminder.id}@baran-dashboard`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${due}`,
    `SUMMARY:${escapeText(reminder.title)}`,
    `DESCRIPTION:${escapeText(reminder.notes || reminder.title)}`,
  ];
  if (reminder.repeat_yearly) lines.push("RRULE:FREQ=YEARLY");
  lines.push(
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeText(reminder.title)}`,
    `TRIGGER:-P${reminder.remind_days}D`,
    "END:VALARM",
    "END:VEVENT",
  );
  return lines.join("\r\n");
}

function safeDate(year: number, month: string, day: string): string {
  const last = new Date(Date.UTC(year, Number(month), 0)).getUTCDate();
  const safeDay = String(Math.min(Number(day), last)).padStart(2, "0");
  return `${year}-${month}-${safeDay}`;
}

function escapeText(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll(";", "\\;").replaceAll(",", "\\,").replaceAll("\n", "\\n");
}
