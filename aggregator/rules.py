"""Deterministic relevance rules: title tiers, seniority, location, experience, skills and scoring."""
from __future__ import annotations

import re
from datetime import datetime

NCR = {"metro manila", "makati", "taguig", "bgc", "bonifacio", "pasig", "mandaluyong", "quezon city", "manila",
       "alabang", "muntinlupa", "pasay", "paranaque", "parañaque", "ortigas"}
WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10}
YEARS_RE = re.compile(
    r"(?:(?:at least|minimum(?: of)?|min\.?|over)\s+)?"
    r"\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:\+|plus)?\s*"
    r"(?:(?:-|–|to)\s*(\d{1,2})\s*)?\+?\s*(?:years?|yrs?)\b([^.\n]{0,80})",
    re.I,
)


def _rx(terms):
    return [re.compile(t if "\\" in t or "(" in t else r"\b" + re.escape(t) + r"\b", re.I) for t in terms]


def _any(patterns, text):
    return any(p.search(text) for p in patterns)


class Rules:
    def __init__(self, cfg: dict):
        self.cfg = cfg
        tiers = cfg["title_tiers"]
        self.tiers = [(1, [re.compile(t, re.I) for t in tiers["tier1"]]),
                      (2, [re.compile(t, re.I) for t in tiers["tier2"]]),
                      (3, [re.compile(t, re.I) for t in tiers["tier3"]])]
        self.exclude = [re.compile(t, re.I) for t in cfg["title_exclude"]]
        self.tier3_exclude = [re.compile(t, re.I) for t in cfg.get("tier3_exclude", [])]
        self.senior = [re.compile(t, re.I) for t in cfg["senior_title_terms"]]
        self.entry = [re.compile(t, re.I) for t in cfg["entry_title_terms"]]
        self.places = [(p, re.compile(r"\b" + re.escape(p) + r"\b", re.I)) for p in cfg["ph_places"]]
        self.regions = _rx(cfg["remote_regions"])
        sk = cfg["skills"]
        self.core = [(s, self._skill_rx(s)) for s in sk["core"]]
        self.extra = [(s, self._skill_rx(s)) for s in sk["extra"]]
        self.w = cfg["scoring"]["weights"]
        self.full_skills = cfg["scoring"].get("skills_for_full_marks", 6)

    @staticmethod
    def _skill_rx(skill):
        alias = {
            "ci/cd": r"\bci\s*/\s*cd\b|continuous (integration|delivery|deployment)",
            "infrastructure as code": r"infrastructure[- ]as[- ]code|\biac\b",
            "networking": r"\bnetwork(ing)?\b",
            "technical support": r"technical support|tech support",
            "system administration": r"system(s)? admin(istration|istrator)?|sysadmin",
            "gcp": r"\bgcp\b|google cloud",
            "kubernetes": r"\bkubernetes\b|\bk8s\b|\beks\b|\baks\b|\bgke\b",
            "aws": r"\baws\b|amazon web services",
            "tcp/ip": r"tcp\s*/\s*ip",
            "s3": r"\bs3\b",
        }
        return re.compile(alias.get(skill, r"(?<![\w/])" + re.escape(skill) + r"(?![\w/])"), re.I)

    # ---- classification -------------------------------------------------------------------------
    def title_tier(self, title: str):
        if _any(self.exclude, title):
            return None
        for tier, pats in self.tiers:
            if _any(pats, title):
                if tier == 3 and _any(self.tier3_exclude, title):
                    return None
                return tier
        return None

    def is_senior_title(self, title: str) -> bool:
        return _any(self.senior, title)

    def is_entry_title(self, title: str) -> bool:
        return _any(self.entry, title)

    def location(self, location: str, arrangement):
        """Return (accepted, tags, country)."""
        loc = location or ""
        tags = []
        for name, rx in self.places:
            if rx.search(loc):
                tags.append("Metro Manila" if name in ("metro manila",) else name.title() if name != "bgc" else "BGC")
        if tags or re.search(r"(^|[\s,(])PH([\s,)]|$)", loc):
            ncr = any(t.lower() in NCR for t in tags)
            out = sorted(set(tags) - {"Philippines"})
            if ncr and "Metro Manila" not in out:
                out.append("Metro Manila")
            if arrangement == "remote" or re.search(r"remote|virtual|home", loc, re.I):
                out.append("Remote")
            return True, sorted(set(out)), "Philippines"
        is_remote = arrangement == "remote" or re.search(r"remote|home based|anywhere|worldwide", loc, re.I)
        if is_remote and _any(self.regions, loc):
            return True, ["Remote"], None
        return False, [], None

    @staticmethod
    def min_years(text: str):
        """Highest of the stated minimum-experience figures (conservative), or None."""
        found = []
        for m in YEARS_RE.finditer(text or ""):
            tail = (m.group(3) or "").lower()
            head = text[max(0, m.start() - 60):m.start()].lower()
            if "experience" not in tail and "experience" not in head:
                continue
            first = m.group(1).lower()
            n = WORDS.get(first) if first in WORDS else int(first)
            if n is not None and n <= 15:
                found.append(n)
        return max(found) if found else None

    def experience_level(self, title, hint, years):
        h = (hint or "").lower()
        if self.is_entry_title(title) or any(k in h for k in ("entry", "junior", "intern", "graduate", "associate")):
            return "entry"
        if years is not None:
            return "entry" if years <= 2 else "mid" if years <= 5 else "senior"
        if "mid" in h:
            return "mid"
        if "senior" in h or "lead" in h or "director" in h or "executive" in h:
            return "senior"
        return None

    def skills(self, text: str):
        out = [s for s, rx in self.core if rx.search(text)]
        out += [s for s, rx in self.extra if rx.search(text)]
        return out

    # ---- scoring ----------------------------------------------------------------------------------
    def score(self, tier, level, years, skills, posted_at, precision, direct, now: datetime):
        w = self.w
        parts = []
        t = {1: 1.0, 2: 0.75, 3: 0.4}[tier]
        parts.append(("title", round(w["title"] * t), w["title"],
                      {1: "Matches a target junior cloud role", 2: "Core cloud, DevOps or SRE role",
                       3: "Adjacent infrastructure or support role"}[tier]))

        if level == "entry" and (years is None or years <= 2):
            e, why = 1.0, "Entry-level title or 0-2 years required" if years is None else f"{years} yr minimum stated"
        elif years is not None and years <= 3:
            e, why = 0.6, f"{years} yr minimum stated"
        elif years is not None:
            e, why = 0.3, f"{years} yr minimum stated"
        elif level == "mid":
            e, why = 0.4, "Source lists it as mid-level"
        else:
            e, why = 0.5, "Experience requirement not stated"
        parts.append(("entry_level", round(w["entry_level"] * e), w["entry_level"], why))

        core = [s for s in skills if s in {c for c, _ in self.core}]
        units = len(core) + 0.5 * (len(skills) - len(core))
        sk = min(1.0, units / self.full_skills)
        parts.append(("skills", round(w["skills"] * sk), w["skills"],
                      f"{len(skills)} relevant skills mentioned" if skills else "No listed skills matched"))

        if posted_at is None:
            r, why = 0.0, "Posting date unknown"
        else:
            # Day-precision dates are stored as 00:00 UTC of that day, so age is never understated.
            hours = (now - posted_at).total_seconds() / 3600
            if hours <= 24:
                r, why = 1.0, "Posted within 24 hours"
            elif hours <= 48:
                r, why = 0.8, "Posted within 48 hours"
            elif hours <= 72:
                r, why = 0.6, "Posted within 72 hours"
            elif hours <= 168:
                r, why = 0.33, "Posted within 7 days"
            else:
                r, why = 0.13, "Posted more than 7 days ago"
        parts.append(("recency", round(w["recency"] * r), w["recency"], why))
        parts.append(("direct_application", w["direct_application"] if direct else 0, w["direct_application"],
                      "Apply on the employer's own careers page" if direct else "Applies through a third-party board"))

        breakdown = [{"factor": f, "points": p, "max": m, "reason": why} for f, p, m, why in parts]
        return sum(p for _, p, _, _ in parts), breakdown
