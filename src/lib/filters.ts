import type { Job } from "../types";
import { hoursSince } from "./time";

export const WINDOWS = [
  { hours: 24, label: "24 h" },
  { hours: 48, label: "48 h" },
  { hours: 72, label: "72 h" },
  { hours: 168, label: "7 days" },
  { hours: 720, label: "30 days" },
] as const;

export type SortKey = "recent" | "relevant" | "discovered" | "company";

export interface Filters {
  q: string;
  window: number;
  location: string; // "" | tag
  arrangement: string;
  level: string;
  employment: string;
  source: string;
  skills: string[];
  minScore: number;
  directOnly: boolean;
  includeInactive: boolean;
  sort: SortKey;
}

export const DEFAULT_FILTERS: Filters = {
  q: "", window: 72, location: "", arrangement: "", level: "", employment: "", source: "", skills: [],
  minScore: 0, directOnly: false, includeInactive: false, sort: "recent",
};

export const ARRANGEMENT_LABEL: Record<string, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" };
export const EMPLOYMENT_LABEL: Record<string, string> = {
  full_time: "Full-time", part_time: "Part-time", contract: "Contract", internship: "Internship", temporary: "Temporary",
};
export const LEVEL_LABEL: Record<string, string> = { entry: "Entry level", mid: "Mid level", senior: "Senior" };

function haystack(j: Job) {
  return `${j.title} ${j.company} ${j.location ?? ""} ${j.skills.join(" ")} ${j.description ?? ""}`.toLowerCase();
}

/** Filters everything except the posting window, which splits confirmed from unknown dates. */
export function matches(j: Job, f: Filters): boolean {
  if (!f.includeInactive && j.listing_status === "closed") return false;
  if (f.q) {
    const hay = haystack(j);
    if (!f.q.toLowerCase().split(/\s+/).filter(Boolean).every((t) => hay.includes(t))) return false;
  }
  if (f.location && !j.location_tags.includes(f.location)) return false;
  if (f.arrangement && j.work_arrangement !== f.arrangement) return false;
  if (f.level && (j.experience_level ?? "unknown") !== f.level) return false;
  if (f.employment && (j.employment_type ?? "unknown") !== f.employment) return false;
  if (f.source && j.source !== f.source) return false;
  if (f.skills.length && !f.skills.every((s) => j.skills.includes(s))) return false;
  if (j.relevance_score < f.minScore) return false;
  if (f.directOnly && !j.direct_application) return false;
  return true;
}

export function inWindow(j: Job, hours: number, now = Date.now()): boolean {
  const h = hoursSince(j.posted_at, now);
  return h !== null && h <= hours;
}

export function sortJobs(list: Job[], key: SortKey): Job[] {
  const out = [...list];
  const by = (a: string | null, b: string | null) => (b ?? "").localeCompare(a ?? "");
  if (key === "recent") out.sort((a, b) => by(a.posted_at, b.posted_at) || b.relevance_score - a.relevance_score);
  if (key === "relevant") out.sort((a, b) => b.relevance_score - a.relevance_score || by(a.posted_at, b.posted_at));
  if (key === "discovered") out.sort((a, b) => by(a.discovered_at, b.discovered_at));
  if (key === "company") out.sort((a, b) => a.company.localeCompare(b.company) || a.title.localeCompare(b.title));
  return out;
}

export function countBy<T extends string>(jobs: Job[], pick: (j: Job) => T | T[] | null): [T, number][] {
  const m = new Map<T, number>();
  for (const j of jobs) {
    const v = pick(j);
    for (const k of Array.isArray(v) ? v : v ? [v] : []) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
