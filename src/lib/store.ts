import { useCallback, useEffect, useState } from "react";
import type { AppStatus, Job, JobSnapshot, TrackerEntry } from "../types";

const KEY = "oplanulap.v1";

export interface LocalState {
  saved: Record<string, { savedAt: string; job: JobSnapshot }>;
  tracker: Record<string, TrackerEntry & { job: JobSnapshot }>;
}

const EMPTY: LocalState = { saved: {}, tracker: {} };

function read(): LocalState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    if (raw && typeof raw === "object") return { saved: raw.saved || {}, tracker: raw.tracker || {} };
  } catch {
    /* corrupted storage falls back to empty */
  }
  return EMPTY;
}

export function snapshot(j: Job | JobSnapshot): JobSnapshot {
  return {
    id: j.id, title: j.title, company: j.company, location: j.location, work_arrangement: j.work_arrangement,
    employment_type: j.employment_type, experience_level: j.experience_level, posted_at: j.posted_at,
    posted_at_precision: j.posted_at_precision, apply_url: j.apply_url, source_label: j.source_label,
    source_url: j.source_url, direct_application: j.direct_application, relevance_score: j.relevance_score,
    skills: j.skills.slice(0, 8),
  };
}

export const STATUS_LABEL: Record<AppStatus, string> = {
  not_applied: "Not applied",
  interested: "Interested",
  applied: "Applied",
  interview: "Interview scheduled",
  assessment: "Assessment",
  offer: "Offer received",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export function useLocalState() {
  const [state, setState] = useState<LocalState>(read);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => e.key === KEY && setState(read());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const commit = useCallback((fn: (s: LocalState) => LocalState) => {
    setState((prev) => {
      const next = fn(prev);
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* storage full or blocked: keep in memory */
      }
      return next;
    });
  }, []);

  const toggleSave = useCallback((job: Job | JobSnapshot) => {
    commit((s) => {
      const saved = { ...s.saved };
      if (saved[job.id]) delete saved[job.id];
      else saved[job.id] = { savedAt: new Date().toISOString(), job: snapshot(job) };
      return { ...s, saved };
    });
  }, [commit]);

  const track = useCallback((job: Job | JobSnapshot, patch: Partial<TrackerEntry>) => {
    commit((s) => {
      const prev = s.tracker[job.id];
      const defaults: TrackerEntry = { status: "not_applied", notes: "", appliedOn: null, updatedAt: "" };
      const entry = { ...defaults, ...prev, ...patch, updatedAt: new Date().toISOString(), job: snapshot(prev?.job || job) };
      if (patch.status === "applied" && !entry.appliedOn) entry.appliedOn = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
      const tracker = { ...s.tracker };
      if (entry.status === "not_applied" && !entry.notes && !entry.appliedOn) delete tracker[job.id];
      else tracker[job.id] = entry;
      return { ...s, tracker };
    });
  }, [commit]);

  return { state, toggleSave, track };
}

export type LocalApi = ReturnType<typeof useLocalState>;
