const partners = [
  {
    name: "Cloudflare Pages",
    purpose: "Hosts baransoftware.app.",
    href: "https://dash.cloudflare.com/",
  },
  {
    name: "Porkbun",
    purpose: "Registers and renews the domain.",
    href: "https://porkbun.com/",
  },
  {
    name: "Zoho Mail",
    purpose: "Company mail, including the support address.",
    href: "https://mail.zoho.com/",
  },
  {
    name: "GitHub",
    purpose: "Source for the apps and the website.",
    href: "https://github.com/docbaran-commits",
  },
  {
    name: "App Store Connect",
    purpose: "Listings, builds, and proceeds.",
    href: "https://appstoreconnect.apple.com/",
  },
];

export default function PartnersPage() {
  return (
    <div className="grid gap-5">
      <header className="rounded-[1.75rem] border border-[var(--line)] bg-[var(--card)] px-5 py-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Partners</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">Accounts and links</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          Passwords stay in 1Password. This app will store a private 1Password item link for each partner, then open that item so the login can be filled without showing the password here.
        </p>
      </header>

      <ul className="grid gap-3">
        {partners.map((partner) => (
          <li key={partner.name} className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-5">
            <h2 className="text-lg font-semibold text-[var(--navy)]">{partner.name}</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{partner.purpose}</p>
            <p className="mt-3 text-sm text-[var(--muted)]">1Password item link: added in the partner phase.</p>
            <a
              href={partner.href}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white no-underline"
              style={{ color: "#ffffff" }}
            >
              Open site
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
