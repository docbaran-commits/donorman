import { requireIdentity } from "../../../../../cursor/identity";
import { reminderCalendar } from "@/lib/calendar";
import { getReminder } from "@/lib/queries";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  if (!/^[a-z0-9-]{1,64}$/.test(id)) return new Response("Not found", { status: 404 });
  const reminder = await getReminder(id);
  if (!reminder) return new Response("Not found", { status: 404 });
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  return new Response(reminderCalendar([reminder], today), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `inline; filename="${reminder.id}.ics"`,
      "cache-control": "private, no-store",
    },
  });
}
