import io
import json
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from evaluation.backtest import (
    FORECAST_ERROR,
    INVALID_FORECAST,
    Failure,
    ReplayAborted,
    baseline_value,
    forecast_windows,
    replay,
    to_item,
)
from evaluation.eval_dataset import HOUR, NO_READING, OBSERVED, build_window, cutoff_timestamp, group_readings, iso_utc

DAY = date(2017, 3, 1)
CUTOFF = cutoff_timestamp(DAY)


def fake_forecast(items, horizon, model=None):
    return [
        {"id": item["id"], "low": [0.1] * horizon, "median": [0.5] * horizon, "high": [0.9] * horizon}
        for item in items
    ]


def run(readings, forecast_fn=fake_forecast, start=DAY, end=DAY):
    series = group_readings(readings)
    predictions, failures = [], []
    summary, _ = replay(series, start, end, forecast_fn, "m", predictions.append, failures.append)
    return summary, predictions, failures


def readings_for(elevator, points):
    return [(elevator, ts, value) for ts, value in points]


class Baseline(unittest.TestCase):
    def test_is_the_last_known_status_before_the_cutoff(self):
        series = group_readings(readings_for("E", [(CUTOFF - 5 * HOUR, 1), (CUTOFF - 2 * HOUR, 0), (CUTOFF + HOUR, 1)]))
        window = build_window("E", series["E"], CUTOFF)
        self.assertEqual(baseline_value(window), 0)

    def test_never_reads_data_after_the_cutoff(self):
        before = [(CUTOFF - 3 * HOUR, 1), (CUTOFF + 2 * HOUR, 1)]
        flipped = [(CUTOFF - 3 * HOUR, 1), (CUTOFF + 2 * HOUR, 0), (CUTOFF + 10 * HOUR, 0)]
        _, rows_a, _ = run(readings_for("E", before))
        _, rows_b, _ = run(readings_for("E", flipped))
        self.assertEqual({row["baseline"] for row in rows_a + rows_b}, {1})
        self.assertEqual({row["baseline_read_at"] for row in rows_a + rows_b}, {iso_utc(CUTOFF - 3 * HOUR)})

    def test_a_reading_at_the_cutoff_is_not_the_baseline(self):
        _, rows, _ = run(readings_for("E", [(CUTOFF - HOUR, 1), (CUTOFF, 0)]))
        self.assertEqual({row["baseline"] for row in rows}, {1})


class Inputs(unittest.TestCase):
    def test_timestral_only_receives_the_context_before_the_cutoff(self):
        seen = []

        def spy(items, horizon):
            seen.extend(items)
            return fake_forecast(items, horizon)

        readings = readings_for("E", [(CUTOFF - 3 * HOUR, 1), (CUTOFF + HOUR, 0), (CUTOFF + 5 * HOUR, 0)])
        run(readings, spy)
        self.assertEqual(seen, [{"id": f"E@{iso_utc(CUTOFF)}", "series": [1, 1, 1]}])

    def test_a_window_is_the_same_with_or_without_future_readings(self):
        past = [("E", CUTOFF - 3 * HOUR, 1), ("E", CUTOFF + HOUR, 1)]
        future = past + [("E", CUTOFF + 2 * HOUR, 0)]
        a = build_window("E", group_readings(past)["E"], CUTOFF)
        b = build_window("E", group_readings(future)["E"], CUTOFF)
        self.assertEqual(to_item(a), to_item(b))


