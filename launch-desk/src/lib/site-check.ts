import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { cleanHttpsUrl } from "@/lib/partner-url";

export type SiteCheck = {
  label: string;
  tone: "ok" | "warn" | "muted";
};

const timeoutMs = 4000;
const maxRedirects = 3;

export async function checkSite(siteUrl: string): Promise<SiteCheck> {
  const cleaned = cleanHttpsUrl(siteUrl);
  if (!cleaned) return { label: "Site link cannot be checked", tone: "warn" };
  if (cleaned === "") return { label: "No site link", tone: "muted" };

  try {
    let current = new URL(cleaned);
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      await assertPublicHttps(current);
      const response = await fetch(current, {
        method: "GET",
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
        headers: { "user-agent": "BaranDashboard site check" },
      });
      await response.body?.cancel();
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location || hop === maxRedirects) return { label: "Site did not answer", tone: "warn" };
        current = new URL(location, current);
        continue;
      }
      if (response.status >= 500) return { label: "Site returned an error", tone: "warn" };
      return { label: "Site answered", tone: "ok" };
    }
    return { label: "Site did not answer", tone: "warn" };
  } catch (error) {
    if (error instanceof Error && error.message === "blocked") {
      return { label: "Site link cannot be checked", tone: "warn" };
    }
    return { label: "Site did not answer", tone: "warn" };
  }
}

export function renewalNotice(value: string | Date | null, today: string): string | null {
  if (!value) return null;
  const day = typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const days = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return "Renewal overdue";
  if (days === 0) return "Renews today";
  if (days <= 30) return `Renews in ${days} day${days === 1 ? "" : "s"}`;
  return null;
}

async function assertPublicHttps(url: URL) {
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("blocked");
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("blocked");
  }
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new Error("blocked");
    return;
  }
  const addresses = await lookup(host, { all: true });
  if (addresses.length === 0 || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new Error("blocked");
  }
}

function isPrivateAddress(address: string): boolean {
  const mapped = address.toLowerCase().startsWith("::ffff:") ? address.slice(7) : address;
  if (isIP(mapped) === 4) return isPrivateV4(mapped);
  if (isIP(address) === 6) return isPrivateV6(address);
  return true;
}

function isPrivateV4(address: string): boolean {
  const parts = address.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && (b === 168 || b === 0)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  return false;
}

function isPrivateV6(address: string): boolean {
  const value = address.toLowerCase();
  return value === "::" || value === "::1" || value.startsWith("fc") || value.startsWith("fd") || value.startsWith("fe80");
}
