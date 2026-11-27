"""Remotive public API (no key). At most 4 calls a day; Remotive must be credited and linked."""
from __future__ import annotations

from ..net import get_json
from ..text import parse_dt, safe_url, strip_html
from .base import employment, raw


def fetch(s, cfg):
    data = get_json(s, "https://remotive.com/api/remote-jobs", params={"category": cfg.get("category", "devops")})
    jobs = []
    for j in data.get("jobs", []):
        url = safe_url(j.get("url"))
        jobs.append(raw(
            source_id=str(j.get("id")),
            title=j.get("title"),
            company=j.get("company_name"),
            location="Remote (" + (j.get("candidate_required_location") or "unspecified") + ")",
            work_arrangement="remote",
            employment_type=employment(j.get("job_type")),
            description=strip_html(j.get("description")),
            posted_at=parse_dt(j.get("publication_date")),
            source_url=url,
            apply_url=url,
            direct_application=False,
            board="remotive",
        ))
    return jobs, []