class Predictions(unittest.TestCase):
    def test_24_hourly_rows_per_window_with_quantiles_and_baseline(self):
        _, rows, failures = run(readings_for("E", [(CUTOFF - HOUR, 1), (CUTOFF + 2 * HOUR, 0)]))
        self.assertEqual(failures, [])
        self.assertEqual(len(rows), 24)
        self.assertEqual(rows[0]["target_hour"], iso_utc(CUTOFF))
        self.assertEqual(rows[23]["target_hour"], iso_utc(CUTOFF + 23 * HOUR))
        first = rows[0]
        self.assertEqual((first["low"], first["median"], first["high"]), (0.1, 0.5, 0.9))
        self.assertEqual((first["elevator_id"], first["cutoff_at"], first["model"]), ("E", iso_utc(CUTOFF), "m"))

    def test_unobserved_hours_stay_explicit(self):
        _, rows, _ = run(readings_for("E", [(CUTOFF - HOUR, 1), (CUTOFF + 2 * HOUR, 0)]))
        self.assertEqual(rows[2]["actual"], 0)
        self.assertEqual(rows[2]["target_status"], OBSERVED)
        self.assertIsNone(rows[0]["actual"])
        self.assertEqual(rows[0]["target_status"], NO_READING)

    def test_excluded_windows_are_not_replayed(self):
        summary, rows, failures = run(readings_for("E", [(CUTOFF - HOUR, 1)]))
        self.assertEqual((rows, failures), ([], []))
        self.assertEqual(summary.dataset.excluded_windows["no_observed_target"], 1)

    def test_one_window_per_elevator_and_day_in_order(self):
        readings = []
        for elevator in ("B", "A"):
            for day in range(2):
                base = CUTOFF + day * 24 * HOUR
                readings += readings_for(elevator, [(base - HOUR, 1), (base + 3 * HOUR, 1)])
        summary, rows, _ = run(readings, end=date(2017, 3, 2))
        order = [(row["cutoff_at"], row["elevator_id"]) for row in rows[::24]]
        self.assertEqual(order, sorted(order))
        self.assertEqual(len(order), 4)
        self.assertEqual(summary.forecast_windows, 4)


class Failures(unittest.TestCase):
    readings = readings_for("A", [(CUTOFF - HOUR, 1), (CUTOFF + 2 * HOUR, 0)]) + readings_for(
        "B", [(CUTOFF - HOUR, 0), (CUTOFF + 3 * HOUR, 0), (CUTOFF + 4 * HOUR, 0)]
    )

    def test_a_failed_call_is_recorded_and_not_replaced_by_the_baseline(self):
        def flaky(items, horizon):
            if any(item["id"].startswith("B@") for item in items):
                raise RuntimeError("model crashed")
            return fake_forecast(items, horizon)

        summary, rows, failures = run(self.readings, flaky)
        self.assertEqual({row["elevator_id"] for row in rows}, {"A"})
        self.assertEqual(len(failures), 1)
        failure = failures[0]
        self.assertEqual((failure["elevator_id"], failure["reason"]), ("B", FORECAST_ERROR))
        self.assertIn("model crashed", failure["detail"])
        self.assertEqual(failure["observed_hours_without_prediction"], 2)
        self.assertEqual(summary.scored_hours, 1)
        self.assertEqual(summary.scored_hours_without_prediction, 2)
        self.assertEqual(summary.failed_windows[FORECAST_ERROR], 1)

    def test_a_malformed_forecast_is_a_failed_window(self):
        def short(items, horizon):
            return [{"id": item["id"], "low": [0.1], "median": [0.5], "high": [0.9]} for item in items]

        _, rows, failures = run(self.readings, short)
        self.assertEqual(rows, [])
        self.assertEqual({failure["reason"] for failure in failures}, {INVALID_FORECAST})

    def test_a_non_finite_value_is_a_failed_window(self):
        def nan(items, horizon):
            return [{"id": item["id"], "low": [float("nan")] * 24, "median": [0.5] * 24, "high": [0.9] * 24} for item in items]

        _, rows, failures = run(self.readings, nan)
        self.assertEqual((rows, len(failures)), ([], 2))

    def test_a_missing_result_is_a_failed_window(self):
        windows = [
            build_window(e, group_readings(self.readings)[e], CUTOFF) for e in ("A", "B")
        ]
        outcomes = forecast_windows(windows, lambda items, horizon: fake_forecast(items[:1], horizon))
        self.assertIsInstance(outcomes[windows[1]["window_id"]], Failure)
        self.assertNotIsInstance(outcomes[windows[0]["window_id"]], Failure)

    def test_repeated_failures_abort_instead_of_failing_every_window(self):
        readings = []
        for elevator in "ABCDEFGH":
            readings += readings_for(elevator, [(CUTOFF - HOUR, 1), (CUTOFF + 2 * HOUR, 0)])
        calls = []

        def broken(items, horizon):
            calls.append(len(items))
            raise RuntimeError("cannot load model")

        with self.assertRaises(ReplayAborted):
            run(readings, broken)
        self.assertEqual(calls, [8, 1, 1, 1, 1, 1])

    def test_an_isolated_bad_window_does_not_abort(self):
        readings = []
        for elevator in "ABCDEFGH":
            readings += readings_for(elevator, [(CUTOFF - HOUR, 1), (CUTOFF + 2 * HOUR, 0)])

        def one_bad(items, horizon):
            if any(item["id"].startswith("C@") for item in items):
                raise RuntimeError("bad window")
            return fake_forecast(items, horizon)

        summary, rows, failures = run(readings, one_bad)
        self.assertEqual((len(failures), summary.forecast_windows), (1, 7))


