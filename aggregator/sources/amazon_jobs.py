"""amazon.jobs public search JSON (no key). Covers Amazon and AWS roles in the Philippines."""
from __future__ import annotations

import re
from datetime import datetime, timezone

from ..net import get_json
from ..text import safe_url, strip_html
from .base import arrangement, employment, raw

URL = "https://www.amazon.jobs/en/search.json"


def _date(value):
    # posted_date is a calendar date only ("November  9, 2026"); precision is recorded as "day".
    try:
        return datetime.strptime(" ".join(str(value).split()), "%B %d, %Y").replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def fetch(s, cfg):
    jobs = []
    for cc in cfg.get("country_codes", ["PHL"]):
        offset = 0
        while True:
            params = {"normalized_country_code[]": cc, "result_limit": 100, "offset": offset, "sort": "recent"}
            data = get_json(s, URL, params=params)
            batch = data.get("jobs", [])
            for j in batch:
                path = j.get("job_path") or ""
                page = safe_url("https://www.amazon.jobs" + path) if path.startswith("/") else None
                loc = j.get("normalized_location") or j.get("location") or ""
                entity = j.get("company_name") or ""
                brand = entity if re.search(r"amazon|aws", entity, re.I) else "Amazon"
                desc = "\n".join(strip_html(j.get(k)) for k in ("description", "basic_qualifications", "preferred_qualifications"))
                jobs.append(raw(
                    source_id=str(j.get("id_icims") or j.get("id")),
                    title=j.get("title"),
                    company=brand,
                    location=loc,
                    work_arrangement=arrangement(loc),
                    employment_type="internship" if j.get("is_intern") else employment(j.get("job_schedule_type")),
                    experience_hint="entry" if j.get("university_job") else None,
                    description=desc,
                    posted_at=_date(j.get("posted_date")),
                    posted_precision="day",
                    source_url=page,
                    apply_url=page,
                    direct_application=True,
                    board=cc,
                    authoritative=True,
                ))
            offset += len(batch)
            if not batch or offset >= int(data.get("hits") or 0) or offset >= 1000:
                break
    return jobs, []
