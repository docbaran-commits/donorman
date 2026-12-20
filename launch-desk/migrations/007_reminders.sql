create table if not exists reminders (
  id text primary key,
  title text not null,
  due_on date not null,
  repeat_yearly boolean not null default false,
  remind_days integer not null default 14,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into reminders (id, title, due_on, repeat_yearly, remind_days, notes) values
  (
    'florida-annual-report',
    'File Florida annual report',
    '2027-05-01',
    true,
    14,
    'File with the Florida Division of Corporations by May 1 to avoid the $400 late fee. Filing opens January 1. https://dos.fl.gov/sunbiz/manage-business/efile/annual-report/'
  )
on conflict (id) do nothing;
