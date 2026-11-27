import { Download, ExternalLink, FileJson } from "lucide-react";
import type { AppStatus, Job } from "../types";
import type { LocalApi } from "../lib/store";
import { STATUS_LABEL } from "../lib/store";
import type { DataState } from "../lib/data";
import { exportCsv, exportJson } from "../lib/export";
import { formatDay, formatStamp, formatTime, nextRun, relativeShort } from "../lib/time";
import { JobRow, StatusSelect } from "../components/JobRow";
import { Button, Pill } from "../components/ui";

const WORKFLOW_URL = "https://github.com/jervilangelo/oplanulap/actions/workflows/sync-deploy.yml";

function Title({ title, sub, children }: { title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-[24px] leading-8 font-semibold tracking-[-0.01em] text-ink">{title}</h1>
        <p className="mt-1 text-[14px] text-muted">{sub}</p>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-dashed border-control px-4 py-5 text-[14px] text-ink">{children}</div>;
}

export function SavedScreen({ data, api }: { data: DataState; api: LocalApi }) {
  const live = new Map((data.jobs?.jobs ?? []).map((j) => [j.id, j]));
  const entries = Object.entries(api.state.saved).sort((a, b) => b[1].savedAt.localeCompare(a[1].savedAt));
  const gone = entries.filter(([id]) => data.jobs && !live.has(id)).length;
  return (
    <div className="flex flex-col gap-5">
      <Title title="Saved jobs" sub={entries.length
        ? `${entries.length} saved on this device${gone ? `, ${gone} no longer in the published dataset` : ""}.`
        : "Bookmarks are kept in this browser only."} />
      {entries.length ? (
        <ul className="border-t border-line">
          {entries.map(([id, s], i) => <JobRow key={id} job={live.get(id) ?? s.job} api={api} stale={Boolean(data.jobs) && !live.has(id)} index={i} />)}
        </ul>
      ) : (
        <Empty>Nothing saved yet. Use the bookmark on any job to keep it here, even after it leaves the 72-hour list.</Empty>
      )}
    </div>
  );
}

export function ApplicationsScreen({ data, api }: { data: DataState; api: LocalApi }) {
  const live = new Map((data.jobs?.jobs ?? []).map((j) => [j.id, j]));
  const rows = Object.entries(api.state.tracker).sort((a, b) => b[1].updatedAt.localeCompare(a[1].updatedAt));
  const counts = rows.reduce<Record<string, number>>((m, [, t]) => ({ ...m, [t.status]: (m[t.status] ?? 0) + 1 }), {});
  const hasAny = rows.length > 0 || Object.keys(api.state.saved).length > 0;
  return (
    <div className="flex flex-col gap-5">
      <Title
        title="Applications"
        sub={rows.length
          ? (Object.keys(STATUS_LABEL) as AppStatus[]).filter((k) => counts[k]).map((k) => `${counts[k]} ${STATUS_LABEL[k].toLowerCase()}`).join(" · ")
          : "Track each application by hand. Nothing is submitted for you, and nothing leaves this browser."}
      >
        <Button onClick={() => exportCsv(api.state)} disabled={!hasAny} icon={<Download size={14} />}>Export CSV</Button>
        <Button onClick={() => exportJson(api.state)} disabled={!hasAny} icon={<FileJson size={14} />}>Export JSON</Button>
      </Title>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[14px]">
            <thead>
              <tr className="text-[12px] text-muted">
                <th className="pb-2 font-normal">Role</th>
                <th className="pb-2 font-normal">Status</th>
                <th className="pb-2 font-normal">Applied on</th>
                <th className="pb-2 font-normal">Notes</th>
                <th className="pb-2 text-right font-normal">Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([id, t]) => {
                const job = (live.get(id) as Job | undefined) ?? t.job;
                return (
                  <tr key={id} className="border-t border-rule align-top">
                    <td className="py-3 pr-4">
                      <a href={job.apply_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 font-medium text-ink hover:text-accent-ink">
                        {job.title} <ExternalLink size={12} className="text-faint" />
                      </a>
                      <div className="text-[13px] text-muted">{job.company}{job.location ? ` · ${job.location}` : ""}</div>
                    </td>
                    <td className="py-3 pr-4"><StatusSelect job={job} api={api} /></td>
                    <td className="py-3 pr-4">
                      <input type="date" aria-label={`Applied on for ${job.title}`} value={t.appliedOn ?? ""}
                        onChange={(e) => api.track(job, { appliedOn: e.target.value || null })}
                        className="num h-8 rounded-md border border-control bg-sheet px-2 text-[13px]" />
                    </td>
                    <td className="py-3 pr-4">
                      <textarea aria-label={`Notes for ${job.title}`} defaultValue={t.notes} rows={1}
                        onBlur={(e) => e.target.value !== t.notes && api.track(job, { notes: e.target.value })}
                        placeholder="Add a note" className="w-full min-w-[200px] resize-y rounded-md border border-control bg-sheet px-2 py-1.5 text-[13px] placeholder:text-faint" />
                    </td>
                    <td className="num py-3 text-right text-[13px] whitespace-nowrap text-muted">{formatDay(t.updatedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No applications tracked yet. Set a status on any job (Interested, Applied, Interview scheduled…) and it appears here with its dates and notes.</Empty>
      )}
    </div>
  );
}

const STATUS_TONE = { ok: "pos", partial: "warn", error: "neg", skipped: "neutral", disabled: "neutral" } as const;
const STATUS_TEXT = { ok: "Synced", partial: "Partial", error: "Failed", skipped: "Skipped", disabled: "Off" } as const;
const CREDIT: Record<string, string> = {
  jobicy: "https://jobicy.com", remotive: "https://remotive.com", himalayas: "https://himalayas.app",
  amazon_jobs: "https://www.amazon.jobs", greenhouse: "https://www.greenhouse.com", lever: "https://www.lever.co",
  ashby: "https://www.ashbyhq.com", smartrecruiters: "https://www.smartrecruiters.com", jsearch: "https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch",
};

export function SourcesScreen({ data }: { data: DataState }) {
  const meta = data.meta;
  const next = meta ? nextRun(meta.schedule_utc_cron) : null;
  const entries = meta ? Object.entries(meta.sources) : [];
  const rejected = meta ? Object.values(meta.filter_rejections).reduce((a, b) => a + b, 0) : 0;
  return (
    <div className="flex flex-col gap-5">
      <Title
        title="Sources"
        sub={meta ? `Last sync ${formatStamp(meta.last_attempted_sync)} (${meta.sync_status}). Next scheduled run about ${next ? formatTime(next.toISOString()) : "—"} Manila time.` : "Loading sync details…"}
      >
        <a href={WORKFLOW_URL} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-control bg-sheet px-3 text-[13px] font-medium text-ink hover:bg-raised">
          Run sync on GitHub <ExternalLink size={14} />
        </a>
      </Title>

      {meta && (
        <p className="max-w-[760px] text-[14px] leading-[22px] text-ink">
          The last run retrieved <span className="num font-medium">{meta.total_retrieved.toLocaleString()}</span> postings,
          kept <span className="num font-medium">{meta.total_filtered ?? 0}</span> relevant junior cloud roles in the Philippines or open to it,
          and set aside <span className="num font-medium">{rejected.toLocaleString()}</span> (wrong role, senior title or experience, or location).
          {" "}<span className="num font-medium">{meta.duplicate_count ?? 0}</span> cross-source duplicates were merged;{" "}
          <span className="num font-medium">{meta.total_published ?? 0}</span> listings are published, kept for up to 30 days.
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-[14px]">
          <thead>
            <tr className="text-[12px] text-muted">
              <th className="pb-2 font-normal">Source</th>
              <th className="pb-2 font-normal">Status</th>
              <th className="pb-2 text-right font-normal">Retrieved</th>
              <th className="pb-2 text-right font-normal">Active listings</th>
              <th className="pb-2 text-right font-normal">Last success</th>
              <th className="pb-2 pl-6 font-normal">Notes</th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([key, s]) => (
              <tr key={key} className="border-t border-rule align-top">
                <td className="py-3 pr-4">
                  <a href={CREDIT[key]} target="_blank" rel="noopener noreferrer" className="font-medium text-ink hover:text-accent-ink">{s.label}</a>
                </td>
                <td className="py-3 pr-4"><Pill tone={STATUS_TONE[s.status]}>{STATUS_TEXT[s.status]}</Pill></td>
                <td className="num py-3 pr-4 text-right text-ink">{s.enabled ? s.retrieved.toLocaleString() : <span className="text-faint">—</span>}</td>
                <td className="num py-3 pr-4 text-right text-ink">{s.enabled ? s.kept : <span className="text-faint">—</span>}</td>
                <td className="num py-3 text-right text-[13px] whitespace-nowrap text-muted">{s.last_success ? relativeShort(s.last_success) : "—"}</td>
                <td className="py-3 pl-6 text-[13px] text-muted">
                  {s.message ?? (s.status === "disabled" ? "Turned off in config.yaml" : s.warnings.length ? `${s.warnings.length} board${s.warnings.length === 1 ? "" : "s"} failed: ${s.warnings.slice(0, 3).join(", ")}` : `${(s.duration_ms / 1000).toFixed(1)} s`)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-6 text-[14px] leading-[22px] md:grid-cols-2">
        <div>
          <h2 className="text-[16px] font-semibold text-ink">How dates are handled</h2>
          <p className="mt-1 text-ink">
            Each listing keeps four separate dates: the original posting date from the source, its last update,
            when OplanUlap first discovered it and when it was last verified. A discovery date is never used as a posting date.
            Listings whose source gives no reliable posting date stay out of the 72-hour results and appear under
            “Recently discovered, date unknown”. Amazon gives a calendar date only, so those show the day without a time.
          </p>
        </div>
        <div>
          <h2 className="text-[16px] font-semibold text-ink">Listing status</h2>
          <p className="mt-1 text-ink">
            Active listings were present in the latest sync. When an employer's own job board no longer lists a job,
            it is marked closed. Job boards that only publish recent jobs (Jobicy, Remotive) can drop a listing
            without it being filled, so those are marked “not seen in latest sync” instead. Remote listings come from
            Jobicy and Remotive, credited and linked as their terms require.
          </p>
        </div>
      </div>
    </div>
  );
}
