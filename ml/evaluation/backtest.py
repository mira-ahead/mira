import hashlib
import math
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime, timezone

from evaluation.eval_dataset import (
    HORIZON_HOURS,
    HOUR,
    OBSERVED,
    Summary,
    build_window,
    cutoff_timestamp,
    days_between,
    iso_utc,
    serialize,
)

BANDS = ("low", "median", "high")

FORECAST_ERROR = "forecast_error"
INVALID_FORECAST = "invalid_forecast"
FAILURE_REASONS = (FORECAST_ERROR, INVALID_FORECAST)


def parse_utc(value: str) -> int:
    return int(datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp())


def baseline_value(window: dict) -> int:
    """Last known status before the cutoff: the context is forward-filled, so its last hour holds it."""
    return window["context"][-1]


def to_item(window: dict) -> dict:
    return {"id": window["window_id"], "series": window["context"]}


def check_forecast(result: dict | None) -> str | None:
    if not isinstance(result, dict):
        return "no forecast returned"
    for band in BANDS:
        values = result.get(band)
        if not isinstance(values, list) or len(values) != HORIZON_HOURS:
            return f"{band} is not {HORIZON_HOURS} values"
        if any(isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) for v in values):
            return f"{band} holds a non-finite value"
    return None


@dataclass
class Failure:
    reason: str
    detail: str


class ReplayAborted(Exception):
    pass


MAX_CONSECUTIVE_FAILURES = 5


def forecast_windows(windows: list[dict], forecast_fn, max_consecutive_failures: int = MAX_CONSECUTIVE_FAILURES) -> dict[str, dict | Failure]:
    """Forecast every window with the production function. A failed call is a Failure, never a substitute.

    A batch that raises is retried window by window, so one bad window does not take the others down.
    If that many retries fail in a row, the cause is not the windows (model load, memory, bad model name):
    the replay aborts instead of failing every remaining window.
    """
    items = [to_item(window) for window in windows]
    try:
        results = {result["id"]: result for result in forecast_fn(items, HORIZON_HOURS)}
    except Exception as error:
        if len(items) == 1:
            return {items[0]["id"]: Failure(FORECAST_ERROR, f"{type(error).__name__}: {error}")}
        outcomes: dict[str, dict | Failure] = {}
        consecutive = 0
        for window in windows:
            outcome = forecast_windows([window], forecast_fn)
            outcomes.update(outcome)
            failed = any(isinstance(value, Failure) for value in outcome.values())
            consecutive = consecutive + 1 if failed else 0
            if consecutive >= max_consecutive_failures:
                raise ReplayAborted(
                    f"{consecutive} windows in a row failed on retry (last: {next(iter(outcome.values())).detail})"
                ) from error
        return outcomes
    outcomes = {}
    for item in items:
        result = results.get(item["id"])
        problem = check_forecast(result)
        outcomes[item["id"]] = Failure(INVALID_FORECAST, problem) if problem else result
    return outcomes


def prediction_rows(window: dict, forecast: dict, model: str) -> list[dict]:
    first_hour = parse_utc(window["target_start"])
    baseline = baseline_value(window)
    return [
        {
            "elevator_id": window["elevator_id"],
            "window_id": window["window_id"],
            "cutoff_at": window["cutoff_at"],
            "target_hour": iso_utc(first_hour + step * HOUR),
            "actual": window["target"][step],
            "target_status": window["target_status"][step],
            "low": forecast["low"][step],
            "median": forecast["median"][step],
            "high": forecast["high"][step],
            "baseline": baseline,
            "baseline_read_at": window["last_reading_at"],
            "model": model,
        }
        for step in range(HORIZON_HOURS)
    ]


def failure_record(window: dict, failure: Failure, model: str) -> dict:
    return {
        "window_id": window["window_id"],
        "elevator_id": window["elevator_id"],
        "cutoff_at": window["cutoff_at"],
        "reason": failure.reason,
        "detail": failure.detail,
        "observed_hours_without_prediction": window["target_status"].count(OBSERVED),
        "model": model,
    }


@dataclass
class ReplaySummary:
    dataset: Summary = field(default_factory=Summary)
    forecast_windows: int = 0
    failed_windows: Counter = field(default_factory=Counter)
    prediction_rows: int = 0
    scored_hours: int = 0
    scored_hours_without_prediction: int = 0

    def manifest(self, start: date, end: date, candidate_elevators: int, model: str) -> dict:
        return {
            "model": model,
            "horizon_hours": HORIZON_HOURS,
            "dataset": self.dataset.manifest(start, end, candidate_elevators),
            "windows": {
                "replayed": self.dataset.window_count,
                "forecast": self.forecast_windows,
                "failed": sum(self.failed_windows.values()),
                "failed_by_reason": {reason: self.failed_windows[reason] for reason in FAILURE_REASONS},
            },
            "prediction_rows": self.prediction_rows,
            "observed_hours": {
                "with_prediction": self.scored_hours,
                "without_prediction": self.scored_hours_without_prediction,
            },
        }


def replay(series: dict, start: date, end: date, forecast_fn, model: str, write_prediction, write_failure, progress=None):
    """Replay one forecast per elevator and cutoff day. Inputs are the dataset windows: only readings before the cutoff."""
    summary = ReplaySummary()
    digest = hashlib.sha256()
    for day in days_between(start, end):
        cutoff = cutoff_timestamp(day)
        windows = []
        for elevator_id in sorted(series):
            outcome = build_window(elevator_id, series[elevator_id], cutoff)
            summary.dataset.record(elevator_id, outcome)
            if not isinstance(outcome, str):
                windows.append(outcome)
                digest.update((serialize(outcome) + "\n").encode())
        if not windows:
            continue
        outcomes = forecast_windows(windows, forecast_fn)
        for window in windows:
            outcome = outcomes[window["window_id"]]
            observed = window["target_status"].count(OBSERVED)
            if isinstance(outcome, Failure):
                summary.failed_windows[outcome.reason] += 1
                summary.scored_hours_without_prediction += observed
                write_failure(failure_record(window, outcome, model))
                continue
            summary.forecast_windows += 1
            summary.scored_hours += observed
            for row in prediction_rows(window, outcome, model):
                summary.prediction_rows += 1
                write_prediction(row)
        if progress:
            progress(day, summary)
    return summary, digest.hexdigest()
