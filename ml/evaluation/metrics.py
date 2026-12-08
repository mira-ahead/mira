"""Backtest metrics. Pure functions over prediction rows, no I/O.

A row is one target hour of one window, as written by run_backtest.py. A pair is a row that can be
scored: observed target, usable Timestral median and quantiles, usable baseline. Timestral and the
baseline are always scored on the same pairs.
"""

import math
import random
from datetime import datetime, timezone

OUTAGE_THRESHOLD = 0.5
BOOTSTRAP_SAMPLES = 2000
BOOTSTRAP_SEED = 42
DEFAULT_TOP_ERRORS = 20

OBSERVED = "observed"
INVALID_PAIR = "invalid_pair"


def _number(value) -> bool:
    return not isinstance(value, bool) and isinstance(value, (int, float)) and math.isfinite(value)


def _binary(value) -> bool:
    return not isinstance(value, bool) and value in (0, 1)


def _usable(row: dict) -> bool:
    return (
        _binary(row.get("actual"))
        and _binary(row.get("baseline"))
        and all(_number(row.get(band)) for band in ("low", "median", "high"))
    )


def _parse_utc(value: str) -> int:
    return int(datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp())


def _ratio(numerator: float, denominator: float) -> float | None:
    return numerator / denominator if denominator else None


def relative_difference(model: float | None, baseline: float | None) -> float | None:
    """(model - baseline) / baseline. Negative: Timestral is better. None when the baseline is perfect or absent."""
    if model is None or not baseline:
        return None
    return (model - baseline) / baseline


def outage_scores(tp: int, fp: int, fn: int, tn: int) -> dict:
    """Outage is the positive class. Undefined scores are None, never 0.

    precision: None when nothing was predicted as an outage. recall and F1: None when the data holds no outage.
    """
    outages = tp + fn
    predicted = tp + fp
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
        "precision": _ratio(tp, predicted),
        "recall": _ratio(tp, outages),
        "f1": 2 * tp / (2 * tp + fp + fn) if outages else None,
    }


class _Group:
    """Sums for one set of pairs: a horizon hour or the whole run."""

    __slots__ = ("pairs", "model_error", "baseline_error", "inside")

    def __init__(self):
        self.pairs = 0
        self.model_error = 0.0
        self.baseline_error = 0.0
        self.inside = 0

    def add(self, model_error: float, baseline_error: float, inside: bool):
        self.pairs += 1
        self.model_error += model_error
        self.baseline_error += baseline_error
        self.inside += inside

    def summary(self) -> dict:
        model = _ratio(self.model_error, self.pairs)
        baseline = _ratio(self.baseline_error, self.pairs)
        return {
            "pairs": self.pairs,
            "mae": {"model": model, "baseline": baseline, "relative_difference": relative_difference(model, baseline)},
            "coverage": {"q10_q90": _ratio(self.inside, self.pairs), "inside": self.inside},
        }


