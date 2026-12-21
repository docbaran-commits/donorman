create table if not exists payment_methods (
  id text primary key,
  name text not null unique,
  kind text not null,
  sort_order integer not null
);

insert into payment_methods (id, name, kind, sort_order) values
  ('zelle', 'Zelle', 'zelle', 1),
  ('ach-wire', 'ACH / wire', 'ach', 2)
on conflict (id) do nothing;
