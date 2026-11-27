export const TZ = "Asia/Manila";

const dayFmt = new Intl.DateTimeFormat("en-PH", { timeZone: TZ, day: "numeric", month: "short" });
const dayYearFmt = new Intl.DateTimeFormat("en-PH", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-PH", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
const keyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

export const HOUR = 3_600_000;

export function manilaDayKey(d: Date | string): string {
  return keyFmt.format(typeof d === "string" ? new Date(d) : d);
}

export function hoursSince(iso: string | null, now = Date.now()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : (now - t) / HOUR;
}

/** "27 Nov, 6:07 am" in Manila time; the year is added when it is not this year. */
export function formatStamp(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const sameYear = manilaDayKey(d).slice(0, 4) === manilaDayKey(new Date()).slice(0, 4);
  return `${(sameYear ? dayFmt : dayYearFmt).format(d)}, ${timeFmt.format(d)}`;
}

export function formatDay(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const sameYear = manilaDayKey(d).slice(0, 4) === manilaDayKey(new Date()).slice(0, 4);
  return (sameYear ? dayFmt : dayYearFmt).format(d);
}

export function formatTime(iso: string | null): string {
  return iso ? timeFmt.format(new Date(iso)) : "—";
}

/** Short relative age of an original posting. Day-precision dates never claim hours. */
export function postedAgo(iso: string | null, precision: string | null, now = Date.now()): string {
  if (!iso) return "Date unknown";
  if (precision === "day") {
    const days = Math.round((Date.parse(manilaDayKey(new Date(now))) - Date.parse(iso.slice(0, 10))) / (24 * HOUR));
    if (days <= 0) return "Today";
    if (days === 1) return "Yesterday";
    return `${days} days ago`;
  }
  const h = hoursSince(iso, now) ?? 0;
  if (h < 1) return "Under 1 h ago";
  if (h < 24) return `${Math.floor(h)} h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "1 day ago" : `${d} days ago`;
}

export function relativeShort(iso: string | null, now = Date.now()): string {
  const h = hoursSince(iso, now);
  if (h === null) return "never";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min ago`;
  if (h < 48) return `${Math.round(h)} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** Next run of the UTC cron schedule ("m h * * *" entries only). */
export function nextRun(crons: string[], now = new Date()): Date | null {
  const times = crons
    .map((c) => c.trim().split(/\s+/))
    .filter((p) => p.length >= 2)
    .map(([m, h]) => ({ m: Number(m), h: Number(h) }))
    .filter((t) => Number.isFinite(t.m) && Number.isFinite(t.h));
  let best: Date | null = null;
  for (const t of times) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), t.h, t.m));
    if (d <= now) d.setUTCDate(d.getUTCDate() + 1);
    if (!best || d < best) best = d;
  }
  return best;
}