class Accumulator:
    """One pass over the rows. Memory does not grow with the number of rows."""

    def __init__(self, top_errors: int = DEFAULT_TOP_ERRORS, samples: int = BOOTSTRAP_SAMPLES, seed: int = BOOTSTRAP_SEED):
        self.top_errors = top_errors
        self.samples = samples
        self.seed = seed
        self.total = _Group()
        self.horizons: dict[int, _Group] = {}
        self.elevators: dict[str, list[float]] = {}
        self.missing_targets: dict[str, int] = {}
        self.invalid_pairs = 0
        self.model_counts = [0, 0, 0, 0]
        self.baseline_counts = [0, 0, 0, 0]
        self.candidates: list[tuple] = []
        self.max_error: float | None = None
        self.max_error_pairs = 0

    def add(self, row: dict) -> None:
        if row.get("target_status") != OBSERVED:
            status = row.get("target_status")
            self.missing_targets[status] = self.missing_targets.get(status, 0) + 1
            return
        if not _usable(row):
            self.invalid_pairs += 1
            return
        actual, median, baseline = row["actual"], row["median"], row["baseline"]
        model_error = abs(median - actual)
        baseline_error = abs(baseline - actual)
        inside = row["low"] <= actual <= row["high"]
        self.total.add(model_error, baseline_error, inside)
        step = (_parse_utc(row["target_hour"]) - _parse_utc(row["cutoff_at"])) // 3600
        self.horizons.setdefault(step, _Group()).add(model_error, baseline_error, inside)
        sums = self.elevators.setdefault(row["elevator_id"], [0.0, 0.0, 0])
        sums[0] += model_error
        sums[1] += baseline_error
        sums[2] += 1
        self._count(self.model_counts, actual, median < OUTAGE_THRESHOLD)
        self._count(self.baseline_counts, actual, baseline < OUTAGE_THRESHOLD)
        if self.max_error is None or model_error > self.max_error:
            self.max_error, self.max_error_pairs = model_error, 1
        elif model_error == self.max_error:
            self.max_error_pairs += 1
        if self.top_errors:
            self.candidates.append((-model_error, row["window_id"], row["target_hour"], actual, median, baseline, baseline_error))
            if len(self.candidates) > 4 * self.top_errors + 64:
                self._trim()

    @staticmethod
    def _count(counts: list[int], actual: int, predicted_outage: bool) -> None:
        outage = actual == 0
        # tp, fp, fn, tn
        counts[(0 if outage else 1) if predicted_outage else (2 if outage else 3)] += 1

    def _trim(self) -> None:
        self.candidates.sort()
        del self.candidates[self.top_errors :]

    def _largest_errors(self) -> list[dict]:
        self._trim()
        return [
            {
                "window_id": window_id,
                "target_hour": target_hour,
                "actual": actual,
                "median": median,
                "baseline": baseline,
                "abs_error": round(-negative_error, 4),
                "baseline_abs_error": baseline_error,
            }
            for negative_error, window_id, target_hour, actual, median, baseline, baseline_error in self.candidates
        ]

    def _bootstrap(self) -> dict:
        """Elevators are resampled whole: the hours of one elevator are not independent of each other."""
        interval = None
        clusters = list(self.elevators.values())
        if len(clusters) >= 2:
            rng = random.Random(self.seed)
            differences = []
            for _ in range(self.samples):
                model = baseline = 0.0
                for model_error, baseline_error, _ in rng.choices(clusters, k=len(clusters)):
                    model += model_error
                    baseline += baseline_error
                difference = relative_difference(model, baseline)
                if difference is not None:
                    differences.append(difference)
            if len(differences) >= self.samples // 2:
                differences.sort()
                low = differences[int(0.025 * (len(differences) - 1))]
                high = differences[int(math.ceil(0.975 * (len(differences) - 1)))]
                interval = [low, high]
        return {
            "method": "bootstrap over elevators",
            "elevators": len(clusters),
            "samples": self.samples,
            "seed": self.seed,
            "relative_difference_ci95": interval,
        }

    def result(self) -> dict:
        summary = self.total.summary()
        tp, fp, fn, tn = self.model_counts
        outages = tp + fn
        return {
            "pairs": summary["pairs"],
            "mae": summary["mae"],
            "coverage": summary["coverage"],
            "outage": {
                "threshold": OUTAGE_THRESHOLD,
                "rule": "outage predicted when median < threshold; actual outage is 0",
                "observations": outages,
                "available_observations": summary["pairs"] - outages,
                "model": outage_scores(*self.model_counts),
                "baseline": outage_scores(*self.baseline_counts),
            },
            "by_horizon": [{"hours_after_cutoff": step, **self.horizons[step].summary()} for step in sorted(self.horizons)],
            "largest_errors": self._largest_errors(),
            "largest_errors_tied": None
            if self.max_error is None
            else {"abs_error": round(self.max_error, 4), "pairs": self.max_error_pairs},
            "uncertainty": self._bootstrap(),
            "excluded": {
                "missing_targets": dict(sorted(self.missing_targets.items())),
                INVALID_PAIR: self.invalid_pairs,
            },
        }


def evaluate(rows, top_errors: int = DEFAULT_TOP_ERRORS, samples: int = BOOTSTRAP_SAMPLES, seed: int = BOOTSTRAP_SEED) -> dict:
    accumulator = Accumulator(top_errors, samples, seed)
    for row in rows:
        accumulator.add(row)
    return accumulator.result()
