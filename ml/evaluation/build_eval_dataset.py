import argparse
import gzip
import hashlib
import json
import os
import sys
from datetime import date
from urllib.parse import urlparse

# Run as a script, the package root (ml/) is not on sys.path yet.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from evaluation.eval_dataset import (
    Summary,
    build_window,
    cutoff_timestamp,
    days_between,
    group_readings,
    iso_utc,
    read_span,
    serialize,
)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_START = date(2017, 1, 1)
DEFAULT_END = date(2017, 12, 31)

READINGS_QUERY = """
SELECT
	map.elevator_id AS elevator_id,
	toUnixTimestamp(readings.read_at) AS ts,
	multiIf(
		readings.state = 'Disponible', 1,
		readings.state IN ('Inconnu ce jour', 'Information non disponible'), NULL,
		0
	) AS available
FROM default.dispotrains_readings AS readings
INNER JOIN default.elevator_id_map AS map ON map.dispotrains_id = readings.elevator_id
LEFT JOIN default.dispotrains_manual_matches AS manual ON manual.dispotrains_id = map.dispotrains_id
WHERE map.elevator_id != ''
	AND (map.match IN ('exact', 'name') OR (map.match = 'manual' AND manual.confidence = 'high'))
	AND toUnixTimestamp(readings.read_at) >= {since:UInt32}
	AND toUnixTimestamp(readings.read_at) < {until:UInt32}
ORDER BY elevator_id, ts, available
"""


def load_env(path):
    if not os.path.exists(path):
        return
    with open(path) as file:
        for line in file:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip("'\""))


def connect():
    import clickhouse_connect

    load_env(os.path.join(ROOT, ".env"))
    load_env(os.path.join(ROOT, "..", "apps", "server", ".env"))
    if "CLICKHOUSE_HOST" in os.environ:
        return clickhouse_connect.get_client(
            host=os.environ["CLICKHOUSE_HOST"],
            port=int(os.environ["CLICKHOUSE_PORT"]),
            username=os.environ["CLICKHOUSE_USER"],
            password=os.environ["CLICKHOUSE_PASSWORD"],
            secure=True,
        )
    url = urlparse(os.environ["CLICKHOUSE_URL"])
    secure = url.scheme == "https"
    return clickhouse_connect.get_client(
        host=url.hostname,
        port=url.port or (443 if secure else 80),
        username=os.environ["CLICKHOUSE_USER"],
        password=os.environ["CLICKHOUSE_PASSWORD"],
        secure=secure,
    )


def read_rows(client, start, end):
    since, until = read_span(start, end)
    result = client.query(READINGS_QUERY, parameters={"since": since, "until": until})
    return result.result_rows


def fingerprint(rows):
    digest = hashlib.sha256()
    for elevator_id, timestamp, available in rows:
        digest.update(f"{elevator_id},{timestamp},{available}\n".encode())
    return {"rows": len(rows), "sha256": digest.hexdigest()}


def read_bounds(rows):
    if not rows:
        return {"first_read_at": None, "last_read_at": None}
    timestamps = [row[1] for row in rows]
    return {"first_read_at": iso_utc(min(timestamps)), "last_read_at": iso_utc(max(timestamps))}


def warn_if_outside_source(rows, start, end):
    bounds = read_bounds(rows)
    if not rows:
        print("warning: no source readings in the requested range", file=sys.stderr)
    elif cutoff_timestamp(start) < min(row[1] for row in rows) or cutoff_timestamp(end) > max(row[1] for row in rows):
        print(
            f"warning: requested cutoffs extend beyond the source readings ({bounds['first_read_at']} to {bounds['last_read_at']})",
            file=sys.stderr,
        )


def build(rows, start, end, windows_path):
    series = group_readings(rows)
    summary = Summary()
    digest = hashlib.sha256()
    cutoffs = [(day, cutoff_timestamp(day)) for day in days_between(start, end)]
    with open(windows_path, "wb") as raw:
        with gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as compressed:
            for _, cutoff in cutoffs:
                for elevator_id in sorted(series):
                    outcome = build_window(elevator_id, series[elevator_id], cutoff)
                    summary.record(elevator_id, outcome)
                    if isinstance(outcome, str):
                        continue
                    line = (serialize(outcome) + "\n").encode()
                    digest.update(line)
                    compressed.write(line)
    manifest = summary.manifest(start, end, len(series))
    manifest["windows_sha256"] = digest.hexdigest()
    return manifest


def parse_args():
    parser = argparse.ArgumentParser(description="Build the historical evaluation dataset from ClickHouse.")
    parser.add_argument("--start", type=date.fromisoformat, default=DEFAULT_START, help="first cutoff date, inclusive")
    parser.add_argument("--end", type=date.fromisoformat, default=DEFAULT_END, help="last cutoff date, inclusive")
    parser.add_argument("--out", help="output directory")
    args = parser.parse_args()
    if args.start > args.end:
        parser.error("--start must not be after --end")
    args.out = args.out or os.path.join(ROOT, "out", f"eval-{args.start}_{args.end}")
    return args


def main():
    args = parse_args()
    os.makedirs(args.out, exist_ok=True)
    rows = read_rows(connect(), args.start, args.end)
    manifest = build(rows, args.start, args.end, os.path.join(args.out, "windows.jsonl.gz"))
    warn_if_outside_source(rows, args.start, args.end)
    manifest["source"] = {
        "tables": ["dispotrains_readings", "elevator_id_map", "dispotrains_manual_matches"],
        "mapping": "match in (exact, name), or manual with confidence high",
        **fingerprint(rows),
        **read_bounds(rows),
    }
    with open(os.path.join(args.out, "manifest.json"), "w") as file:
        json.dump(manifest, file, indent=2, sort_keys=True)
        file.write("\n")
    print(json.dumps(manifest, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
