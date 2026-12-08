import bisect
import json
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

HOUR = 3600
PARIS = ZoneInfo("Europe/Paris")
CUTOFF_LOCAL_HOUR = 6
CONTEXT_DAYS = 14
CONTEXT_HOURS = CONTEXT_DAYS * 24
HORIZON_HOURS = 24
MAX_STALENESS_HOURS = 24

OBSERVED = "observed"
NO_READING = "no_reading"
UNKNOWN = "unknown"
AMBIGUOUS = "ambiguous"
MISSING_REASONS = (NO_READING, UNKNOWN, AMBIGUOUS)

NO_CONTEXT_READING = "no_context_reading"
STALE_CONTEXT = "stale_context"
NO_OBSERVED_TARGET = "no_observed_target"
EXCLUSION_REASONS = (NO_CONTEXT_READING, STALE_CONTEXT, NO_OBSERVED_TARGET)


@dataclass
class Series:
    timestamps: list[int] = field(default_factory=list)
    values: list[int | None] = field(default_factory=list)
    known_timestamps: list[int] = field(default_factory=list)
    known_values: list[int] = field(default_factory=list)
    conflicts: list[int] = field(default_factory=list)

    def add(self, timestamp: int, value: int | None) -> None:
        if self.conflicts and self.conflicts[-1] == timestamp:
            return
        if value is not None and self.known_timestamps and self.known_timestamps[-1] == timestamp:
            if self.known_values[-1] != value:
                self.conflicts.append(timestamp)
                self.known_timestamps.pop()
                self.known_values.pop()
                self.values[-1] = None
            return
        self.timestamps.append(timestamp)
        self.values.append(value)
        if value is not None:
            self.known_timestamps.append(timestamp)
            self.known_values.append(value)


def group_readings(rows) -> dict[str, Series]:
    series: dict[str, Series] = {}
    for elevator_id, timestamp, value in rows:
        series.setdefault(elevator_id, Series()).add(timestamp, value)
    return series


def cutoff_timestamp(day: date) -> int:
    local = datetime(day.year, day.month, day.day, CUTOFF_LOCAL_HOUR, tzinfo=PARIS)
    return int(local.timestamp())


def iso_utc(timestamp: int) -> str:
    return datetime.fromtimestamp(timestamp, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def days_between(start: date, end: date) -> list[date]:
    return [start + timedelta(days=offset) for offset in range((end - start).days + 1)]


def read_span(start: date, end: date) -> tuple[int, int]:
    since = cutoff_timestamp(start) - CONTEXT_HOURS * HOUR
    until = cutoff_timestamp(end) + HORIZON_HOURS * HOUR
    return since, until


def build_context(series: Series, cutoff: int) -> tuple[int, list[int], int] | None:
    context_start = cutoff - CONTEXT_HOURS * HOUR
    low = bisect.bisect_left(series.known_timestamps, context_start)
    high = bisect.bisect_left(series.known_timestamps, cutoff)
    if low == high:
        return None
    by_hour: dict[int, int] = {}
    for index in range(low, high):
        by_hour[series.known_timestamps[index] // HOUR] = series.known_values[index]
    first_hour = min(by_hour)
    last_hour = cutoff // HOUR - 1
    values = []
    state = 0
    for hour in range(first_hour, last_hour + 1):
        state = by_hour.get(hour, state)
        values.append(state)
    return first_hour * HOUR, values, len(by_hour)


def last_known_before(series: Series, cutoff: int) -> int | None:
    index = bisect.bisect_left(series.known_timestamps, cutoff)
    return series.known_timestamps[index - 1] if index else None


def classify_hour(values: list[int | None]) -> tuple[int | None, str]:
    if not values:
        return None, NO_READING
    known = {value for value in values if value is not None}
    if not known:
        return None, UNKNOWN
    if len(known) > 1 or None in values:
        return None, AMBIGUOUS
    return known.pop(), OBSERVED


def build_target(series: Series, cutoff: int) -> tuple[list[int | None], list[str]]:
    target: list[int | None] = []
    status: list[str] = []
    for step in range(HORIZON_HOURS):
        start = cutoff + step * HOUR
        low = bisect.bisect_left(series.timestamps, start)
        high = bisect.bisect_left(series.timestamps, start + HOUR)
        value, reason = classify_hour(series.values[low:high])
        if bisect.bisect_left(series.conflicts, start) != bisect.bisect_left(series.conflicts, start + HOUR):
            value, reason = None, AMBIGUOUS
        target.append(value)
        status.append(reason)
    return target, status


def build_window(elevator_id: str, series: Series, cutoff: int) -> dict | str:
    context = build_context(series, cutoff)
    if context is None:
        return NO_CONTEXT_READING
    context_start, values, observed_hours = context
    last_reading = last_known_before(series, cutoff)
    if cutoff // HOUR - last_reading // HOUR > MAX_STALENESS_HOURS:
        return STALE_CONTEXT
    target, status = build_target(series, cutoff)
    if OBSERVED not in status:
        return NO_OBSERVED_TARGET
    return {
        "window_id": f"{elevator_id}@{iso_utc(cutoff)}",
        "elevator_id": elevator_id,
        "cutoff_at": iso_utc(cutoff),
        "context_start": iso_utc(context_start),
        "context": values,
        "context_observed_hours": observed_hours,
        "last_reading_at": iso_utc(last_reading),
        "target_start": iso_utc(cutoff),
        "target": target,
        "target_status": status,
    }


def serialize(window: dict) -> str:
    return json.dumps(window, sort_keys=True, separators=(",", ":"))


@dataclass
class Summary:
    candidate_windows: int = 0
    window_count: int = 0
    excluded_windows: Counter = field(default_factory=Counter)
    target_hours: Counter = field(default_factory=Counter)
    elevators: set = field(default_factory=set)

    def record(self, elevator_id: str, outcome: dict | str) -> None:
        self.candidate_windows += 1
        if isinstance(outcome, str):
            self.excluded_windows[outcome] += 1
            return
        self.window_count += 1
        self.elevators.add(elevator_id)
        self.target_hours.update(outcome["target_status"])

    def manifest(self, start: date, end: date, candidate_elevators: int) -> dict:
        eligible = self.target_hours[OBSERVED]
        return {
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "cutoff": f"{CUTOFF_LOCAL_HOUR:02d}:00 Europe/Paris, stored in UTC",
            "context_days": CONTEXT_DAYS,
            "horizon_hours": HORIZON_HOURS,
            "candidate_elevators": candidate_elevators,
            "candidate_windows": self.candidate_windows,
            "elevator_count": len(self.elevators),
            "window_count": self.window_count,
            "excluded_windows": {reason: self.excluded_windows[reason] for reason in EXCLUSION_REASONS},
            "target_hours": {
                "scope": "kept windows only; windows excluded as no_observed_target are not counted",
                "total": sum(self.target_hours.values()),
                "eligible": eligible,
                "missing": sum(self.target_hours[reason] for reason in MISSING_REASONS),
                "missing_by_reason": {reason: self.target_hours[reason] for reason in MISSING_REASONS},
            },
        }
