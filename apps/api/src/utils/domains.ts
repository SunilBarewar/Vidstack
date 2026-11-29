/** A hostname: dot-separated labels of letters, digits and inner hyphens, such as "example.com". */
const HOSTNAME =
  /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;

/**
 * Cleans up a website a person typed or pasted into what we store: the lowercase hostname, such as
 * "example.com", or "*.example.com" for every subdomain of it. A full address like
 * "https://Example.com:8080/page" is cut down to its host. Returns `null` if it isn't a website.
 */
export function normalizeDomain(input: string): string | null {
  let value = input.trim().toLowerCase();
  if (!value) return null;

  const wildcard = value.startsWith("*.");
  if (wildcard) value = value.slice(2);

  // Accept pasted addresses: drop the scheme, then anything after the host.
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  value = value.split(/[/?#]/, 1)[0] ?? "";
  value = value.replace(/:\d+$/, "").replace(/\.$/, "");

  if (!HOSTNAME.test(value)) return null;
  return wildcard ? `*.${value}` : value;
}

/**
 * Whether a page on `origin` (such as "https://shop.example.com") may embed videos, given an
 * account's list of allowed websites. "example.com" allows only that host; "*.example.com" allows
 * its subdomains but not "example.com" itself. An empty list allows nothing.
 */
export function isOriginAllowed(allowed: readonly string[], origin: string): boolean {
  let hostname: string;
  try {
    hostname = new URL(origin).hostname.toLowerCase();
  } catch {
    return false;
  }
  return allowed.some((domain) =>
    domain.startsWith("*.") ? hostname.endsWith(domain.slice(1)) : hostname === domain,
  );
}
