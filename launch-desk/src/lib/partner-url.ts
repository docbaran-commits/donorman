export function cleanHttpsUrl(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return "";
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  return url.toString();
}

export function cleanOnePasswordUrl(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return "";
  if (trimmed.startsWith("onepassword://open/")) {
    return trimmed.length <= 2000 ? trimmed : null;
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== "start.1password.com") return null;
  if (!url.pathname.startsWith("/open/")) return null;
  if (url.username || url.password) return null;
  return url.toString();
}
