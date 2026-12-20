create table if not exists products (
  id text primary key,
  name text not null,
  kind text not null,
  status text not null,
  status_label text not null,
  summary text not null,
  href text,
  icon text,
  sort_order integer not null
);

create table if not exists checklist_items (
  id text primary key,
  product_id text not null references products (id),
  area text not null,
  title text not null,
  detail text not null,
  done boolean not null default false,
  note text not null default '',
  sort_order integer not null,
  updated_at timestamptz not null default now()
);

create table if not exists work_items (
  id text primary key,
  product_id text not null references products (id),
  title text not null,
  repo text not null,
  url text not null,
  state text not null,
  draft boolean not null default false,
  opened_on date not null,
  summary text not null,
  sort_order integer not null
);

insert into products (id, name, kind, status, status_label, summary, href, icon, sort_order) values
  ('donorman', 'DonorMan', 'app', 'preparing', 'Preparing for App Store', 'Predicted heart mass matching for donor and recipient sizing in heart transplantation.', 'https://baransoftware.app/apps/donorman/', 'donorman.png', 1),
  ('hemoman', 'HemoMan', 'app', 'soon', 'Coming soon', 'Cath-lab hemodynamics calculator with optional on-device OCR of typewritten printouts.', 'https://baransoftware.app/apps/hemoman/', 'hemoman.png', 2),
  ('website', 'Company website', 'site', 'live', 'Live, prelaunch items open', 'Marketing, support, and privacy pages for baransoftware.app.', 'https://baransoftware.app/', null, 3),
  ('company', 'Company setup', 'company', 'open', 'Enrollment items open', 'Apple organization details, support contact, and listing URLs.', null, null, 4)
on conflict (id) do nothing;

