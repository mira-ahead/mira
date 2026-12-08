import argparse
import gzip
import hashlib
import json
import os
import sys

# Run as a script, the package root (ml/) is not on sys.path yet.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from evaluation.eval_dataset import serialize
from evaluation.metrics import evaluate
from evaluation.report import REPORT_PATH, check, render, write_report

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = os.path.dirname(ROOT)


def read_run(directory: str):
    with open(os.path.join(directory, "manifest.json")) as file:
        manifest = json.load(file)
    return manifest


def read_predictions(directory: str):
    with gzip.open(os.path.join(directory, "predictions.jsonl.gz"), "rt") as file:
        for line in file:
            yield json.loads(line)


def read_failures(directory: str):
    with open(os.path.join(directory, "failures.jsonl")) as file:
        for line in file:
            if line.strip():
                yield json.loads(line)


def verified(rows, manifest: dict):
    """Yield the rows, then fail if they are not the predictions the manifest hashes (same serialization as run_backtest)."""
    digest = hashlib.sha256()
    for row in rows:
        digest.update((serialize(row) + "\n").encode())
        yield row
    if digest.hexdigest() != manifest["predictions_sha256"]:
        raise ValueError("the predictions do not match predictions_sha256 in the manifest")


def store_directory(directory: str, client=None, top_errors: int = 20) -> str | None:
    """Compute the metrics of a finished replay and store the run. Returns the run id, None if already stored."""
    from evaluation.store import store_run

    manifest = read_run(directory)
    metrics = evaluate(verified(read_predictions(directory), manifest), top_errors=top_errors)
    problems = check(metrics, manifest)
    if problems:
        raise ValueError("the rows do not match the manifest: " + "; ".join(problems))
    if client is None:
        from evaluation.build_eval_dataset import connect

        client = connect()
    return store_run(client, manifest, metrics, read_predictions(directory), read_failures(directory))


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Compute the backtest metrics, write the Markdown report, optionally store the run in ClickHouse.")
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--run", help="directory written by run_backtest.py")
    source.add_argument("--from-clickhouse", metavar="RUN_ID", help="recompute from a run stored in ClickHouse")
    parser.add_argument("--report", default=os.path.join(REPO, REPORT_PATH), help=f"Markdown report to write, default {REPORT_PATH}")
    parser.add_argument("--store", action="store_true", help="store the run in ClickHouse (needs --run)")
    parser.add_argument("--top-errors", type=int, default=20, help="number of largest errors to list")
    args = parser.parse_args(argv)
    if args.store and not args.run:
        parser.error("--store needs --run")
    return args


def main(argv=None):
    args = parse_args(argv)
    client = None
    if args.from_clickhouse:
        from evaluation.build_eval_dataset import connect
        from evaluation.store import load_manifest, read_predictions as read_stored

        client = connect()
        manifest = load_manifest(client, args.from_clickhouse)
        rows = read_stored(client, args.from_clickhouse, manifest["model"])
    else:
        manifest = read_run(args.run)
        rows = read_predictions(args.run)
    try:
        metrics = evaluate(verified(rows, manifest), top_errors=args.top_errors)
    except ValueError as error:
        print(f"error: {error}, nothing written", file=sys.stderr)
        sys.exit(1)
    problems = check(metrics, manifest)
    if problems:
        print("error: the rows do not match the manifest, nothing written: " + "; ".join(problems), file=sys.stderr)
        sys.exit(1)
    if args.store:
        run = store_directory(args.run, top_errors=args.top_errors)
        print(f"stored run {run}" if run else "this run is already stored, nothing inserted", file=sys.stderr)
    if args.run:
        with open(os.path.join(args.run, "metrics.json"), "w") as file:
            json.dump(metrics, file, indent=2, sort_keys=True)
            file.write("\n")
    write_report(args.report, render(metrics, manifest))
    print(f"report written to {args.report}", file=sys.stderr)


if __name__ == "__main__":
    main()
