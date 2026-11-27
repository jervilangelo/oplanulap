"""Himalayas remote jobs search API (no key). Disabled by default in config.yaml (see the note there).

Himalayas' pubDate is a last-updated timestamp, so it is stored as updated_at and the original
posting date stays unknown (such jobs land in the "recently discovered" section).
"""
from __future__ import annotations

from ..net import get_json
from ..text import parse_dt, safe_url, strip_html
from .base import employment, raw


def fetch(s, cfg):
    jobs, warnings, ok = [], [], 0
    for q in cfg.get("queries", []):
        try:
            data = get_json(s, "https://himalayas.app/jobs/api/search",
                            params={"q": q, "country": cfg.get("country", "PH"), "sort": "recent", "page": 1})
        except Exception as exc:
            warnings.append(f"himalayas:{q}: {type(exc).__name__}")
            continue
        ok += 1
        for j in data.get("jobs", []):
            restr = ", ".join(j.get("locationRestrictions") or []) or "Worldwide"
            seniority = j.get("seniority") or []
            jobs.append(raw(
                source_id=str(j.get("guid")),
                title=j.get("title"),
                company=j.get("companyName"),
                location=f"Remote ({restr})",
                work_arrangement="remote",
                employment_type=employment(j.get("employmentType")),
                experience_hint=seniority[0] if seniority else None,
                description=strip_html(j.get("description") or j.get("excerpt")),
                posted_at=None,
                updated_at=parse_dt(j.get("pubDate")),
                source_url=safe_url(j.get("guid")) or safe_url(j.get("applicationLink")),
                apply_url=safe_url(j.get("applicationLink")),
                direct_application=False,
                board=q,
            ))
    if not ok:
        raise RuntimeError("all Himalayas queries failed")
    return jobs, warnings
