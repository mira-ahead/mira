"""Backtest storage in ClickHouse: one row in backtest_runs and the per-window results behind it.

The per-window rows go in first and the backtest_runs row last, so a run that is listed is complete.
Nothing here touches the live `forecasts` table.
"""

import fcntl
import json
import os
import re
import tempfile
from contextlib import contextmanager
from datetime import datetime, timezone
from itertools import islice

from evaluation.eval_dataset import CONTEXT_HOURS

SQL_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "apps", "server", "sql", "backtest.sql")
BATCH = 100_000

RUNS = "backtest_runs"
PREDICTIONS = "backtest_predictions"
FAILURES = "backtest_failures"

RUN_COLUMNS = [
    "run_id",
    "evaluation_start",
    "evaluation_end",
    "model",
    "context_hours",
    "horizon_hours",
    "created_at",
    "pairs",
    "mae_model",
    "mae_baseline",
    "relative_mae_difference",
    "windows_sha256",
    "predictions_sha256",
    "source_sha256",
    "dataset_coverage",
    "metrics",
]
PREDICTION_COLUMNS = [
    "run_id",
    "elevator_id",
    "window_id",
    "cutoff_at",
    "target_hour",
    "actual",
    "target_status",
    "low",
    "median",
    "high",
    "baseline",
    "baseline_read_at",
]
FAILURE_COLUMNS = ["run_id", "window_id", "elevator_id", "cutoff_at", "reason", "detail", "observed_hours_without_prediction"]


def model_slug(model: str) -> str:
    return re.sub(r"[^A-Za-z0-9.]+", "-", model).strip("-").lower()


def run_id(manifest: dict) -> str:
    """Same replay, same id: the id carries the period, the model and the hash of the predictions."""
    dataset = manifest["dataset"]
    return f"{dataset['start_date']}_{dataset['end_date']}-{model_slug(manifest['model'])}-{manifest['predictions_sha256'][:12]}"


def utc(value: str) -> datetime:
    return datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


def iso(value: datetime) -> str:
    """The driver returns DateTime('UTC') columns as naive datetimes: they are UTC, not local time."""
    value = value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)
    return value.strftime("%Y-%m-%dT%H:%M:%SZ")


def run_row(manifest: dict, metrics: dict, created_at: datetime) -> list:
    dataset = manifest["dataset"]
    mae = metrics["mae"]
    return [
        run_id(manifest),
        datetime.fromisoformat(dataset["start_date"]).date(),
        datetime.fromisoformat(dataset["end_date"]).date(),
        manifest["model"],
        CONTEXT_HOURS,
        manifest["horizon_hours"],
        created_at,
        metrics["pairs"],
        mae["model"],
        mae["baseline"],
        mae["relative_difference"],
        dataset["windows_sha256"],
        manifest["predictions_sha256"],
        manifest["source"]["sha256"],
        json.dumps(manifest, sort_keys=True),
        json.dumps(metrics, sort_keys=True),
    ]


def prediction_values(run: str, row: dict) -> list:
    return [
        run,
        row["elevator_id"],
        row["window_id"],
        utc(row["cutoff_at"]),
        utc(row["target_hour"]),
        row["actual"],
        row["target_status"],
        row["low"],
        row["median"],
        row["high"],
        row["baseline"],
        utc(row["baseline_read_at"]),
    ]


def failure_values(run: str, record: dict) -> list:
    return [
        run,
        record["window_id"],
        record["elevator_id"],
        utc(record["cutoff_at"]),
        record["reason"],
        record["detail"],
        record["observed_hours_without_prediction"],
    ]


def ensure_tables(client) -> None:
    with open(SQL_FILE) as file:
        statements = [statement.strip() for statement in re.sub(r"--[^\n]*", "", file.read()).split(";")]
    for statement in statements:
        if statement:
            client.command(statement)


def exists(client, run: str) -> bool:
    return client.query(f"SELECT count() FROM {RUNS} WHERE run_id = {{run:String}}", parameters={"run": run}).result_rows[0][0] > 0


def insert_batches(client, table: str, columns: list[str], rows) -> int:
    rows = iter(rows)
    total = 0
    while batch := list(islice(rows, BATCH)):
        client.insert(table, batch, column_names=columns)
        total += len(batch)
    return total


@contextmanager
def run_lock(run: str):
    """Serializes imports of one run on this machine. Other hosts rely on ReplacingMergeTree and FINAL reads."""
    path = os.path.join(tempfile.gettempdir(), f"mira-backtest-{re.sub(r'[^A-Za-z0-9._-]', '_', run)}.lock")
    with open(path, "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)


def store_run(client, manifest: dict, metrics: dict, predictions, failures, created_at: datetime | None = None) -> str | None:
    """Store one completed replay. Returns the run id, or None if this replay is already stored."""
    run = run_id(manifest)
    with run_lock(run):
        ensure_tables(client)
        if exists(client, run):
            return None
        for table in (PREDICTIONS, FAILURES):
            # Leftovers of an attempt that stopped before its backtest_runs row was written. Delete only if there are any.
            leftovers = client.query(f"SELECT count() FROM {table} WHERE run_id = {{run:String}}", parameters={"run": run}).result_rows[0][0]
            if leftovers:
                client.command(f"ALTER TABLE {table} DELETE WHERE run_id = {{run:String}} SETTINGS mutations_sync = 1", parameters={"run": run})
        stored = insert_batches(client, PREDICTIONS, PREDICTION_COLUMNS, (prediction_values(run, row) for row in predictions))
        stored_failures = insert_batches(client, FAILURES, FAILURE_COLUMNS, (failure_values(run, record) for record in failures))
        if stored != manifest["prediction_rows"]:
            raise RuntimeError(f"stored {stored} prediction rows, the manifest lists {manifest['prediction_rows']}")
        if stored_failures != manifest["windows"]["failed"]:
            raise RuntimeError(f"stored {stored_failures} failed windows, the manifest lists {manifest['windows']['failed']}")
        client.insert(RUNS, [run_row(manifest, metrics, created_at or datetime.now(timezone.utc))], column_names=RUN_COLUMNS)
    return run


def load_manifest(client, run: str) -> dict:
    rows = client.query(f"SELECT dataset_coverage FROM {RUNS} FINAL WHERE run_id = {{run:String}}", parameters={"run": run}).result_rows
    if not rows:
        raise LookupError(f"no run {run} in {RUNS}")
    return json.loads(rows[0][0])


def read_predictions(client, run: str, model: str):
    """The stored rows in file order, in the shape run_backtest.py writes them."""
    query = (
        f"SELECT {', '.join(PREDICTION_COLUMNS[1:])} FROM {PREDICTIONS} FINAL WHERE run_id = {{run:String}} "
        "ORDER BY cutoff_at, elevator_id, target_hour"
    )
    with client.query_rows_stream(query, parameters={"run": run}) as stream:
        for values in stream:
            row = dict(zip(PREDICTION_COLUMNS[1:], values), model=model)
            for key in ("cutoff_at", "target_hour", "baseline_read_at"):
                row[key] = iso(row[key])
            yield row
