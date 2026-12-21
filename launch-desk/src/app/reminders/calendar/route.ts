import { requireIdentity } from "../../../../cursor/identity";
import { reminderCalendar } from "@/lib/calendar";
import { getReminders } from "@/lib/queries";

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const reminders = await getReminders();
  return new Response(reminderCalendar(reminders, today), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'inline; filename="baran-dashboard-reminders.ics"',
      "cache-control": "private, no-store",
    },
  });
}
