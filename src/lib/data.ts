import { useCallback, useEffect, useRef, useState } from "react";
import type { JobsDoc, Metadata } from "../types";

const BASE = import.meta.env.BASE_URL;

async function getJson<T>(path: string): Promise<T> {
  // A query stamp plus no-store bypasses GitHub Pages' 10-minute CDN cache and the browser cache.
  const res = await fetch(`${BASE}data/${path}?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`${path} returned HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export interface DataState {
  jobs: JobsDoc | null;
  meta: Metadata | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  checkedAt: string | null;
  lastChange: { added: number; unchanged: boolean } | null;
}

export function useDataset() {
  const [s, set] = useState<DataState>({
    jobs: null, meta: null, loading: true, refreshing: false, error: null, checkedAt: null, lastChange: null,
  });
  const prevIds = useRef<Set<string> | null>(null);

  const load = useCallback(async (manual: boolean) => {
    set((p) => ({ ...p, refreshing: manual, loading: !p.jobs, error: null }));
    try {
      const [jobs, meta] = await Promise.all([getJson<JobsDoc>("jobs.json"), getJson<Metadata>("metadata.json")]);
      if (!Array.isArray(jobs?.jobs)) throw new Error("jobs.json has an unexpected shape");
      const ids = new Set(jobs.jobs.map((j) => j.id));
      let lastChange = null;
      if (manual && prevIds.current) {
        const added = [...ids].filter((id) => !prevIds.current!.has(id)).length;
        lastChange = { added, unchanged: added === 0 && ids.size === prevIds.current.size };
      }
      prevIds.current = ids;
      set({ jobs, meta, loading: false, refreshing: false, error: null, checkedAt: new Date().toISOString(), lastChange });
    } catch (e) {
      // Keep whatever is already on screen; report the failure inline.
      set((p) => ({ ...p, loading: false, refreshing: false, error: e instanceof Error ? e.message : String(e) }));
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  return { ...s, refresh: () => load(true) };
}
