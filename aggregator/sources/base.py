from __future__ import annotations


class SourceSkipped(Exception):
    """Raised when a source is intentionally not run (for example a missing optional API key)."""


def raw(**kw) -> dict:
    """A raw job record shared by every adapter. Unknown values stay None."""
    record = {
        "source_id": None,
        "title": None,
        "company": None,
        "location": None,
        "work_arrangement": None,   # remote | hybrid | onsite | None
        "employment_type": None,    # full_time | part_time | contract | internship | temporary | None
        "experience_hint": None,    # source-provided level text, if any
        "description": "",          # plain text for analysis; only a short excerpt is published
        "posted_at": None,          # ORIGINAL posting datetime, or None when the source has none
        "posted_precision": "datetime",
        "updated_at": None,
        "source_url": None,
        "apply_url": None,
        "direct_application": False,
        "board": None,              # company board or query that produced it
        "authoritative": False,     # True when the board lists every open job (absence => closed)
    }
    record.update(kw)
    return record


def employment(value) -> str | None:
    v = (value or "").lower().replace("-", " ").replace("_", " ")
    if not v:
        return None
    if "intern" in v:
        return "internship"
    if "part" in v:
        return "part_time"
    if "contract" in v or "freelance" in v or "fixed term" in v:
        return "contract"
    if "temp" in v:
        return "temporary"
    if "full" in v or "permanent" in v or "regular" in v:
        return "full_time"
    return None


def arrangement(value) -> str | None:
    v = (value or "").lower()
    if not v:
        return None
    if "hybrid" in v:
        return "hybrid"
    if any(k in v for k in ("remote", "virtual", "home based", "home-based", "work from home", "wfh")):
        return "remote"
    if any(k in v for k in ("on site", "onsite", "on-site", "in office", "in-office")):
        return "onsite"
    return None
