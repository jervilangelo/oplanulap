"""JSearch (RapidAPI, Google for Jobs aggregate). Optional: needs the JSEARCH_API_KEY secret."""
from __future__ import annotations

import os

from ..net import get_json
from ..text import parse_dt, safe_url, strip_html
from .base import SourceSkipped, arrangement, employment, raw

HOST = "jsearch.p.rapidapi.com"


def fetch(s, cfg):
    key = os.environ.get("JSEARCH_API_KEY", "").strip()
    if not key:
        raise SourceSkipped("JSEARCH_API_KEY secret not configured")
    headers = {"X-RapidAPI-Key": key, "X-RapidAPI-Host": HOST}
    jobs, warnings, ok = [], [], 0
    for q in cfg.get("queries", [])[: int(cfg.get("requests_per_run", 2))]:
        params = {"query": q, "page": 1, "num_pages": 1, "country": "ph", "date_posted": cfg.get("date_posted", "3days")}
        try:
            data = get_json(s, f"https://{HOST}/search", params=params, headers=headers)
        except Exception as exc:
            warnings.append(f"jsearch: {type(exc).__name__}")  # never echo the key or full URL
            continue
        ok += 1
        for j in data.get("data", []) or []:
            if (j.get("job_country") or "").upper() == "PH":
                loc = ", ".join(x for x in (j.get("job_city"), "Philippines") if x)
            else:
                loc = ", ".join(x for x in (j.get("job_city"), j.get("job_state"), j.get("job_country")) if x)
            apply = safe_url(j.get("job_apply_link"))
            jobs.append(raw(
                source_id=str(j.get("job_id")),
                title=j.get("job_title"),
                company=j.get("employer_name"),
                location=loc or None,
                work_arrangement="remote" if j.get("job_is_remote") else arrangement(loc),
                employment_type=employment(j.get("job_employment_type")),
                description=strip_html(j.get("job_description")),
                posted_at=parse_dt(j.get("job_posted_at_datetime_utc")),
                source_url=apply,
                apply_url=apply,
                direct_application=bool(j.get("job_apply_is_direct")),
                board=j.get("job_publisher"),
            ))
    if not ok:
        raise RuntimeError("all JSearch requests failed")
    return jobs, warnings
