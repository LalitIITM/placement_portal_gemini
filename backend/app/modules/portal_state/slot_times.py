"""Reads viva times such as "10:00 AM - 10:30 AM" so that overlapping slots can be refused (BRULE-21)."""

import re
from collections.abc import Iterable
from typing import Optional

from fastapi import HTTPException

DEFAULT_MINUTES = 30
_CLOCK = r"(\d{1,2}):(\d{2})\s*([AP]M)?"
_SLOT = re.compile(rf"^{_CLOCK}(?:\s*(?:-|to)\s*{_CLOCK})?$", re.IGNORECASE)


def _minutes(hour: str, minute: str, half: Optional[str]) -> Optional[int]:
    h, m = int(hour), int(minute)
    if m > 59:
        return None
    if half:
        if not 1 <= h <= 12:
            return None
        return (h % 12 + (12 if half.upper() == "PM" else 0)) * 60 + m
    return h * 60 + m if h <= 23 else None


def parse_slot_time(value: str) -> Optional[tuple[int, int]]:
    """Start and end in minutes after midnight, or None. A single time means a 30 minute slot."""
    match = _SLOT.match(value.strip().replace("\u2013", "-"))
    if match is None:
        return None
    h1, m1, half1, h2, m2, half2 = match.groups()
    start = _minutes(h1, m1, half1)
    if start is None:
        return None
    end = start + DEFAULT_MINUTES if h2 is None else _minutes(h2, m2, half2)
    return (start, end) if end is not None and end > start else None


def require_slot_time(value: str, row_number: int) -> tuple[int, int]:
    parsed = parse_slot_time(value)
    if parsed is None:
        raise HTTPException(
            status_code=422,
            detail=f"Row {row_number}: enter the time like 10:00 AM - 10:30 AM, with the end after the start.",
        )
    return parsed


def overlaps_any(slot: tuple[int, int], others: Iterable[str]) -> bool:
    """Older slots whose text cannot be read are skipped; equal text is checked separately."""
    parsed = (parse_slot_time(other) for other in others)
    return any(other is not None and slot[0] < other[1] and other[0] < slot[1] for other in parsed)
