"""SmartRecruiters public Posting API (no key): api.smartrecruiters.com/v1/companies/<id>/postings."""
from __future__ import annotations

from ..net import get_json
from ..text import parse_dt, safe_url, strip_html
from .base import employment, raw


def fetch(s, cfg):
    jobs, warnings, ok = [], [], 0
    for company in cfg.get("companies", []):
        try:
            data = get_json(s, f"https://api.smartrecruiters.com/v1/companies/{company}/postings",
                            params={"limit": 100, "country": cfg.get("country", "ph")})
        except Exception as exc:
            warnings.append(f"smartrecruiters:{company}: {type(exc).__name__}")
            continue
        ok += 1
        for j in data.get("content", []):
            loc = j.get("location") or {}
            country = "Philippines" if (loc.get("country") or "").lower() == "ph" else loc.get("country")
            loc_text = ", ".join(x for x in (loc.get("city"), country) if x)
            wa = "remote" if loc.get("remote") else "hybrid" if loc.get("hybrid") else None
            jid = j.get("id")
            ident = (j.get("company") or {}).get("identifier") or company
            page = safe_url(f"https://jobs.smartrecruiters.com/{ident}/{jid}")
            jobs.append(raw(
                source_id=f"{company}:{jid}",
                title=j.get("name"),
                company=(j.get("company") or {}).get("name") or company,
                location=loc_text,
                work_arrangement=wa,
                employment_type=employment((j.get("typeOfEmployment") or {}).get("label")),
                experience_hint=(j.get("experienceLevel") or {}).get("id"),
                posted_at=parse_dt(j.get("releasedDate")),
                source_url=page,
                apply_url=page,
                direct_application=True,
                board=company,
                authoritative=True,
                detail_ref=safe_url(j.get("ref")),
            ))
    if cfg.get("companies") and not ok:
        raise RuntimeError("all SmartRecruiters companies failed")
    return jobs, warnings


def enrich(s, job):
    """Fetch the full ad only for jobs that already passed the title filter (saves requests)."""
    ref = job.get("detail_ref")
    if not ref or job.get("description"):
        return
    try:
        d = get_json(s, ref)
    except Exception:
        return
    secs = (d.get("jobAd") or {}).get("sections") or {}
    job["description"] = "\n".join(strip_html((secs.get(k) or {}).get("text")) for k in ("jobDescription", "qualifications"))
