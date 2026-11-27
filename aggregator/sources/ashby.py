"""Ashby public Job Posting API (no key): api.ashbyhq.com/posting-api/job-board/<board>."""
from __future__ import annotations

from ..net import get_json
from ..text import parse_dt, safe_url, strip_html
from .base import arrangement, employment, raw

NAMES = {"airwallex": "Airwallex", "supabase": "Supabase", "temporal": "Temporal", "render": "Render",
         "1password": "1Password", "snyk": "Snyk", "posthog": "PostHog"}


def fetch(s, cfg):
    jobs, warnings, ok = [], [], 0
    for board in cfg.get("boards", []):
        try:
            data = get_json(s, f"https://api.ashbyhq.com/posting-api/job-board/{board}")
        except Exception as exc:
            warnings.append(f"ashby:{board}: {type(exc).__name__}")
            continue
        ok += 1
        for j in data.get("jobs", []):
            if j.get("isListed") is False:
                continue
            locs = [j.get("location") or ""] + [x.get("location", "") for x in j.get("secondaryLocations") or []]
            loc = "; ".join(x for x in locs if x)
            wa = arrangement(j.get("workplaceType")) or ("remote" if j.get("isRemote") else arrangement(loc))
            jobs.append(raw(
                source_id=f"{board}:{j.get('id')}",
                title=j.get("title"),
                company=NAMES.get(board, board),
                location=loc,
                work_arrangement=wa,
                employment_type=employment(j.get("employmentType")),
                description=j.get("descriptionPlain") or strip_html(j.get("descriptionHtml")),
                posted_at=parse_dt(j.get("publishedAt")),
                source_url=safe_url(j.get("jobUrl")),
                apply_url=safe_url(j.get("applyUrl")) or safe_url(j.get("jobUrl")),
                direct_application=True,
                board=board,
                authoritative=True,
            ))
    if cfg.get("boards") and not ok:
        raise RuntimeError("all Ashby boards failed")
    return jobs, warnings