insert into checklist_items (id, product_id, area, title, detail, done, note, sort_order) values
  ('site-dns', 'website', 'Website', 'Point baransoftware.app at the live site', 'The company site needs a working domain before App Store and organization links can use it.', true, 'Observed on Dec 20, 2026: https://baransoftware.app served the Baran Software site.', 10),
  ('site-https', 'website', 'Website', 'Confirm HTTPS on baransoftware.app', 'Support, marketing, and privacy URLs should open over HTTPS.', true, 'Observed on Dec 20, 2026: the site loaded over HTTPS.', 20),
  ('site-www', 'website', 'Website', 'Decide whether www redirects to the apex domain', 'A single canonical host keeps App Store URLs and search results consistent.', false, '', 30),
  ('site-about', 'website', 'Website', 'Optional: add a company About page', 'Useful if organization enrollment or the public site should show verified registration details.', false, '', 40),
  ('site-terms', 'website', 'Website', 'Optional: add Terms of Use if counsel wants them', 'Not required by the current site checklist unless counsel asks.', false, '', 50),
  ('site-citations', 'website', 'Website', 'Keep scientific citations aligned with in-app formula notes', 'DonorMan and HemoMan pages should stay consistent with the formula documentation in each app.', false, '', 60),
  ('company-urls', 'company', 'Company', 'Point App Store Connect URLs at baransoftware.app', 'Support, marketing, and privacy URLs in the DonorMan listing still cite the GitHub Pages demo in the App Store package notes.', false, 'Target paths: /support/, /apps/donorman/, and /privacy/donorman/.', 70),
  ('company-legal', 'company', 'Company', 'Confirm the legal name used for Apple organization enrollment', 'Public site branding is Baran Software. Listing copyright text still refers to David Baran in some materials.', false, '', 80),
  ('company-duns', 'company', 'Company', 'Record the D-U-N-S number and organization address for enrollment', 'These values were not in the website materials. Do not invent them here.', false, '', 90),
  ('company-phone', 'company', 'Company', 'Confirm the organization phone number for enrollment', 'No current organization phone was verified for this launch desk.', false, '', 100),
  ('company-email', 'company', 'Company', 'Provision a support email on baransoftware.app', 'The support page says a dedicated address is still waiting to be provisioned.', false, 'Support page checked Dec 20, 2026.', 110),
  ('company-copyright', 'company', 'Company', 'Decide the copyright line: David Baran, Baran Software, or the LLC', 'DonorMan listing copy currently uses © 2026 David Baran.', false, '', 120),
  ('donor-ids', 'donorman', 'DonorMan', 'Keep the Connect Apple ID and bundle ID on record', 'Apple ID 6829261100 and bundle com.docbaran.donorman are documented in the DonorMan App Store package.', true, 'Recorded from donorman/app-store/README.md.', 130),
  ('donor-store', 'donorman', 'DonorMan', 'Publish the public App Store URL', 'The listing cannot replace the web-demo call to action until the store page is live.', false, 'Checked Dec 20, 2026: https://apps.apple.com/us/app/donorman/id6829261100 returned 404.', 140),
  ('donor-shots', 'donorman', 'DonorMan', 'Upload required screenshots and listing copy in App Store Connect', 'Required wells: iPhone Dynamic Island medium and iPad 13-inch. Listing copy lives in app-store/LISTING.md.', false, '', 150),
  ('donor-iap', 'donorman', 'DonorMan', 'Confirm the 30-day trial and unlock products in App Store Connect', 'Review notes describe non-consumables com.docbaran.donorman.trial30 and com.docbaran.donorman.unlock.', false, '', 160),
  ('donor-cta', 'donorman', 'DonorMan', 'Replace web-demo calls to action when the app is published', 'The company site currently says DonorMan is preparing for App Store release and links a web demo.', false, '', 170),
  ('donor-manifest', 'donorman', 'DonorMan', 'Add PrivacyInfo.xcprivacy if the iOS project still needs it', 'No privacy manifest was found in the DonorMan tree during this launch review.', false, '', 180),
  ('donor-share', 'donorman', 'DonorMan', 'Decide whether optional results-image share belongs in the privacy policy', 'The current DonorMan privacy policy does not mention the optional screenshot share.', false, '', 190),
  ('hemo-name', 'hemoman', 'HemoMan', 'Finalize the public product name and listing copy', 'HemoMan is listed as coming soon. App Store subtitle and description are not packaged yet.', false, '', 200),
  ('hemo-shots', 'hemoman', 'HemoMan', 'Produce App Store screenshots and promotional text', 'Unlike DonorMan, HemoMan does not yet have an app-store asset folder.', false, '', 210),
  ('hemo-privacy', 'hemoman', 'HemoMan', 'Publish a final HemoMan privacy policy', 'The current privacy page is pre-release notes from the README and source.', false, '', 220),
  ('hemo-labels', 'hemoman', 'HemoMan', 'Confirm App Privacy labels, including camera or photo access for OCR', 'OCR assist likely needs a nutrition-label declaration when the native app ships.', false, '', 230),
  ('hemo-manifest', 'hemoman', 'HemoMan', 'Add PrivacyInfo.xcprivacy when shipping a native iOS binary', 'HemoMan notes Capacitor packaging as later work.', false, '', 240),
  ('hemo-bundle', 'hemoman', 'HemoMan', 'Assign the HemoMan bundle ID and Connect Apple ID', 'Neither identifier was found in the materials reviewed for this desk.', false, '', 250),
  ('work-prs', 'company', 'Open work', 'Review or close the open DonorMan and HemoMan pull requests', 'Four pull requests were open on Dec 20, 2026. They are listed on the Work page.', false, 'Snapshot from GitHub on Dec 20, 2026. This desk does not change those repositories.', 260)
on conflict (id) do nothing;

insert into work_items (id, product_id, title, repo, url, state, draft, opened_on, summary, sort_order) values
  ('donorman-38', 'donorman', 'Move results share between heart weights', 'docbaran-commits/donorman', 'https://github.com/docbaran-commits/donorman/pull/38', 'open', false, '2026-12-07', 'Moves the results Share control into the footer, between the recipient and donor heart-mass values.', 1),
  ('donorman-40', 'donorman', 'Variant: PWA install/share (keep separate from main)', 'docbaran-commits/donorman', 'https://github.com/docbaran-commits/donorman/pull/40', 'open', true, '2026-12-07', 'Draft variant that keeps the PWA install, Share App, and QR experience off the main calculator.', 2),
  ('hemoman-29', 'hemoman', 'Fix photo scan out-of-memory on large phone images', 'docbaran-commits/HemoMan', 'https://github.com/docbaran-commits/HemoMan/pull/29', 'open', false, '2026-12-16', 'Caps the working page size so a full-resolution phone photo does not exhaust the browser heap during on-device OCR.', 3),
  ('hemoman-39', 'hemoman', 'Read AO sat from the number under the AO label', 'docbaran-commits/HemoMan', 'https://github.com/docbaran-commits/HemoMan/pull/39', 'open', false, '2026-12-17', 'Reads aortic oxygen saturation from the number under the AO label when OCR drops the percent sign.', 4)
on conflict (id) do nothing;
