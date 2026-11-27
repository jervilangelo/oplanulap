"""Independent job source adapters.

Each adapter exposes ``fetch(session, cfg) -> (jobs, warnings)`` where ``jobs`` is a list of raw
records (see ``base.raw``) and ``warnings`` lists partial failures (for example one company board
that did not respond). An adapter raises when the whole source failed, or ``SourceSkipped`` when it
was intentionally not run.
"""
from __future__ import annotations

from . import amazon_jobs, ashby, greenhouse, himalayas, jobicy, jsearch, lever, remotive, smartrecruiters

ADAPTERS = {
    "amazon_jobs": amazon_jobs,
    "greenhouse": greenhouse,
    "lever": lever,
    "ashby": ashby,
    "smartrecruiters": smartrecruiters,
    "jobicy": jobicy,
    "remotive": remotive,
    "himalayas": himalayas,
    "jsearch": jsearch,
}

LABELS = {
    "amazon_jobs": "Amazon Jobs",
    "greenhouse": "Greenhouse",
    "lever": "Lever",
    "ashby": "Ashby",
    "smartrecruiters": "SmartRecruiters",
    "jobicy": "Jobicy",
    "remotive": "Remotive",
    "himalayas": "Himalayas",
    "jsearch": "JSearch",
}
