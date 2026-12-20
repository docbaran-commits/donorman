import Link from "next/link";

export default function NotFound() {
  return (
    <div className="rounded-[1.4rem] border border-[var(--line)] bg-[var(--card)] p-6">
      <h1 className="font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">Page not found</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">That page is not in this app.</p>
      <Link href="/" className="mt-4 inline-block text-sm font-semibold text-[var(--teal)]">
        Back home
      </Link>
    </div>
  );
}
