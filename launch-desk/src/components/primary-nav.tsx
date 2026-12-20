"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ClipboardList, House, Landmark, MessageSquarePlus, Wallet } from "lucide-react";

const links = [
  { href: "/", label: "Home", icon: House },
  { href: "/launch", label: "Launch", icon: ClipboardList },
  { href: "/partners", label: "Partners", icon: Landmark },
  { href: "/money", label: "Money", icon: Wallet },
  { href: "/requests", label: "Requests", icon: MessageSquarePlus },
  { href: "/reminders", label: "Reminders", icon: Bell },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/launch") {
    return pathname === "/launch" || pathname.startsWith("/checklist") || pathname.startsWith("/work") || pathname.startsWith("/products");
  }
  return pathname.startsWith(href);
}

export function PrimaryNav({ variant }: { variant: "header" | "bottom" }) {
  const pathname = usePathname();

  if (variant === "header") {
    return (
      <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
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
      className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--line)] bg-[var(--card)]/95 px-2 py-2 backdrop-blur lg:hidden"
      aria-label="Primary"
    >
      <div className="mx-auto grid max-w-5xl grid-cols-6 gap-1">
        {links.map((link) => {
          const Icon = link.icon;
          const active = isActive(pathname, link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] font-semibold no-underline ${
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
