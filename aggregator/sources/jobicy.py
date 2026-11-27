"""Jobicy free remote-jobs API (no key). Jobicy must be credited; apply links go to Jobicy pages."""
from __future__ import annotations

from ..net import get_json
from ..text import parse_dt, safe_url, strip_html
from .base import employment, raw

URL = "https://jobicy.com/api/v2/remote-jobs"


def fetch(s, cfg):
    jobs, warnings, ok = [], [], 0
    for q in cfg.get("queries", [{"geo": "philippines"}]):
        params = dict(count=100, **q)
        try:
            data = get_json(s, URL, params=params)
        except Exception as exc:
            warnings.append(f"jobicy:{q}: {type(exc).__name__}")
            continue
        ok += 1
        for j in data.get("jobs", []):
            types = j.get("jobType") or []
            level = j.get("jobLevel")
            url = safe_url(j.get("url"))
            jobs.append(raw(
                source_id=str(j.get("id")),
                title=strip_html(j.get("jobTitle")),
                company=strip_html(j.get("companyName")),
                location="Remote (" + (j.get("jobGeo") or "unspecified") + ")",
                work_arrangement="remote",
                employment_type=employment(types[0] if isinstance(types, list) and types else types),
                experience_hint=level if level and level != "Any" else None,
                description=strip_html(j.get("jobDescription") or j.get("jobExcerpt")),
                posted_at=parse_dt(j.get("pubDate")),
                source_url=url,
                apply_url=url,
                direct_application=False,
                board="jobicy",
            ))
    if not ok:
        raise RuntimeError("all Jobicy queries failed")
    return jobs, warnings
