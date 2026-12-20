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
