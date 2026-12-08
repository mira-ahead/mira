import gzip
import hashlib
import io
import json
import re
import threading
import time
import unittest
from contextlib import redirect_stderr
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import MagicMock, patch

from evaluation import report_backtest
from evaluation import store
from evaluation.eval_dataset import serialize
from evaluation.metrics import evaluate
from evaluation.report import check, render, verdict
from evaluation.test_metrics import FIXTURE, row

MANIFEST = {
    "model": "mistralai/Timestral-5M",
    "horizon_hours": 24,
    "dataset": {
        "start_date": "2017-03-01",
        "end_date": "2017-03-01",
        "context_days": 14,
        "elevator_count": 1,
        "window_count": 1,
        "excluded_windows": {"no_context_reading": 1, "stale_context": 2, "no_observed_target": 3},
        "target_hours": {
            "total": 24,
            "eligible": 4,
            "missing": 20,
            "missing_by_reason": {"no_reading": 20, "unknown": 0, "ambiguous": 0},
        },
        "windows_sha256": "w" * 64,
    },
    "windows": {"replayed": 3, "forecast": 2, "failed": 1, "failed_by_reason": {"forecast_error": 1, "invalid_forecast": 0}},
    "prediction_rows": 4,
    "observed_hours": {"with_prediction": 4, "without_prediction": 7},
    "predictions_sha256": "abcdef0123456789" * 4,
    "source": {"rows": 10, "first_read_at": "2017-02-15T07:10:00Z", "last_read_at": "2017-03-01T19:20:00Z", "sha256": "s" * 64},
}


FAILURE = {
    "window_id": "E1@2017-03-02T05:00:00Z",
    "elevator_id": "E1",
    "cutoff_at": "2017-03-02T05:00:00Z",
    "reason": "forecast_error",
    "detail": "boom",
    "observed_hours_without_prediction": 7,
}


def baseline_wins():
    return [row(1, 0.5, 1), row(0, 0.5, 0), row(1, 0.9, 0)]


class Verdict(unittest.TestCase):
    def test_a_lower_mae_is_reported_as_lower_with_the_absolute_gap(self):
        text = verdict(evaluate(FIXTURE))
        self.assertIn("lower", text)
        self.assertIn("0.1750", text)

    def test_never_implies_improvement_when_the_baseline_wins(self):
        metrics = evaluate(baseline_wins())
        self.assertGreater(metrics["mae"]["relative_difference"], 0)
        text = render(metrics, MANIFEST)
        self.assertIn("Timestral did not beat persistence", text)
        self.assertNotIn("Timestral's MAE is lower", text)
        self.assertNotIn("improve", text.lower())

    def test_undefined_difference_is_said_to_be_undefined(self):
        self.assertIn("undefined", verdict(evaluate([])))


class Render(unittest.TestCase):
    def setUp(self):
        self.text = render(evaluate(FIXTURE), MANIFEST)

    def test_holds_the_numbers_the_acceptance_criteria_ask_for(self):
        for expected in ("0.3250", "0.5000", "-35.0 %", "75.0 %", "66.7 %", "100.0 %", "80.0 %"):
            self.assertIn(expected, self.text)

    def test_names_the_command_the_period_and_the_model(self):
        self.assertIn(
            "uv run --project ml python ml/evaluation/run_backtest.py --start 2017-03-01 --end 2017-03-01 --model mistralai/Timestral-5M", self.text
        )
        self.assertIn("ml/evaluation/report_backtest.py --run ml/out/backtest-mistralai-timestral-5m-2017-03-01_2017-03-01", self.text)

    def test_separates_history_from_present_day_reliability(self):
        self.assertIn("Historical findings, not present-day reliability", self.text)

    def test_reports_samples_failed_windows_and_excluded_pairs(self):
        self.assertIn("| of which outage observations | 2 |", self.text)
        self.assertIn("| of which available observations | 2 |", self.text)
        self.assertIn("| Failed windows | 1 (forecast_error 1, invalid_forecast 0) |", self.text)
        self.assertIn("Observed hours of failed windows: 7", self.text)
        self.assertIn("Missing targets, not scored | 20", self.text)

    def test_lists_the_largest_misses_and_the_horizon_breakdown(self):
        self.assertIn("## Largest misses", self.text)
        self.assertIn("`E1@2017-03-01T05:00:00Z` | 2017-03-01T07:00:00Z | 1 | 0.4000", self.text)
        self.assertIn("| 3 | 1 |", self.text)

    def test_has_a_readme_summary(self):
        self.assertRegex(self.text, r"## Summary for the README\n\n> .+")

    def test_is_deterministic(self):
        self.assertEqual(self.text, render(evaluate(FIXTURE), MANIFEST))

    def test_empty_run_renders_without_scores(self):
        text = render(evaluate([]), {**MANIFEST, "prediction_rows": 0})
        self.assertIn("Relative MAE difference: n/a", text)
        self.assertNotRegex(text.lower(), r"\bnan\b")


