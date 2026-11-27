import type { LocalState } from "./store";
import { STATUS_LABEL } from "./store";

function download(name: string, type: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function rows(state: LocalState) {
  const ids = new Set([...Object.keys(state.saved), ...Object.keys(state.tracker)]);
  return [...ids].map((id) => {
    const t = state.tracker[id];
    const s = state.saved[id];
    const job = t?.job ?? s!.job;
    return {
      id,
      title: job.title,
      company: job.company,
      location: job.location ?? "",
      posted_at: job.posted_at ?? "",
      apply_url: job.apply_url,
      source: job.source_label,
      saved: s ? "yes" : "no",
      saved_at: s?.savedAt ?? "",
      status: STATUS_LABEL[t?.status ?? "not_applied"],
      applied_on: t?.appliedOn ?? "",
      notes: t?.notes ?? "",
      updated_at: t?.updatedAt ?? "",
    };
  });
}

function csvCell(v: string) {
  // Neutralise spreadsheet formula injection and quote everything.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportCsv(state: LocalState) {
  const data = rows(state);
  const head = Object.keys(data[0] ?? { id: "" });
  const body = [head.join(","), ...data.map((r) => head.map((k) => csvCell(String(r[k as keyof typeof r]))).join(","))].join("\r\n");
  download(`oplanulap-applications-${new Date().toISOString().slice(0, 10)}.csv`, "text/csv;charset=utf-8", "﻿" + body);
}

export function exportJson(state: LocalState) {
  download(`oplanulap-applications-${new Date().toISOString().slice(0, 10)}.json`, "application/json",
    JSON.stringify({ exported_at: new Date().toISOString(), entries: rows(state) }, null, 2));
}
