import { sql } from "@/lib/db";
import type { ChecklistItem, Expense, FeatureRequest, IncomeEntry, Partner, PaymentMethod, Product, ProductProgress, Reminder, WorkItem } from "@/lib/types";

export async function getProducts(): Promise<Product[]> {
  return sql<Product>("select * from products order by sort_order");
}

export async function getProduct(id: string): Promise<Product | null> {
  const rows = await sql<Product>("select * from products where id = $1", [id]);
  return rows[0] ?? null;
}

export async function getChecklist(productId?: string): Promise<ChecklistItem[]> {
  if (productId) {
    return sql<ChecklistItem>(
      "select * from checklist_items where product_id = $1 order by sort_order",
      [productId],
    );
  }
  return sql<ChecklistItem>("select * from checklist_items order by sort_order");
}

export async function getWork(productId?: string): Promise<WorkItem[]> {
  if (productId) {
    return sql<WorkItem>("select * from work_items where product_id = $1 order by sort_order", [productId]);
  }
  return sql<WorkItem>("select * from work_items order by sort_order");
}

export async function getReminders(): Promise<Reminder[]> {
  return sql<Reminder>(
    `select id, title, to_char(due_on, 'YYYY-MM-DD') as due_on, repeat_yearly, remind_days, notes
     from reminders
     order by due_on, title`,
  );
}

export async function getReminder(id: string): Promise<Reminder | null> {
  const rows = await sql<Reminder>(
    `select id, title, to_char(due_on, 'YYYY-MM-DD') as due_on, repeat_yearly, remind_days, notes
     from reminders
     where id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function getPaymentMethods(): Promise<PaymentMethod[]> {
  return sql<PaymentMethod>("select id, name, kind from payment_methods order by sort_order, name");
}

export async function getExpenses(): Promise<Expense[]> {
  return sql<Expense>(
    `select id, to_char(spent_on, 'YYYY-MM-DD') as spent_on, vendor, amount_cents, category,
            payment_method, notes, (receipt_bytes is not null) as has_receipt
     from expenses
     order by spent_on desc, created_at desc
     limit 50`,
  );
}

export type BooksPeriod = {
  kind: "month" | "year";
  value: string;
  start: string;
  end: string;
};

export type LedgerRow = {
  id: string;
  kind: "expense" | "income";
  occurred_on: string;
  label: string;
  detail: string;
  amount_cents: number;
};

export function parseBooksPeriod(raw: string | undefined, fallbackMonth: string): BooksPeriod {
  const value = raw?.trim() || fallbackMonth;
  if (/^\d{4}$/.test(value)) {
    const year = Number(value);
    return { kind: "year", value, start: `${year}-01-01`, end: `${year + 1}-01-01` };
  }
  const month = /^\d{4}-\d{2}$/.test(value) ? value : fallbackMonth;
  const [yearText, monthText] = month.split("-");
  const year = Number(yearText);
  const monthNumber = Number(monthText);
  const endMonth = monthNumber === 12 ? 1 : monthNumber + 1;
  const endYear = monthNumber === 12 ? year + 1 : year;
  return {
    kind: "month",
    value: month,
    start: `${month}-01`,
    end: `${endYear}-${String(endMonth).padStart(2, "0")}-01`,
  };
}

export async function getBooks(period: BooksPeriod): Promise<{
  incomeCents: number;
  expenseCents: number;
  categories: { category: string; amount_cents: number }[];
  ledger: LedgerRow[];
}> {
  const [income] = await sql<{ total: number }>(
    "select coalesce(sum(amount_cents), 0)::int as total from income_entries where received_on >= $1 and received_on < $2",
    [period.start, period.end],
  );
  const [expense] = await sql<{ total: number }>(
    "select coalesce(sum(amount_cents), 0)::int as total from expenses where spent_on >= $1 and spent_on < $2",
    [period.start, period.end],
  );
  const categories = await sql<{ category: string; amount_cents: number }>(
    `select category, sum(amount_cents)::int as amount_cents
     from expenses
     where spent_on >= $1 and spent_on < $2
     group by category
     order by amount_cents desc`,
    [period.start, period.end],
  );
  const ledger = await sql<LedgerRow>(
    `select id, 'expense' as kind, to_char(spent_on, 'YYYY-MM-DD') as occurred_on, vendor as label,
            category as detail, amount_cents
     from expenses
     where spent_on >= $1 and spent_on < $2
     union all
     select id, 'income' as kind, to_char(received_on, 'YYYY-MM-DD') as occurred_on,
            case when source = 'app-store' then 'App Store' else 'Other' end as label,
            product as detail, amount_cents
     from income_entries
     where received_on >= $1 and received_on < $2
     order by occurred_on desc, kind`,
    [period.start, period.end],
  );
  return {
    incomeCents: income?.total ?? 0,
    expenseCents: expense?.total ?? 0,
    categories,
    ledger,
  };
}

export async function getIncome(): Promise<IncomeEntry[]> {
  return sql<IncomeEntry>(
    `select id, to_char(received_on, 'YYYY-MM-DD') as received_on, source, product, amount_cents, notes
     from income_entries
     order by received_on desc, created_at desc
     limit 50`,
  );
}

export async function getExpenseReceiptSize(id: string): Promise<number | null> {
  const rows = await sql<{ bytes: string | number | null }>(
    "select octet_length(receipt_bytes) as bytes from expenses where id = $1",
    [id],
  );
  if (rows.length === 0) return null;
  return rows[0]?.bytes == null ? 0 : Number(rows[0].bytes);
}

export async function getReceiptStorage(): Promise<{ count: number; bytes: number }> {
  const rows = await sql<{ count: number; bytes: string | number }>(
    `select count(*)::int as count, coalesce(sum(octet_length(receipt_bytes)), 0) as bytes
     from expenses
     where receipt_bytes is not null`,
  );
  return { count: rows[0]?.count ?? 0, bytes: Number(rows[0]?.bytes ?? 0) };
}

export async function getReceipt(id: string): Promise<{ mime: string; bytes: Buffer } | null> {
  const rows = await sql<{ receipt_mime: string | null; receipt_bytes: Buffer | null }>(
    "select receipt_mime, receipt_bytes from expenses where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row?.receipt_mime || !row.receipt_bytes) return null;
  return { mime: row.receipt_mime, bytes: Buffer.from(row.receipt_bytes) };
}

export async function getPartners(): Promise<Partner[]> {
  return sql<Partner>(
    `select id, name, purpose, site_url, one_password_url, owner,
            to_char(renewal_on, 'YYYY-MM-DD') as renewal_on,
            status, notes, sort_order, updated_at
     from partners
     order by sort_order, name`,
  );
}

export async function getFeatureRequests(): Promise<FeatureRequest[]> {
  return sql<FeatureRequest>(
    `select r.id, r.title, r.product_id, p.name as product_name, r.source, r.status, r.notes,
            to_char(r.requested_on, 'YYYY-MM-DD') as requested_on
     from feature_requests r
     join products p on p.id = r.product_id
     order by
       case r.status when 'new' then 0 when 'planned' then 1 when 'done' then 2 else 3 end,
       r.requested_on desc,
       r.created_at desc`,
  );
}

export async function getProgress(): Promise<ProductProgress[]> {
  return sql<ProductProgress>(`
    select
      p.*,
      count(c.id) filter (where c.done = false)::int as open_count,
      count(c.id) filter (where c.done = true)::int as done_count,
      count(c.id)::int as total_count
    from products p
    left join checklist_items c on c.product_id = p.id
    group by p.id
    order by p.sort_order
  `);
}
