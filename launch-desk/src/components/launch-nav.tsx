"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/launch", label: "Board" },
  { href: "/checklist", label: "Checklist" },
  { href: "/work", label: "Work" },
];

export function LaunchNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-wrap gap-2" aria-label="Launch">
      {links.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold no-underline ${
              active
                ? "bg-[var(--navy)] text-white"
                : "border border-[var(--line)] bg-[var(--card)] text-[var(--muted)]"
            }`}
            style={active ? { color: "#ffffff" } : undefined}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
