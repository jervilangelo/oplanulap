"""Lever Postings API (public, no key): api.lever.co/v0/postings/<company>?mode=json."""
from __future__ import annotations

from ..net import get_json
from ..text import parse_dt, safe_url, strip_html
from .base import arrangement, employment, raw

# Lever's slug is not the display name; map the ones we know.
NAMES = {"coins": "Coins.ph", "ninjavan": "Ninja Van", "lalamove": "Lalamove", "jumpcloud": "JumpCloud", "toptal": "Toptal"}


def fetch(s, cfg):
    jobs, warnings, ok = [], [], 0
    for company in cfg.get("companies", []):
        try:
            data = get_json(s, f"https://api.lever.co/v0/postings/{company}", params={"mode": "json"})
        except Exception as exc:
            warnings.append(f"lever:{company}: {type(exc).__name__}")
            continue
        ok += 1
        for j in data:
            cat = j.get("categories") or {}
            locs = cat.get("allLocations") or ([cat["location"]] if cat.get("location") else [])
            loc = "; ".join(locs)
            if (j.get("country") or "").upper() == "PH" and "philippines" not in loc.lower():
                loc = (loc + ", Philippines").strip(", ")
            lists = "\n".join(strip_html(x.get("content")) for x in (j.get("lists") or []))
            jobs.append(raw(
                source_id=f"{company}:{j.get('id')}",
                title=j.get("text"),
                company=NAMES.get(company, company),
                location=loc,
                work_arrangement=arrangement(j.get("workplaceType")) or arrangement(loc),
                employment_type=employment(cat.get("commitment")),
                description=(j.get("descriptionPlain") or "") + "\n" + lists,
                posted_at=parse_dt(j.get("createdAt")),
                source_url=safe_url(j.get("hostedUrl")),
                apply_url=safe_url(j.get("applyUrl")) or safe_url(j.get("hostedUrl")),
                direct_application=True,
                board=company,
                authoritative=True,
            ))
    if cfg.get("companies") and not ok:
        raise RuntimeError("all Lever companies failed")
    return jobs, warnings
