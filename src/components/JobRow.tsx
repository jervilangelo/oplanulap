import { useState } from "react";
import { Bookmark, BookmarkCheck, ChevronDown, ExternalLink } from "lucide-react";
import type { AppStatus, Job, JobSnapshot } from "../types";
import type { LocalApi } from "../lib/store";
import { STATUS_LABEL } from "../lib/store";
import { ARRANGEMENT_LABEL, EMPLOYMENT_LABEL, LEVEL_LABEL } from "../lib/filters";
import { formatDay, formatStamp, postedAgo } from "../lib/time";
import { LinkButton, Pill, Select, cx } from "./ui";

const FACTOR_LABEL: Record<string, string> = {
  title: "Title", entry_level: "Entry level", skills: "Skills", recency: "Recency", direct_application: "Direct apply",
};

function isFull(j: Job | JobSnapshot): j is Job {
  return "relevance_breakdown" in j;
}

export function Score({ value }: { value: number }) {
  return (
    <div className="w-11 flex-none text-right" title="Relevance to junior cloud roles, not a hiring probability">
      <div className="num text-[15px] leading-5 font-medium text-ink">{value}</div>
      <div className="mt-1 h-0.5 w-full bg-rule">
        <div className="h-0.5 bg-accent" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

export function StatusSelect({ job, api, compact }: { job: Job | JobSnapshot; api: LocalApi; compact?: boolean }) {
  const status = api.state.tracker[job.id]?.status ?? "not_applied";
  return (
    <Select
      label={`Application status for ${job.title}`}
      value={status}
      onChange={(e) => api.track(job, { status: e.target.value as AppStatus })}
      className={compact ? "w-[132px]" : "w-[172px]"}
    >
      {Object.entries(STATUS_LABEL).map(([k, v]) => (
        <option key={k} value={k}>{v}</option>
      ))}
    </Select>
  );
}

export function JobRow({ job, api, stale, index = 0 }: { job: Job | JobSnapshot; api: LocalApi; stale?: boolean; index?: number }) {
  const [open, setOpen] = useState(false);
  const saved = Boolean(api.state.saved[job.id]);
  const entry = api.state.tracker[job.id];
  const full = isFull(job) ? job : null;
  const meta = [
    job.location,
    job.work_arrangement && !(job.location ?? "").toLowerCase().includes(job.work_arrangement) && ARRANGEMENT_LABEL[job.work_arrangement],
    job.employment_type && EMPLOYMENT_LABEL[job.employment_type],
    job.experience_level && LEVEL_LABEL[job.experience_level],
  ].filter(Boolean) as string[];

  return (
    <li id={`job-${job.id}`} className="rise border-b border-rule last:border-b-0" style={{ animationDelay: `${Math.min(index, 12) * 30}ms` }}>
      <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-3 py-4 md:grid-cols-[1fr_auto_auto]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <button
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className="group inline-flex min-w-0 items-baseline gap-1 text-left text-[15px] leading-6 font-semibold text-ink hover:text-accent-ink"
            >
              <span className="break-words">{job.title}</span>
              <ChevronDown size={14} className={cx("flex-none translate-y-0.5 text-faint transition-transform", open && "rotate-180")} />
            </button>
            {full?.listing_status === "closed" && <Pill tone="neg">Closed</Pill>}
            {full?.listing_status === "unverified" && <Pill tone="warn">Not seen in latest sync</Pill>}
            {stale && <Pill tone="warn">No longer in the dataset</Pill>}
          </div>
          <div className="mt-0.5 text-[14px] text-ink">{job.company}</div>
          <div className="mt-0.5 flex flex-wrap gap-x-2 text-[13px] text-muted">
            {meta.map((m, i) => (
              <span key={i} className="whitespace-nowrap">{i > 0 && <span className="mr-2 text-control">·</span>}{m}</span>
            ))}
          </div>
          {job.skills.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {job.skills.slice(0, 7).map((s) => (
                <span key={s} className="rounded bg-raised px-1.5 py-0.5 text-[12px] leading-4 text-muted">{s}</span>
              ))}
              {job.skills.length > 7 && <span className="px-1 text-[12px] leading-5 text-faint">+{job.skills.length - 7}</span>}
            </div>
          )}
        </div>

        <div className="flex items-start gap-4 text-right">
          <div className="hidden w-28 sm:block">
            <div className="text-[13px] text-ink">{postedAgo(job.posted_at, job.posted_at_precision)}</div>
            <div className="text-[13px] text-faint">{job.posted_at ? `Posted ${formatDay(job.posted_at)}` : "Posting date unknown"}</div>
          </div>
          <Score value={job.relevance_score} />
        </div>

        <div className="col-span-2 flex flex-wrap items-center gap-2 md:col-span-1 md:flex-nowrap md:justify-end md:self-start">
          <span className="mr-auto text-[13px] text-faint sm:hidden">{postedAgo(job.posted_at, job.posted_at_precision)}</span>
          <StatusSelect job={job} api={api} compact />
          <button
            onClick={() => api.toggleSave(job)}
            aria-pressed={saved}
            aria-label={saved ? `Remove ${job.title} from saved` : `Save ${job.title}`}
            className={cx(
              "inline-flex h-8 w-8 flex-none items-center justify-center rounded-md border transition-colors",
              saved ? "border-accent bg-accent-soft text-accent-ink" : "border-control bg-sheet text-muted hover:bg-raised hover:text-ink",
            )}
          >
            {saved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
          </button>
          <LinkButton href={job.apply_url} icon={<ExternalLink size={14} />} primary={job.direct_application}>
            Apply
          </LinkButton>
        </div>
      </div>

      {open && (
        <div className="rise mb-4 grid gap-6 rounded-lg bg-raised p-4 lg:grid-cols-[1.3fr_1fr_1fr]">
          <div className="min-w-0">
            <h3 className="text-[13px] font-semibold text-ink">About the role</h3>
            <p className="mt-1 text-[14px] leading-[22px] text-ink">
              {full?.description ?? "No description excerpt available. Open the posting for full details."}
            </p>
            <p className="mt-2 text-[13px] text-muted">
              {job.direct_application ? "Apply on the employer's careers page via " : "Listed on "}
              <a className="text-accent-ink hover:underline" href={job.source_url} target="_blank" rel="noopener noreferrer nofollow">{job.source_label}</a>
              {full && full.also_listed_on.length > 0 && <> · also on {full.also_listed_on.map((a) => a.source).join(", ")}</>}
              {full?.minimum_experience_years != null && <> · {full.minimum_experience_years}+ yrs stated</>}
            </p>
          </div>
          {full && (
            <div>
              <h3 className="text-[13px] font-semibold text-ink">Why it scored {full.relevance_score}</h3>
              <table className="mt-1 w-full text-[13px]">
                <tbody>
                  {full.relevance_breakdown.map((p) => (
                    <tr key={p.factor} className="align-top">
                      <td className="py-1 pr-2 text-muted">{FACTOR_LABEL[p.factor]}</td>
                      <td className="py-1 pr-2 text-ink">{p.reason}</td>
                      <td className="num py-1 text-right whitespace-nowrap text-ink">{p.points}<span className="text-faint">/{p.max}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div>
            <h3 className="text-[13px] font-semibold text-ink">Dates (Manila time)</h3>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
              <dt className="text-muted">Original posting</dt>
              <dd className="num text-right text-ink">{job.posted_at ? (job.posted_at_precision === "day" ? formatDay(job.posted_at) : formatStamp(job.posted_at)) : "Unknown"}</dd>
              {full && <>
                <dt className="text-muted">Last updated</dt><dd className="num text-right text-ink">{formatStamp(full.updated_at)}</dd>
                <dt className="text-muted">First discovered</dt><dd className="num text-right text-ink">{formatStamp(full.discovered_at)}</dd>
                <dt className="text-muted">Last verified</dt><dd className="num text-right text-ink">{formatStamp(full.last_verified_at)}</dd>
              </>}
            </dl>
            <label className="mt-3 block text-[13px] font-semibold text-ink" htmlFor={`notes-${job.id}`}>Your notes</label>
            <textarea
              id={`notes-${job.id}`}
              defaultValue={entry?.notes ?? ""}
              onBlur={(e) => e.target.value !== (entry?.notes ?? "") && api.track(job, { notes: e.target.value })}
              rows={2}
              placeholder="Recruiter, referral, follow-up date"
              className="mt-1 w-full resize-y rounded-md border border-control bg-sheet px-2 py-1.5 text-[13px] placeholder:text-faint"
            />
          </div>
        </div>
      )}
    </li>
  );
}
