import argparse
import gzip
import hashlib
import json
import os
import re
import sys
from datetime import date
from functools import partial

# Run as a script, the package root (ml/) is not on sys.path yet.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from evaluation.backtest import ReplayAborted, replay
from evaluation.build_eval_dataset import (
    DEFAULT_END,
    DEFAULT_START,
    ROOT,
    connect,
    fingerprint,
    read_bounds,
    read_rows,
    warn_if_outside_source,
)
from evaluation.eval_dataset import group_readings, serialize
from forecast import DEFAULT_MODEL, forecast_items


def parse_args():
    parser = argparse.ArgumentParser(description="Replay historical 24-hour forecasts with Timestral and a persistence baseline.")
    parser.add_argument("--start", type=date.fromisoformat, default=DEFAULT_START, help="first cutoff date, inclusive")
    parser.add_argument("--end", type=date.fromisoformat, default=DEFAULT_END, help="last cutoff date, inclusive")
    parser.add_argument("--model", default=DEFAULT_MODEL, help="Timestral model, default: the production model")
    parser.add_argument("--out", help="output directory")
    parser.add_argument("--store", action="store_true", help="once the replay is complete, store the run in ClickHouse (backtest_runs and its per-window tables)")
    args = parser.parse_args()
    if args.start > args.end:
        parser.error("--start must not be after --end")
    slug = re.sub(r"[^A-Za-z0-9.]+", "-", args.model).strip("-").lower()
    args.out = args.out or os.path.join(ROOT, "out", f"backtest-{slug}-{args.start}_{args.end}")
    return args


def log_progress(day, summary):
    print(
        f"{day}: {summary.forecast_windows} windows forecast, {sum(summary.failed_windows.values())} failed",
        file=sys.stderr,
    )


def main():
    args = parse_args()
    os.makedirs(args.out, exist_ok=True)
    rows = read_rows(connect(), args.start, args.end)
    warn_if_outside_source(rows, args.start, args.end)
    series = group_readings(rows)

    paths = {name: os.path.join(args.out, name) for name in ("predictions.jsonl.gz", "failures.jsonl", "manifest.json")}
    for path in paths.values():
        if os.path.exists(path + ".partial"):
            os.remove(path + ".partial")

    predictions_digest = hashlib.sha256()
    try:
        with open(paths["predictions.jsonl.gz"] + ".partial", "wb") as raw, gzip.GzipFile(
            filename="", fileobj=raw, mode="wb", mtime=0
        ) as predictions, open(paths["failures.jsonl"] + ".partial", "w") as failures:

            def write_prediction(row):
                line = (serialize(row) + "\n").encode()
                predictions_digest.update(line)
                predictions.write(line)

            def write_failure(record):
                failures.write(serialize(record) + "\n")

            summary, windows_sha256 = replay(
                series,
                args.start,
                args.end,
                partial(forecast_items, model=args.model),
                args.model,
                write_prediction,
                write_failure,
                progress=log_progress,
            )
    except ReplayAborted as error:
        print(f"error: replay aborted, the previous run's outputs are kept, this run's are left as *.partial and incomplete: {error}", file=sys.stderr)
        sys.exit(1)
    manifest = summary.manifest(args.start, args.end, len(series), args.model)
    manifest["dataset"]["windows_sha256"] = windows_sha256
    manifest["predictions_sha256"] = predictions_digest.hexdigest()
    manifest["source"] = {"tables": ["dispotrains_readings", "elevator_id_map", "dispotrains_manual_matches"], **fingerprint(rows), **read_bounds(rows)}
    with open(paths["manifest.json"] + ".partial", "w") as file:
        json.dump(manifest, file, indent=2, sort_keys=True)
        file.write("\n")
    if not manifest["prediction_rows"]:
        print("error: no predictions were produced, the previous run's outputs are kept", file=sys.stderr)
        sys.exit(2)
    for path in paths.values():
        os.replace(path + ".partial", path)
    print(json.dumps(manifest, indent=2, sort_keys=True))
    if args.store:
        from evaluation.report_backtest import store_directory

        run = store_directory(args.out)
        print(f"stored run {run}" if run else "this run is already stored, nothing inserted", file=sys.stderr)
    if manifest["windows"]["failed"]:
        print(f"error: {manifest['windows']['failed']} windows failed, see failures.jsonl", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
