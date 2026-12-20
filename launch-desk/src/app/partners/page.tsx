import { Suspense } from "react";
import { connection } from "next/server";
import { PartnerCard } from "@/components/partner-card";
import { SignInRequired } from "@/components/sign-in-required";
import { getPartners } from "@/lib/queries";
import { currentViewer } from "@/lib/viewer";

export default function PartnersPage() {
  return (
    <Suspense fallback={<p className="text-[var(--muted)]">Loading partners…</p>}>
      <PartnersContent />
    </Suspense>
  );
}

async function PartnersContent() {
  await connection();
  if (!(await currentViewer())) return <SignInRequired />;
  const partners = await getPartners();

  return (
    <div className="grid gap-5">
      <header className="rounded-[1.75rem] border border-[var(--line)] bg-[var(--card)] px-5 py-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Partners</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">Accounts and links</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          Passwords stay in 1Password. Save each site link and a private 1Password item link. Open in 1Password unlocks the item there, and this dashboard never shows the password.
        </p>
      </header>

      <ul className="grid gap-3">
        {partners.map((partner) => (
          <PartnerCard key={partner.id} partner={partner} />
        ))}
        <PartnerCard />
      </ul>
    </div>
  );
}
