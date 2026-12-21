export type Product = {
  id: string;
  name: string;
  kind: string;
  status: string;
  status_label: string;
  summary: string;
  href: string | null;
  icon: string | null;
  sort_order: number;
};

export type ChecklistItem = {
  id: string;
  product_id: string;
  area: string;
  title: string;
  detail: string;
  done: boolean;
  note: string;
  sort_order: number;
  updated_at: string | Date;
};

export type WorkItem = {
  id: string;
  product_id: string;
  title: string;
  repo: string;
  url: string;
  state: string;
  draft: boolean;
  opened_on: string | Date;
  summary: string;
  sort_order: number;
};

export type ProductProgress = Product & {
  open_count: number;
  done_count: number;
  total_count: number;
};

export type Expense = {
  id: string;
  spent_on: string;
  vendor: string;
  amount_cents: number;
  category: string;
  payment_method: string;
  notes: string;
  has_receipt: boolean;
};

export type Reminder = {
  id: string;
  title: string;
  due_on: string;
  repeat_yearly: boolean;
  remind_days: number;
  notes: string;
};

export type PaymentMethod = {
  id: string;
  name: string;
  kind: string;
};

export type IncomeEntry = {
  id: string;
  received_on: string;
  source: string;
  product: string;
  amount_cents: number;
  notes: string;
};

export type FeatureRequest = {
  id: string;
  title: string;
  product_id: string;
  product_name: string;
  source: string;
  status: string;
  notes: string;
  requested_on: string;
};

export type Partner = {
  id: string;
  name: string;
  purpose: string;
  site_url: string;
  one_password_url: string;
  owner: string;
  renewal_on: string | Date | null;
  status: string;
  notes: string;
  sort_order: number;
  updated_at: string | Date;
};
