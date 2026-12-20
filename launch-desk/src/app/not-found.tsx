import Link from "next/link";

export default function NotFound() {
  return (
    <div className="rounded-[1.6rem] bg-white p-6 ring-1 ring-[var(--line)]">
      <h1 className="font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">Page not found</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">That launch page is not on this desk.</p>
      <Link href="/" className="mt-4 inline-block text-sm font-semibold text-[var(--teal)]">
        Back to board
      </Link>
    </div>
  );
}
