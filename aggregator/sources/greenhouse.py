"""Greenhouse Job Board API (public, no key): boards-api.greenhouse.io/v1/boards/<token>/jobs."""
from __future__ import annotations

from ..net import get_json
from ..text import parse_dt, safe_url, strip_html
from .base import arrangement, raw


def fetch(s, cfg):
    jobs, warnings, ok = [], [], 0
    for board in cfg.get("boards", []):
        try:
            data = get_json(s, f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs", params={"content": "true"})
        except Exception as exc:  # one board failing must not sink the others
            warnings.append(f"greenhouse:{board}: {type(exc).__name__}")
            continue
        ok += 1
        for j in data.get("jobs", []):
            loc = (j.get("location") or {}).get("name") or ""
            url = safe_url(j.get("absolute_url"))
            jobs.append(raw(
                source_id=f"{board}:{j.get('id')}",
                title=j.get("title"),
                company=j.get("company_name") or board,
                location=loc,
                work_arrangement=arrangement(loc),
                description=strip_html(j.get("content")),
                posted_at=parse_dt(j.get("first_published")),
                updated_at=parse_dt(j.get("updated_at")),
                source_url=url,
                apply_url=url,
                direct_application=True,
                board=board,
                authoritative=True,
            ))
    if cfg.get("boards") and not ok:
        raise RuntimeError("all Greenhouse boards failed")
    return jobs, warnings
