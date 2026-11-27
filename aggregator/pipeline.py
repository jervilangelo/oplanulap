"""OplanUlap aggregation pipeline.

fetch (adapters) -> normalise -> filter -> score -> merge with history -> de-duplicate -> JSON.
Run with ``python -m aggregator`` from the repository root.
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
import time
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

import yaml

from . import net
from .rules import Rules
from .sources import ADAPTERS, LABELS
from .sources.base import SourceSkipped
from .text import clean_line, excerpt, iso, norm_key, parse_dt, safe_url

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "public" / "data"
SCHEDULE = ["7 22 * * *", "7 4 * * *", "7 10 * * *"]  # 06:07, 12:07, 18:07 Asia/Manila
SCHEMA_VERSION = 1


def log(msg):
    print(msg, file=sys.stderr, flush=True)


def load_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def write_json(path: Path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, path)


def job_id(source: str, source_id: str) -> str:
    return hashlib.sha1(f"{source}:{source_id}".encode("utf-8")).hexdigest()[:16]


def normalise(rules: Rules, cfg: dict, source: str, r: dict, now: datetime, reasons: Counter):
    title = clean_line(r.get("title"))
    company = clean_line(r.get("company"))
    if not title or not company or not r.get("source_id"):
        reasons["missing_fields"] += 1
        return None
    tier = rules.title_tier(title)
    if tier is None:
        reasons["title_not_relevant"] += 1
        return None
    if rules.is_senior_title(title) and not rules.is_entry_title(title):
        reasons["senior_title"] += 1
        return None
    location = clean_line(r.get("location"))
    ok, tags, country = rules.location(location, r.get("work_arrangement"))
    if not ok:
        reasons["location_not_ph"] += 1
        return None
    apply_url = safe_url(r.get("apply_url"))
    if not apply_url:
        reasons["no_valid_apply_url"] += 1
        return None

    if source == "smartrecruiters":
        from .sources import smartrecruiters
        smartrecruiters.enrich(net_session, r)
    text = r.get("description") or ""
    years = rules.min_years(text)
    if years is not None and years > cfg.get("max_min_experience_years", 5):
        reasons["experience_too_high"] += 1
        return None
    level = rules.experience_level(title, r.get("experience_hint"), years)
    if level == "senior":
        reasons["senior_level"] += 1
        return None
    skills = rules.skills(title + "\n" + text)
    posted = r.get("posted_at")
    if posted and posted > now + timedelta(hours=1):  # a future date is not reliable
        posted = None
    employment = r.get("employment_type") or ("internship" if rules.is_entry_title(title) and "intern" in title.lower() else None)
    score, breakdown = rules.score(tier, level, years, skills, posted, r.get("posted_precision"), r.get("direct_application"), now)
    if score < cfg["scoring"].get("min_score", 0):
        reasons["below_min_score"] += 1
        return None

    return {
        "id": job_id(source, str(r["source_id"])),
        "source_id": str(r["source_id"]),
        "title": title,
        "company": company,
        "location": location or None,
        "location_tags": tags,
        "country": country,
        "work_arrangement": r.get("work_arrangement"),
        "employment_type": employment,
        "experience_level": level,
        "minimum_experience_years": years,
        "description": excerpt(text, cfg.get("description_excerpt_chars", 280)),
        "skills": skills,
        "posted_at": iso(posted),
        "posted_at_precision": r.get("posted_precision") if posted else None,
        "updated_at": iso(r.get("updated_at")),
        "discovered_at": iso(now),
        "last_verified_at": iso(now),
        "source": source,
        "source_label": LABELS[source],
        "source_board": r.get("board"),
        "source_url": safe_url(r.get("source_url")) or apply_url,
        "apply_url": apply_url,
        "direct_application": bool(r.get("direct_application")),
        "relevance_score": score,
        "relevance_breakdown": breakdown,
        "title_tier": tier,
        "listing_status": "active",
        "closed_at": None,
        "also_listed_on": [],
    }


def dedupe_key(j):
    place = "remote" if not j.get("country") else (next((t for t in j["location_tags"] if t not in ("Remote", "Metro Manila")), "ph"))
    return f"{norm_key(j['company'])}|{norm_key(j['title'])}|{place.lower()}"


def rank(j):
    status = {"active": 0, "unverified": 1, "closed": 2}[j["listing_status"]]
    return (status, 0 if j["direct_application"] else 1, 0 if j["posted_at"] else 1, j["last_verified_at"] or "")


def dedupe(jobs):
    """Collapse the same posting seen on several sources; keep the best record."""
    ordered = sorted(jobs, key=lambda j: (rank(j)[0], rank(j)[1], rank(j)[2]))
    kept, by_key, by_url, dups = [], {}, {}, 0
    for j in ordered:
        key, url = dedupe_key(j), j["apply_url"]
        twin = by_key.get(key) or by_url.get(url)
        if twin is not None:
            dups += 1
            entry = {"source": j["source_label"], "url": j["apply_url"]}
            if j["source"] != twin["source"] and entry not in twin["also_listed_on"]:
                twin["also_listed_on"].append(entry)
            continue
        by_key[key] = j
        by_url[url] = j
        kept.append(j)
    return kept, dups


net_session = None


def main() -> int:
    global net_session
    cfg = yaml.safe_load((ROOT / "aggregator" / "config.yaml").read_text(encoding="utf-8"))
    rules = Rules(cfg)
    now = datetime.now(timezone.utc).replace(microsecond=0)
    prev_doc = load_json(DATA / "jobs.json", {"jobs": []})
    prev_meta = load_json(DATA / "metadata.json", {})
    prev = {j["id"]: j for j in prev_doc.get("jobs", [])}
    net_session = net.session()

    results, current, reasons, retrieved_total = {}, [], Counter(), 0
    fetched_boards = {}
    for name, scfg in cfg["sources"].items():
        prev_src = (prev_meta.get("sources") or {}).get(name, {})
        res = {"label": LABELS[name], "enabled": bool(scfg.get("enabled")), "status": "disabled", "retrieved": 0,
               "kept": 0, "duration_ms": 0, "message": None, "warnings": [], "last_success": prev_src.get("last_success")}
        results[name] = res
        if not scfg.get("enabled"):
            continue
        t0 = time.time()
        try:
            raws, warnings = ADAPTERS[name].fetch(net_session, scfg)
            res["status"] = "partial" if warnings else "ok"
            res["warnings"] = warnings[:20]
            res["last_success"] = iso(now)
        except SourceSkipped as exc:
            res["status"], res["message"], raws = "skipped", str(exc), []
        except Exception as exc:  # isolate source failures; never leak URLs or secrets
            res["status"], res["message"], raws = "error", f"{type(exc).__name__}", []
        res["duration_ms"] = int((time.time() - t0) * 1000)
        res["retrieved"] = len(raws)
        retrieved_total += len(raws)
        fetched_boards[name] = {r.get("board") for r in raws}
        for r in raws:
            job = normalise(rules, cfg, name, r, now, reasons)
            if job:
                job["_authoritative"] = r.get("authoritative", False)
                current.append(job)
        log(f"{name:16s} {res['status']:8s} retrieved={res['retrieved']:4d} {res['message'] or ''}")

    succeeded = {n for n, r in results.items() if r["status"] in ("ok", "partial")}
    sync_status = "failed" if not succeeded else "success" if all(
        r["status"] in ("ok", "disabled", "skipped") for r in results.values()) else "partial"

    meta = {
        "schema_version": SCHEMA_VERSION,
        "timezone": cfg.get("timezone", "Asia/Manila"),
        "schedule_utc_cron": SCHEDULE,
        "last_attempted_sync": iso(now),
        "last_successful_sync": iso(now) if succeeded else prev_meta.get("last_successful_sync"),
        "sync_status": sync_status,
        "enabled_sources": [n for n, s in cfg["sources"].items() if s.get("enabled")],
        "sources": results,
        "source_errors": [{"source": n, "message": r["message"]} for n, r in results.items() if r["status"] == "error"]
                         + [{"source": n, "message": w} for n, r in results.items() for w in r["warnings"]],
        "total_retrieved": retrieved_total,
        "filter_rejections": dict(reasons),
    }

    if not succeeded:
        # Keep the last good dataset; only record the failed attempt.
        meta.update({k: prev_meta.get(k) for k in ("total_filtered", "duplicate_count", "total_published", "dataset_freshness")})
        write_json(DATA / "metadata.json", meta)
        log("All sources failed; previous jobs.json kept.")
        return 0

    # ---- merge with history ---------------------------------------------------------------------
    merged = {}
    for j in current:
        old = prev.get(j["id"])
        if old:
            j["discovered_at"] = old.get("discovered_at") or j["discovered_at"]
            if not j["posted_at"] and old.get("posted_at"):
                j["posted_at"], j["posted_at_precision"] = old["posted_at"], old.get("posted_at_precision")
        j.pop("_authoritative", None)
        merged[j["id"]] = j

    authoritative = {n for n in succeeded if n in ("amazon_jobs", "greenhouse", "lever", "ashby", "smartrecruiters")}
    for jid, old in prev.items():
        if jid in merged:
            continue
        src = old.get("source")
        if src in authoritative and old.get("source_board") in fetched_boards.get(src, set()):
            if old["listing_status"] != "closed":
                old["listing_status"], old["closed_at"] = "closed", iso(now)
        elif src in succeeded and old["listing_status"] == "active":
            old["listing_status"] = "unverified"  # aggregator feeds drop jobs without them being closed
        merged[jid] = old

    cutoff = now - timedelta(days=cfg.get("retention_days", 30))
    kept = []
    for j in merged.values():
        anchor = parse_dt(j.get("posted_at")) or parse_dt(j.get("discovered_at"))
        if anchor and anchor >= cutoff:
            kept.append(j)
    for j in kept:
        j["also_listed_on"] = []
    jobs, dup_count = dedupe(kept)
    jobs.sort(key=lambda j: (j["posted_at"] or "", j["relevance_score"]), reverse=True)

    for n, r in results.items():
        r["kept"] = sum(1 for j in jobs if j["source"] == n and j["listing_status"] == "active")

    newest = max((j["posted_at"] for j in jobs if j["posted_at"]), default=None)
    meta.update({
        "total_filtered": len(current),
        "duplicate_count": dup_count,
        "total_published": len(jobs),
        "dataset_freshness": {
            "newest_posted_at": newest,
            "active": sum(1 for j in jobs if j["listing_status"] == "active"),
            "unverified": sum(1 for j in jobs if j["listing_status"] == "unverified"),
            "closed": sum(1 for j in jobs if j["listing_status"] == "closed"),
            "unknown_posting_date": sum(1 for j in jobs if not j["posted_at"]),
        },
    })
    write_json(DATA / "jobs.json", {"schema_version": SCHEMA_VERSION, "generated_at": iso(now), "jobs": jobs})
    write_json(DATA / "metadata.json", meta)
    log(f"published={len(jobs)} kept_this_run={len(current)} duplicates={dup_count} rejected={dict(reasons)}")
    return 0