class Check(unittest.TestCase):
    def test_rows_that_match_the_manifest_pass(self):
        self.assertEqual(check(evaluate(FIXTURE), MANIFEST), [])

    def test_missing_rows_are_caught(self):
        self.assertTrue(check(evaluate(FIXTURE[:3]), MANIFEST))


class FakeClient:
    def __init__(self, existing=False, leftovers=False):
        self.existing = existing
        self.leftovers = leftovers
        self.commands = []
        self.inserts = []

    def command(self, statement, parameters=None):
        self.commands.append(statement)

    def query(self, statement, parameters=None):
        result = MagicMock()
        leftover = self.leftovers and ("FROM backtest_predictions" in statement or "FROM backtest_failures" in statement)
        result.result_rows = [[1 if (self.existing or leftover) else 0]]
        return result

    def insert(self, table, rows, column_names):
        self.inserts.append((table, rows, column_names))


class Store(unittest.TestCase):
    def setUp(self):
        self.metrics = evaluate(FIXTURE)
        self.when = datetime(2026, 12, 8, 12, 0, tzinfo=timezone.utc)

    def test_iso_reads_naive_driver_datetimes_as_utc_whatever_the_local_zone(self):
        with patch.dict("os.environ", {"TZ": "Europe/Paris"}):
            time.tzset()
            self.assertEqual(store.iso(datetime(2017, 3, 1, 5, 0)), "2017-03-01T05:00:00Z")
        time.tzset()
        aware = datetime(2017, 3, 1, 6, 0, tzinfo=timezone.utc)
        self.assertEqual(store.iso(aware), "2017-03-01T06:00:00Z")

    def test_run_id_is_stable_and_names_period_model_and_predictions(self):
        self.assertEqual(store.run_id(MANIFEST), "2017-03-01_2017-03-01-mistralai-timestral-5m-abcdef012345")

    def test_a_completed_replay_writes_a_traceable_run_row_last(self):
        client = FakeClient()
        run = store.store_run(client, MANIFEST, self.metrics, iter(FIXTURE), iter([FAILURE]), created_at=self.when)
        self.assertEqual(run, store.run_id(MANIFEST))
        self.assertEqual([table for table, _, _ in client.inserts], ["backtest_predictions", "backtest_failures", "backtest_runs"])
        _, rows, columns = client.inserts[-1]
        values = dict(zip(columns, rows[0]))
        self.assertEqual(values["run_id"], run)
        self.assertEqual(values["model"], "mistralai/Timestral-5M")
        self.assertEqual((values["context_hours"], values["horizon_hours"]), (336, 24))
        self.assertEqual(values["created_at"], self.when)
        self.assertEqual(values["pairs"], 4)
        self.assertAlmostEqual(values["relative_mae_difference"], -0.35)
        self.assertEqual(values["predictions_sha256"], MANIFEST["predictions_sha256"])
        self.assertEqual(json.loads(values["dataset_coverage"])["windows"]["failed"], 1)
        self.assertEqual(json.loads(values["metrics"])["pairs"], 4)

    def test_never_writes_to_the_live_forecasts_table(self):
        client = FakeClient()
        store.store_run(client, MANIFEST, self.metrics, iter(FIXTURE), iter([FAILURE]), created_at=self.when)
        tables = {table for table, _, _ in client.inserts}
        self.assertNotIn("forecasts", tables)
        self.assertFalse([statement for statement in client.commands if re.search(r"\bforecasts\b", statement)])

    def test_tables_are_created_from_the_sql_file(self):
        client = FakeClient()
        store.store_run(client, MANIFEST, self.metrics, iter(FIXTURE), iter([FAILURE]), created_at=self.when)
        created = [statement for statement in client.commands if statement.startswith("CREATE TABLE")]
        self.assertEqual(len(created), 3)
        for name in ("backtest_runs", "backtest_predictions", "backtest_failures"):
            self.assertTrue(any(name in statement for statement in created), name)

    def test_nothing_is_deleted_when_there_are_no_leftovers(self):
        client = FakeClient()
        store.store_run(client, MANIFEST, self.metrics, iter(FIXTURE), iter([FAILURE]), created_at=self.when)
        self.assertFalse([statement for statement in client.commands if "DELETE" in statement])

    def test_leftovers_of_an_interrupted_attempt_are_deleted_first(self):
        client = FakeClient(leftovers=True)
        store.store_run(client, MANIFEST, self.metrics, iter(FIXTURE), iter([FAILURE]), created_at=self.when)
        self.assertEqual(len([statement for statement in client.commands if "DELETE" in statement]), 2)

    def test_a_stored_run_is_not_inserted_twice(self):
        client = FakeClient(existing=True)
        self.assertIsNone(store.store_run(client, MANIFEST, self.metrics, iter(FIXTURE), iter([FAILURE]), created_at=self.when))
        self.assertEqual(client.inserts, [])

    def test_a_row_count_that_disagrees_with_the_manifest_leaves_no_run_row(self):
        client = FakeClient()
        with self.assertRaises(RuntimeError):
            store.store_run(client, MANIFEST, self.metrics, iter(FIXTURE[:3]), iter([FAILURE]), created_at=self.when)
        self.assertNotIn("backtest_runs", [table for table, _, _ in client.inserts])

    def test_failures_are_stored_with_the_run(self):
        client = FakeClient()
        store.store_run(client, MANIFEST, self.metrics, iter(FIXTURE), iter([FAILURE]), created_at=self.when)
        table, rows, _ = next(insert for insert in client.inserts if insert[0] == "backtest_failures")
        self.assertEqual(rows[0][1:3], ["E1@2017-03-02T05:00:00Z", "E1"])

    def test_an_empty_failure_log_is_refused_when_the_manifest_lists_a_failed_window(self):
        client = FakeClient()
        with self.assertRaisesRegex(RuntimeError, "failed windows"):
            store.store_run(client, MANIFEST, self.metrics, iter(FIXTURE), iter([]), created_at=self.when)
        self.assertNotIn("backtest_runs", [table for table, _, _ in client.inserts])

    def test_two_simultaneous_imports_of_one_run_store_it_once(self):
        class SharedClient(FakeClient):
            def query(self, statement, parameters=None):
                result = MagicMock()
                runs = sum(len(rows) for table, rows, _ in self.inserts if table == "backtest_runs")
                result.result_rows = [[runs if "FROM backtest_runs" in statement else 0]]
                return result

            def insert(self, table, rows, column_names):
                time.sleep(0.05)
                super().insert(table, rows, column_names)

        client = SharedClient()
        results = []

        def attempt():
            results.append(store.store_run(client, MANIFEST, self.metrics, iter(FIXTURE), iter([FAILURE]), created_at=self.when))

        threads = [threading.Thread(target=attempt) for _ in range(2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.assertEqual(sorted(results, key=lambda value: value is None), [store.run_id(MANIFEST), None])
        self.assertEqual(sum(len(rows) for table, rows, _ in client.inserts if table == "backtest_runs"), 1)
        self.assertEqual(sum(len(rows) for table, rows, _ in client.inserts if table == "backtest_predictions"), 4)


def manifest_for(rows):
    digest = hashlib.sha256()
    for item in rows:
        digest.update((serialize(item) + "\n").encode())
    return {**MANIFEST, "predictions_sha256": digest.hexdigest()}


class Cli(unittest.TestCase):
    def write_run(self, directory: Path, rows, manifest=None):
        with gzip.open(directory / "predictions.jsonl.gz", "wt") as file:
            for item in rows:
                file.write(json.dumps(item) + "\n")
        (directory / "failures.jsonl").write_text(json.dumps(FAILURE) + "\n")
        (directory / "manifest.json").write_text(json.dumps(manifest or manifest_for(FIXTURE)))

    def test_writes_the_report_and_metrics_from_saved_predictions(self):
        with TemporaryDirectory() as tmp:
            directory = Path(tmp)
            self.write_run(directory, FIXTURE)
            target = directory / "nested" / "report.md"
            with redirect_stderr(io.StringIO()):
                report_backtest.main(["--run", str(directory), "--report", str(target)])
            self.assertEqual(target.read_text(), render(evaluate(FIXTURE), manifest_for(FIXTURE)))
            self.assertEqual(json.loads((directory / "metrics.json").read_text())["pairs"], 4)

    def test_refuses_rows_that_do_not_match_the_manifest(self):
        with TemporaryDirectory() as tmp:
            directory = Path(tmp)
            self.write_run(directory, FIXTURE[:2])
            target = directory / "report.md"
            with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
                report_backtest.main(["--run", str(directory), "--report", str(target)])
            self.assertEqual(error.exception.code, 1)
            self.assertFalse(target.exists())

    def test_refuses_predictions_that_are_not_the_ones_the_manifest_hashes(self):
        with TemporaryDirectory() as tmp:
            directory = Path(tmp)
            edited = [dict(item) for item in FIXTURE]
            edited[0]["median"] = 0.1
            self.write_run(directory, edited)
            client = FakeClient()
            with patch("evaluation.build_eval_dataset.connect", return_value=client), redirect_stderr(io.StringIO()):
                with self.assertRaises(SystemExit):
                    report_backtest.main(["--run", str(directory), "--report", str(directory / "r.md"), "--store"])
                with self.assertRaises(ValueError):
                    report_backtest.store_directory(str(directory), client=client)
            self.assertEqual(client.inserts, [])
            self.assertFalse((directory / "r.md").exists())

    def test_store_flag_stores_the_run(self):
        with TemporaryDirectory() as tmp:
            directory = Path(tmp)
            self.write_run(directory, FIXTURE)
            client = FakeClient()
            with patch("evaluation.build_eval_dataset.connect", return_value=client), redirect_stderr(io.StringIO()):
                report_backtest.main(["--run", str(directory), "--report", str(directory / "r.md"), "--store"])
            self.assertEqual(client.inserts[-1][0], "backtest_runs")


if __name__ == "__main__":
    unittest.main()
