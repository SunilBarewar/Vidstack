const units = ["B", "KB", "MB", "GB", "TB"];

/** Formats a byte count for people: 1536 → "1.5 KB", 10737418240 → "10 GB". */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  const digits = value >= 100 || exponent === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${Number(value.toFixed(digits))} ${units[exponent]}`;
}

/** Shortens a duration in seconds: 45 → "45s", 125 → "2m 5s", 3720 → "1h 2m". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Formats an ISO timestamp in the viewer's own language and time zone: "28 Nov 2026, 23:54". */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}
