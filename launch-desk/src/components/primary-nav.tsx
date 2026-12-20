"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, GitPullRequest, LayoutGrid } from "lucide-react";

const links = [
  { href: "/", label: "Board", icon: LayoutGrid },
  { href: "/checklist", label: "Checklist", icon: ClipboardList },
  { href: "/work", label: "Work", icon: GitPullRequest },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function PrimaryNav({ variant }: { variant: "header" | "bottom" }) {
  const pathname = usePathname();

  if (variant === "header") {
    return (
      <nav className="hidden items-center gap-1 sm:flex" aria-label="Primary">
        {links.map((link) => {
          const active = isActive(pathname, link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded-full px-3 py-2 text-sm font-semibold no-underline ${
                active ? "bg-[var(--navy)] text-white" : "text-[var(--muted)] hover:text-[var(--navy)]"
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

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--line)] bg-white/95 px-3 py-2 backdrop-blur sm:hidden"
      aria-label="Primary"
    >
      <div className="mx-auto grid max-w-5xl grid-cols-3 gap-1">
        {links.map((link) => {
          const Icon = link.icon;
          const active = isActive(pathname, link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-2 text-xs font-semibold no-underline ${
                active ? "bg-[var(--navy)] text-white" : "text-[var(--muted)]"
              }`}
              style={active ? { color: "#ffffff" } : undefined}
            >
              <Icon size={18} aria-hidden />
              {link.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
