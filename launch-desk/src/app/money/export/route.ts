import { requireIdentity } from "../../../../cursor/identity";
import { getBooks, parseBooksPeriod } from "@/lib/queries";

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (/[",\n]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`;
  return safe;
}

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const url = new URL(request.url);
  const period = parseBooksPeriod(url.searchParams.get("period") ?? undefined, "2026-12");
  const books = await getBooks(period);
  const lines = [
    ["date", "type", "label", "detail", "amount_usd"].join(","),
    ...books.ledger.map((row) =>
      [
        row.occurred_on,
        row.kind,
        csvCell(row.label),
        csvCell(row.detail),
        (row.kind === "expense" ? -row.amount_cents : row.amount_cents) / 100,
      ].join(","),
    ),
  ];
  return new Response(lines.join("\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="baran-dashboard-${period.value}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