class CliPublication(unittest.TestCase):
    output_names = ("predictions.jsonl.gz", "failures.jsonl", "manifest.json")

    def setUp(self):
        forecaster = SimpleNamespace(DEFAULT_MODEL="test-model", forecast_items=fake_forecast)
        with patch.dict(sys.modules, {"forecast": forecaster}):
            from evaluation import run_backtest

        self.cli = run_backtest
        self.output = Path(self.enterContext(TemporaryDirectory()))
        readings = [
            reading
            for elevator in "ABCDEF"
            for reading in readings_for(elevator, [(CUTOFF - HOUR, 1), (CUTOFF, 0)])
        ]
        self.enterContext(patch.object(
            sys, "argv", ["run_backtest.py", "--start", str(DAY), "--end", str(DAY), "--out", str(self.output)],
        ))
        self.enterContext(patch.object(self.cli, "connect"))
        self.enterContext(patch.object(self.cli, "read_rows", return_value=readings))
        self.enterContext(redirect_stdout(io.StringIO()))
        self.enterContext(redirect_stderr(io.StringIO()))
        with patch.object(self.cli, "forecast_items", side_effect=fake_forecast):
            self.cli.main()
        self.previous_outputs = self.published_outputs()

    def published_outputs(self):
        return {name: (self.output / name).read_bytes() for name in self.output_names}

    def test_store_flag_stores_the_completed_run(self):
        calls = []
        with patch("evaluation.report_backtest.store_directory", side_effect=lambda directory: calls.append(directory) or "run-1"):
            with patch.object(sys, "argv", ["run_backtest.py", "--start", str(DAY), "--end", str(DAY), "--out", str(self.output), "--store"]):
                with patch.object(self.cli, "forecast_items", side_effect=fake_forecast):
                    self.cli.main()
        self.assertEqual(calls, [str(self.output)])

    def test_without_the_store_flag_nothing_is_stored(self):
        with patch("evaluation.report_backtest.store_directory") as store:
            with patch.object(self.cli, "forecast_items", side_effect=fake_forecast):
                self.cli.main()
        store.assert_not_called()

    def test_abort_after_five_retries_preserves_previous_run(self):
        with patch.object(self.cli, "forecast_items", side_effect=RuntimeError("model unavailable")) as predict:
            with self.assertRaises(SystemExit) as error:
                self.cli.main()

        self.assertEqual(error.exception.code, 1)
        self.assertEqual([len(call.args[0]) for call in predict.call_args_list], [6, 1, 1, 1, 1, 1])
        self.assertEqual(self.published_outputs(), self.previous_outputs)

    def test_no_predictions_preserves_previous_run(self):
        with patch.object(self.cli, "forecast_items", return_value=[]):
            with self.assertRaises(SystemExit) as error:
                self.cli.main()

        self.assertEqual(error.exception.code, 2)
        self.assertEqual(self.published_outputs(), self.previous_outputs)

    def test_run_with_predictions_and_a_failed_window_is_published(self):
        def missing_one_window(items, horizon, model):
            return fake_forecast(items[1:], horizon)

        with patch.object(self.cli, "forecast_items", side_effect=missing_one_window):
            with self.assertRaises(SystemExit) as error:
                self.cli.main()

        self.assertEqual(error.exception.code, 2)
        outputs = self.published_outputs()
        manifest = json.loads(outputs["manifest.json"])
        self.assertEqual(manifest["prediction_rows"], 5 * 24)
        self.assertEqual(manifest["windows"]["failed"], 1)
        self.assertEqual(json.loads(outputs["failures.jsonl"])["elevator_id"], "A")


if __name__ == "__main__":
    unittest.main()
