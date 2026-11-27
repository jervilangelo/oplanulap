import { useMemo, useState } from "react";
import { RefreshCw, SlidersHorizontal, X } from "lucide-react";
import type { Job, Metadata } from "../types";
import type { LocalApi } from "../lib/store";
import type { DataState } from "../lib/data";
import {
  ARRANGEMENT_LABEL, DEFAULT_FILTERS, EMPLOYMENT_LABEL, LEVEL_LABEL, WINDOWS, countBy, inWindow, matches, sortJobs,
  type Filters, type SortKey,
} from "../lib/filters";
import { HOUR, formatStamp, formatTime, hoursSince, manilaDayKey, nextRun, postedAgo } from "../lib/time";
import { JobRow } from "../components/JobRow";
import { Bar, Button, Notice, Select, cx } from "../components/ui";

const WORKFLOW_URL = "https://github.com/jervilangelo/oplanulap/actions/workflows/sync-deploy.yml";

function Kpi({ label, value, sub, loading }: { label: string; value: string | number; sub?: string; loading?: boolean }) {
  return (
    <div className="min-w-0 px-4 py-3">
      <div className="text-[13px] text-muted">{label}</div>
      <div className="num mt-1 text-[22px] leading-7 font-semibold text-ink">{loading ? <Bar w={40} h={22} /> : value}</div>
      {sub && <div className="mt-0.5 truncate text-[13px] text-faint">{sub}</div>}
    </div>
  );
}

/** Signature element: every confirmed posting of the last 72 hours placed by its age. */
function FreshnessStrip({ jobs, onPick }: { jobs: Job[]; onPick: (id: string) => void }) {
  const now = Date.now();
  const pts = jobs
    .map((j) => ({ j, h: hoursSince(j.posted_at, now) }))
    .filter((p): p is { j: Job; h: number } => p.h !== null && p.h <= 72);
  return (
    <div className="rounded-lg border border-line px-4 pt-3 pb-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[13px] font-semibold text-ink">Last 72 hours</h2>
        <span className="text-[13px] text-faint">{pts.length ? `${pts.length} confirmed posting${pts.length === 1 ? "" : "s"}, newest on the left` : "No confirmed postings in this window"}</span>
      </div>
      <div className="relative mt-3 h-9" role="list" aria-label="Postings by age">
        <div className="absolute inset-x-0 top-3 h-px bg-line" />
        {[0, 24, 48, 72].map((t) => (
          <div key={t} className="absolute top-1 h-5 w-px bg-line" style={{ left: `${(t / 72) * 100}%` }}>
            <span className={cx("absolute top-6 text-[11px] whitespace-nowrap text-faint", t === 0 ? "left-0" : t === 72 ? "right-0" : "-translate-x-1/2")}>
              {t === 0 ? "Now" : `${t} h`}
            </span>
          </div>
        ))}
        {pts.map(({ j, h }) => (
          <button
            key={j.id}
            role="listitem"
            onClick={() => onPick(j.id)}
            title={`${j.title} · ${j.company} · ${postedAgo(j.posted_at, j.posted_at_precision)}`}
            aria-label={`${j.title} at ${j.company}, ${postedAgo(j.posted_at, j.posted_at_precision)}`}
            className="absolute top-1.5 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-sheet bg-accent transition-transform hover:scale-150"
            style={{ left: `${Math.min(100, (h / 72) * 100)}%` }}
          />
        ))}
      </div>
    </div>
  );
}

