create table if not exists expenses (
  id text primary key,
  spent_on date not null,
  vendor text not null,
  amount_cents integer not null,
  category text not null,
  payment_method text not null default '',
  notes text not null default '',
  receipt_mime text,
  receipt_bytes bytea,
  created_at timestamptz not null default now()
);

create table if not exists income_entries (
  id text primary key,
  received_on date not null,
  source text not null,
  product text not null default '',
  amount_cents integer not null,
  notes text not null default '',
  created_at timestamptz not null default now()
);
