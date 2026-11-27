import { useEffect, useRef, useState } from "react";
import { Bookmark, ClipboardList, FolderGit2, Menu, Moon, Radio, Search, Sun, X, Briefcase } from "lucide-react";
import { useDataset } from "./lib/data";
import { useLocalState } from "./lib/store";
import { inWindow } from "./lib/filters";
import { formatTime, nextRun, relativeShort } from "./lib/time";
import { JobsScreen } from "./screens/JobsScreen";
import { ApplicationsScreen, SavedScreen, SourcesScreen } from "./screens/OtherScreens";
import { Logo, cx } from "./components/ui";

type Route = "jobs" | "saved" | "applications" | "sources";
const ROUTES: Route[] = ["jobs", "saved", "applications", "sources"];
const REPO = "https://github.com/jervilangelo/oplanulap";

function useRoute(): [Route, (r: Route) => void] {
  const read = () => {
    const r = location.hash.replace(/^#\/?/, "") as Route;
    return ROUTES.includes(r) ? r : "jobs";
  };
  const [route, setRoute] = useState<Route>(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return [route, (r) => { location.hash = `/${r}`; }];
}

function useTheme(): [string, () => void] {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || "light");
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "dark" ? "#0b0c0e" : "#eef2f7");
    localStorage.setItem("oplanulap.theme", JSON.stringify(next));
    setTheme(next);
  };
  return [theme, toggle];
}

