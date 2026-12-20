create table if not exists feature_requests (
  id text primary key,
  title text not null,
  product_id text not null references products (id),
  source text not null,
  status text not null default 'new',
  notes text not null default '',
  requested_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