export function JobsScreen({ data, api, q }: { data: DataState & { refresh: () => void }; api: LocalApi; q: string }) {
  const [f, setF] = useState<Filters>(DEFAULT_FILTERS);
  const [tab, setTab] = useState<"confirmed" | "unknown">("confirmed");
  const [more, setMore] = useState(false);
  const set = (patch: Partial<Filters>) => setF((p) => ({ ...p, ...patch }));
  const filters = { ...f, q };

  const all = data.jobs?.jobs ?? [];
  const meta = data.meta;
  const now = Date.now();
  const today = manilaDayKey(new Date());

  const base = useMemo(() => all.filter((j) => matches(j, filters)), [all, filters]);
  const confirmed = sortJobs(base.filter((j) => inWindow(j, f.window, now)), f.sort);
  const unknown = sortJobs(base.filter((j) => !j.posted_at), f.sort === "recent" ? "discovered" : f.sort);
  const shown = tab === "confirmed" ? confirmed : unknown;
  const earlier = sortJobs(base.filter((j) => j.posted_at && !inWindow(j, f.window, now)), "recent").slice(0, 5);
  const wider = WINDOWS.find((w) => w.hours > f.window && base.some((j) => inWindow(j, w.hours, now)));

  const live = all.filter((j) => j.listing_status !== "closed");
  const recent72 = live.filter((j) => inWindow(j, 72, now));
  const postedToday = live.filter((j) => j.posted_at && manilaDayKey(j.posted_at) === today && j.posted_at_precision !== null);
  const newlyFound = live.filter((j) => (hoursSince(j.discovered_at, now) ?? 99) <= 24);
  const applied = Object.values(api.state.tracker).filter((t) => !["not_applied", "interested"].includes(t.status)).length;
  const next = meta ? nextRun(meta.schedule_utc_cron) : null;

  const locs = countBy(all, (j) => j.location_tags);
  const sources = countBy(all, (j) => j.source);
  const skills = countBy(all, (j) => j.skills).slice(0, 18);
  const labelOf = (src: string) => all.find((j) => j.source === src)?.source_label ?? src;
  const activeFilters = [f.location, f.arrangement, f.level, f.employment, f.source, f.directOnly, f.minScore > 0, f.skills.length > 0, f.includeInactive].filter(Boolean).length;

  const pick = (id: string) => {
    setTab("confirmed");
    requestAnimationFrame(() => document.getElementById(`job-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const finding = !meta
    ? "Loading the latest published dataset…"
    : recent72.length
      ? `${recent72.length} confirmed posting${recent72.length === 1 ? "" : "s"} in the last 72 hours${postedToday.length ? `, ${postedToday.length} posted today` : ""}.`
      : `No confirmed postings in the last 72 hours. ${live.filter((j) => inWindow(j, 720, now)).length} in the last 30 days.`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[24px] leading-8 font-semibold tracking-[-0.01em] text-ink">Junior cloud jobs</h1>
          <p className="mt-1 text-[14px] text-muted">{finding}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-faint">
            {data.refreshing ? "Checking for a newer dataset…" : data.lastChange
              ? data.lastChange.unchanged ? `Up to date · checked ${formatTime(data.checkedAt)}` : `${data.lastChange.added} new since last check`
              : meta ? `Synced ${formatStamp(meta.last_successful_sync)}` : ""}
          </span>
          <Button variant="primary" onClick={data.refresh} disabled={data.refreshing} icon={<RefreshCw size={14} className={data.refreshing ? "spin" : ""} />}>
            {data.refreshing ? "Finding jobs" : "Find jobs"}
          </Button>
        </div>
      </div>

      {data.error && (
        <Notice tone="neg">
          Couldn't load the dataset ({data.error}). {data.jobs ? `Showing the copy from ${formatStamp(data.checkedAt)}.` : ""}
          <button className="ml-auto font-medium underline" onClick={data.refresh}>Retry</button>
        </Notice>
      )}
      {meta && <StaleNotice meta={meta} />}

      <section aria-label="Summary" className="grid grid-cols-2 divide-rule rounded-lg border border-line sm:grid-cols-3 lg:grid-cols-6 lg:divide-x [&>*]:border-rule max-lg:[&>*]:border-b">
        <Kpi loading={data.loading} label="Last 72 hours" value={recent72.length} sub={`${live.length} tracked in 30 days`} />
        <Kpi loading={data.loading} label="Posted today" value={postedToday.length} sub="Manila calendar day" />
        <Kpi loading={data.loading} label="Newly discovered" value={newlyFound.length} sub="First seen in 24 h" />
        <Kpi label="Saved" value={Object.keys(api.state.saved).length} sub="On this device" />
        <Kpi label="Applications" value={applied} sub="Applied or further" />
        <Kpi loading={data.loading} label="Next sync" value={next ? formatTime(next.toISOString()) : "—"}
          sub={meta ? `Last run ${formatTime(meta.last_successful_sync)}` : undefined} />
      </section>

      {!data.loading && <FreshnessStrip jobs={live.filter((j) => matches(j, filters))} onPick={pick} />}

      <section aria-label="Job listings">
        <div className="flex gap-6 overflow-x-auto border-b border-line" role="tablist">
          {([["confirmed", "Confirmed posting date", "Confirmed", confirmed.length], ["unknown", "Recently discovered, date unknown", "Date unknown", unknown.length]] as const).map(([k, label, short, n]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cx("-mb-px border-b-2 pb-2 text-[14px] font-medium whitespace-nowrap transition-colors", tab === k ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink")}
            >
              <span className="hidden sm:inline">{label}</span><span className="sm:hidden">{short}</span> <span className="num ml-1 text-faint">{data.loading ? "" : n}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-4">
          {tab === "confirmed" && (
            <div className="inline-flex h-8 flex-none rounded-md bg-active p-0.5" role="radiogroup" aria-label="Posted within">
              {WINDOWS.map((w) => (
                <button
                  key={w.hours}
                  role="radio"
                  aria-checked={f.window === w.hours}
                  onClick={() => set({ window: w.hours })}
                  className={cx("rounded px-2.5 text-[13px] whitespace-nowrap transition-colors", f.window === w.hours ? "bg-sheet font-medium text-ink" : "text-muted hover:text-ink")}
                >
                  {w.label}
                </button>
              ))}
            </div>
          )}
          <Select label="Location" value={f.location} onChange={(e) => set({ location: e.target.value })}>
            <option value="">Any location</option>
            {locs.map(([t, n]) => <option key={t} value={t}>{t} ({n})</option>)}
          </Select>
          <Select label="Work arrangement" value={f.arrangement} onChange={(e) => set({ arrangement: e.target.value })}>
            <option value="">Any arrangement</option>
            {Object.entries(ARRANGEMENT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Button variant={more || activeFilters ? "ghost" : "quiet"} onClick={() => setMore((m) => !m)} aria-expanded={more} icon={<SlidersHorizontal size={14} />}>
            Filters{activeFilters ? <span className="num text-accent-ink">{activeFilters}</span> : null}
          </Button>
          <div className="ml-auto flex items-center gap-2">
            <span className="num text-[13px] text-muted">{data.loading ? "" : `${shown.length} job${shown.length === 1 ? "" : "s"}`}</span>
            <Select label="Sort by" value={f.sort} onChange={(e) => set({ sort: e.target.value as SortKey })}>
              <option value="recent">Most recent</option>
              <option value="relevant">Most relevant</option>
              <option value="discovered">Recently discovered</option>
              <option value="company">Company name</option>
            </Select>
          </div>
        </div>

        {more && (
          <div className="rise mt-3 grid gap-4 rounded-lg bg-raised p-4 md:grid-cols-[repeat(3,minmax(0,1fr))]">
            <div className="flex flex-col gap-2">
              <Select label="Experience level" value={f.level} onChange={(e) => set({ level: e.target.value })}>
                <option value="">Any experience level</option>
                {Object.entries(LEVEL_LABEL).filter(([k]) => k !== "senior").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                <option value="unknown">Not stated</option>
              </Select>
              <Select label="Employment type" value={f.employment} onChange={(e) => set({ employment: e.target.value })}>
                <option value="">Any employment type</option>
                {Object.entries(EMPLOYMENT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                <option value="unknown">Not stated</option>
              </Select>
              <Select label="Source" value={f.source} onChange={(e) => set({ source: e.target.value })}>
                <option value="">All sources</option>
                {sources.map(([s, n]) => <option key={s} value={s}>{labelOf(s)} ({n})</option>)}
              </Select>
            </div>
            <div className="flex flex-col gap-3 text-[13px]">
              <label className="flex flex-col gap-1">
                <span className="text-muted">Minimum relevance <span className="num text-ink">{f.minScore}</span></span>
                <input type="range" min={0} max={90} step={5} value={f.minScore} onChange={(e) => set({ minScore: Number(e.target.value) })} className="accent-[var(--accent)]" />
              </label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={f.directOnly} onChange={(e) => set({ directOnly: e.target.checked })} className="accent-[var(--accent)]" />Employer careers page only</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={f.includeInactive} onChange={(e) => set({ includeInactive: e.target.checked })} className="accent-[var(--accent)]" />Include confirmed closed listings</label>
            </div>
            <div>
              <div className="text-[13px] text-muted">Skills (all selected must appear)</div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {skills.map(([s, n]) => {
                  const on = f.skills.includes(s);
                  return (
                    <button key={s} aria-pressed={on} onClick={() => set({ skills: on ? f.skills.filter((x) => x !== s) : [...f.skills, s] })}
                      className={cx("h-6 rounded border px-1.5 text-[12px] transition-colors", on ? "border-accent bg-accent-soft text-accent-ink" : "border-control bg-sheet text-muted hover:text-ink")}>
                      {s} <span className="num text-faint">{n}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            {activeFilters > 0 && (
              <button onClick={() => setF({ ...DEFAULT_FILTERS, window: f.window, sort: f.sort })} className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink md:col-span-3">
                <X size={14} /> Clear filters
              </button>
            )}
          </div>
        )}

        {data.loading ? (
          <ul aria-busy="true" className="mt-2">
            {[0, 1, 2].map((i) => (
              <li key={i} className="flex items-start justify-between border-b border-rule py-4">
                <div className="flex flex-col gap-2"><Bar w={280} h={16} /><Bar w={160} /><Bar w={220} /></div>
                <Bar w={44} h={18} />
              </li>
            ))}
          </ul>
        ) : shown.length ? (
          <ul className="mt-1">{shown.map((j, i) => <JobRow key={j.id} job={j} api={api} index={i} />)}</ul>
        ) : (
          <div className="mt-4 rounded-lg border border-dashed border-control px-4 py-5 text-[14px] text-ink">
            {tab === "unknown"
              ? "Every listing in the current filters has a confirmed posting date."
              : <>No jobs match{q ? <> “{q}”</> : null} in the last {WINDOWS.find((w) => w.hours === f.window)?.label}.</>}
            <div className="mt-2 flex flex-wrap gap-2">
              {tab === "confirmed" && wider && <Button onClick={() => set({ window: wider.hours })}>Widen to {wider.label}</Button>}
              {activeFilters > 0 && <Button variant="quiet" onClick={() => setF({ ...DEFAULT_FILTERS, window: f.window })}>Clear filters</Button>}
              <a className="inline-flex h-8 items-center px-1 text-[13px] text-accent-ink hover:underline" href={WORKFLOW_URL} target="_blank" rel="noopener noreferrer">
                Run a new sync on GitHub Actions
              </a>
            </div>
          </div>
        )}
        {!data.loading && tab === "confirmed" && !shown.length && earlier.length > 0 && (
          <div className="mt-8">
            <h2 className="text-[16px] font-semibold text-ink">Most recent confirmed postings</h2>
            <p className="mt-0.5 text-[13px] text-muted">Posted before this window, still within the 30-day history.</p>
            <ul className="mt-1">{earlier.map((j, i) => <JobRow key={j.id} job={j} api={api} index={i} />)}</ul>
          </div>
        )}
      </section>
    </div>
  );
}

function StaleNotice({ meta }: { meta: Metadata }) {
  const age = hoursSince(meta.last_successful_sync);
  if (meta.sync_status === "failed")
    return <Notice tone="neg">The last sync at {formatStamp(meta.last_attempted_sync)} failed for every source. Showing data from {formatStamp(meta.last_successful_sync)}.</Notice>;
  if (age !== null && age * HOUR > 14 * HOUR)
    return <Notice>This dataset is {Math.round(age)} hours old; scheduled syncs may be paused. You can start one from GitHub Actions.</Notice>;
  if (meta.source_errors.some((e) => meta.sources[e.source]?.status === "error"))
    return <Notice>Some sources failed in the last sync; their earlier listings are kept. See Sources for details.</Notice>;
  return null;
}