export default function App() {
  const data = useDataset();
  const api = useLocalState();
  const [route, go] = useRoute();
  const [theme, toggleTheme] = useTheme();
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) {
        e.preventDefault();
        if (route !== "jobs") go("jobs");
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [route]);

  useEffect(() => setMenu(false), [route]);

  const jobs = data.jobs?.jobs ?? [];
  const recent = jobs.filter((j) => j.listing_status !== "closed" && inWindow(j, 72)).length;
  const nav = [
    { id: "jobs" as Route, label: "Find jobs", icon: Briefcase, count: recent },
    { id: "saved" as Route, label: "Saved", icon: Bookmark, count: Object.keys(api.state.saved).length },
    { id: "applications" as Route, label: "Applications", icon: ClipboardList, count: Object.keys(api.state.tracker).length },
    { id: "sources" as Route, label: "Sources", icon: Radio, count: null },
  ];
  const meta = data.meta;
  const next = meta ? nextRun(meta.schedule_utc_cron) : null;
  const failing = meta ? Object.values(meta.sources).filter((s) => s.status === "error").length : 0;

  const navList = (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {nav.map(({ id, label, icon: Icon, count }) => (
        <a
          key={id}
          href={`#/${id}`}
          aria-current={route === id ? "page" : undefined}
          className={cx(
            "flex h-[34px] items-center gap-2.5 rounded-lg px-2.5 text-[14px] transition-colors",
            route === id ? "bg-active font-medium text-ink" : "text-muted hover:bg-active/60 hover:text-ink",
          )}
        >
          <Icon size={16} strokeWidth={1.6} className="flex-none" />
          <span className="flex-1">{label}</span>
          {count ? <span className="num text-[12px] text-faint">{count}</span> : null}
        </a>
      ))}
    </nav>
  );

  const syncBlock = (
    <div className="text-[12px] leading-[18px] text-muted">
      <div className="flex items-center gap-1.5 text-ink">
        <span className={cx("h-1.5 w-1.5 flex-none rounded-full", !meta ? "bg-control" : meta.sync_status === "failed" ? "bg-[var(--neg-ink)]" : failing ? "bg-[var(--warn-ink)]" : "bg-[var(--pos-ink)]")} />
        {meta ? `Synced ${relativeShort(meta.last_successful_sync)}` : "Loading…"}
      </div>
      {meta && <div>Next run about {next ? formatTime(next.toISOString()) : "—"}</div>}
      {failing > 0 && <a href="#/sources" className="text-warn-ink hover:underline">{failing} source{failing > 1 ? "s" : ""} failed</a>}
    </div>
  );

  return (
    <div className="flex min-h-full flex-col lg:grid lg:h-screen lg:grid-cols-[228px_1fr] lg:grid-rows-[48px_1fr]">
      {/* Sidebar: on the frame tint, no rule against the top bar */}
      <aside className="hidden lg:row-span-2 lg:flex lg:flex-col lg:gap-6 lg:px-3 lg:pt-3 lg:pb-4">
        <a href="#/jobs" className="flex items-center gap-2.5 px-2 py-1">
          <Logo size={26} />
          <span>
            <span className="block text-[15px] leading-5 font-semibold tracking-[-0.01em] text-ink">OplanUlap</span>
            <span className="block text-[12px] leading-4 text-faint">Your next step into the cloud</span>
          </span>
        </a>
        {navList}
        <div className="mt-auto flex flex-col gap-3 px-2">
          {syncBlock}
          <a href={REPO} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink">
            <FolderGit2 size={14} /> Source on GitHub
          </a>
        </div>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-20 flex h-12 flex-none items-center gap-3 bg-frame px-3 lg:static lg:px-2 lg:pr-4">
        <button className="inline-flex h-9 w-9 items-center justify-center rounded-md text-ink hover:bg-active lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu">
          <Menu size={18} />
        </button>
        <a href="#/jobs" className="flex items-center gap-2 lg:hidden" aria-label="OplanUlap home">
          <Logo size={22} /><span className="text-[15px] font-semibold">OplanUlap</span>
        </a>
        <label className="relative mx-auto hidden w-full max-w-[520px] md:block">
          <span className="sr-only">Search jobs</span>
          <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-faint" />
          <input
            ref={searchRef}
            value={q}
            onChange={(e) => { setQ(e.target.value); if (route !== "jobs") go("jobs"); }}
            placeholder="Search title, company, skill"
            className="h-8 w-full rounded-md border border-line bg-sheet pr-8 pl-8 text-[13px] placeholder:text-faint"
          />
          {q ? (
            <button onClick={() => setQ("")} aria-label="Clear search" className="absolute top-1/2 right-2 -translate-y-1/2 text-faint hover:text-ink"><X size={14} /></button>
          ) : (
            <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-line px-1 text-[11px] text-faint">/</kbd>
          )}
        </label>
        <button onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="ml-auto inline-flex h-8 w-8 flex-none items-center justify-center rounded-md text-muted hover:bg-active hover:text-ink md:ml-0">
          {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </header>

      {/* Phone search */}
      <div className="px-3 pb-2 md:hidden">
        <label className="relative block">
          <span className="sr-only">Search jobs</span>
          <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-faint" />
          <input value={q} onChange={(e) => { setQ(e.target.value); if (route !== "jobs") go("jobs"); }} placeholder="Search title, company, skill"
            className="h-10 w-full rounded-md border border-line bg-sheet pr-3 pl-8 text-[14px] placeholder:text-faint" />
        </label>
      </div>

      {/* The sheet */}
      <main className="flex-1 rounded-t-2xl border border-line bg-sheet lg:mr-2 lg:mb-2 lg:min-h-0 lg:overflow-y-auto lg:rounded-2xl">
        <div className="mx-auto max-w-[1240px] px-4 py-5 sm:px-6 lg:py-6">
          {route === "jobs" && <JobsScreen data={data} api={api} q={q} />}
          {route === "saved" && <SavedScreen data={data} api={api} />}
          {route === "applications" && <ApplicationsScreen data={data} api={api} />}
          {route === "sources" && <SourcesScreen data={data} />}
          <footer className="mt-12 flex flex-wrap gap-x-4 gap-y-1 border-t border-rule pt-4 text-[12px] text-faint">
            <span>OplanUlap lists public postings from employer job boards, Jobicy and Remotive. Apply on the original posting.</span>
            <span>Times in Asia/Manila. Scores rank fit with junior cloud roles, not your chance of being hired.</span>
          </footer>
        </div>
      </main>

      {/* Phone menu sheet */}
      {menu && (
        <div className="fixed inset-0 z-40 flex flex-col bg-frame p-3 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="flex h-10 items-center justify-between">
            <span className="flex items-center gap-2"><Logo size={22} /><span className="text-[15px] font-semibold">OplanUlap</span></span>
            <button className="inline-flex h-10 w-10 items-center justify-center rounded-md hover:bg-active" onClick={() => setMenu(false)} aria-label="Close menu"><X size={18} /></button>
          </div>
          <div className="mt-4 [&_a]:h-11">{navList}</div>
          <div className="mt-6 px-2">{syncBlock}</div>
        </div>
      )}
    </div>
  );
}
