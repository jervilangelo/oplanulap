"""Sanitising and normalisation helpers for externally sourced content."""
from __future__ import annotations

import html
import re
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import urlsplit, urlunsplit


class _Stripper(HTMLParser):
    BLOCK = {"p", "br", "li", "div", "h1", "h2", "h3", "h4", "tr", "ul", "ol"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip += 1
        elif tag in self.BLOCK:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.skip:
            self.skip -= 1
        elif tag in self.BLOCK:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def strip_html(value) -> str:
    """HTML (possibly entity-escaped) to plain text, keeping line breaks."""
    if not value:
        return ""
    raw = str(value)
    if "&lt;" in raw:  # Greenhouse returns escaped HTML
        raw = html.unescape(raw)
    p = _Stripper()
    p.feed(raw)
    text = "".join(p.parts)
    text = re.sub(r"[ \t\r\f\v ]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n", text)
    return text.strip()


def clean_line(value) -> str:
    """Single-line plain text with control characters removed."""
    text = strip_html(value) if value else ""
    text = re.sub(r"[\x00-\x1f\x7f]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def excerpt(text: str, limit: int) -> str | None:
    text = re.sub(r"\s+", " ", text or "").strip()
    if not text:
        return None
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0].rstrip(",.;:-")
    return cut + "…"


def safe_url(value) -> str | None:
    """Return a normalised http(s) URL, or None for anything unsafe or malformed."""
    if not value or not isinstance(value, str):
        return None
    value = value.strip()
    try:
        parts = urlsplit(value)
    except ValueError:
        return None
    if parts.scheme not in ("http", "https") or not parts.netloc or " " in parts.netloc:
        return None
    if "@" in parts.netloc:  # userinfo in URLs is a phishing vector
        return None
    return urlunsplit(("https" if parts.scheme == "https" else "http", parts.netloc.lower(), parts.path, parts.query, ""))


def norm_key(value) -> str:
    value = (value or "").lower()
    value = re.sub(r"\b(inc|corp|corporation|ltd|limited|llc|co|company|philippines|ph|group|the)\b\.?", " ", value)
    value = re.sub(r"\([^)]*\)", " ", value)
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def parse_dt(value) -> datetime | None:
    """Parse ISO strings and epoch seconds/milliseconds into aware UTC datetimes."""
    if value in (None, ""):
        return None
    try:
        if isinstance(value, (int, float)):
            ts = float(value)
            if ts > 1e11:
                ts /= 1000.0
            return datetime.fromtimestamp(ts, tz=timezone.utc)
        s = str(value).strip().replace("Z", "+00:00")
        if re.match(r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$", s):
            s = s.replace(" ", "T") + "+00:00"
        # Python 3.8 fromisoformat can't handle fractional seconds of arbitrary length
        s = re.sub(r"(\.\d{6})\d+", r"\1", s)
        s = re.sub(r"\.(\d{1,5})(?=[+-]|$)", lambda m: "." + m.group(1).ljust(6, "0"), s)
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except (ValueError, OverflowError, OSError):
        return None
