create table if not exists partners (
  id text primary key,
  name text not null,
  purpose text not null default '',
  site_url text not null default '',
  one_password_url text not null default '',
  owner text not null default '',
  renewal_on date,
  status text not null default 'active',
  notes text not null default '',
  sort_order integer not null,
  updated_at timestamptz not null default now()
);

insert into partners (id, name, purpose, site_url, sort_order) values
  ('cloudflare', 'Cloudflare Pages', 'Hosts baransoftware.app.', 'https://dash.cloudflare.com/', 1),
  ('porkbun', 'Porkbun', 'Registers and renews the domain.', 'https://porkbun.com/', 2),
  ('zoho', 'Zoho Mail', 'Company mail, including the support address.', 'https://mail.zoho.com/', 3),
  ('github', 'GitHub', 'Source for the apps and the website.', 'https://github.com/docbaran-commits', 4),
  ('app-store', 'App Store Connect', 'Listings, builds, and proceeds.', 'https://appstoreconnect.apple.com/', 5),
  ('codemagic', 'Codemagic', 'Builds and checks the apps.', 'https://codemagic.io/', 6)
on conflict (id) do nothing;
