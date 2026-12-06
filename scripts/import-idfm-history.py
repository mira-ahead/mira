#!/usr/bin/env python3
import base64
import json
import os
import pathlib
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
ENV_FILE = ROOT / "apps" / "server" / ".env"


def env_value(name: str) -> str:
    if os.environ.get(name):
        return os.environ[name]
    for line in ENV_FILE.read_text().splitlines():
        key, separator, value = line.partition("=")
        if separator and key.strip() == name:
            return value.strip().strip('"').strip("'")
    sys.exit(f"Missing {name} in {ENV_FILE}")


def clickhouse(query: str, body: bytes = b"") -> str:
    url = env_value("CLICKHOUSE_URL").rstrip("/")
    credentials = f"{env_value('CLICKHOUSE_INGEST_USER')}:{env_value('CLICKHOUSE_INGEST_PASSWORD')}"
    request = urllib.request.Request(
        f"{url}/?{urllib.parse.urlencode({'query': query})}",
        data=body,
        headers={"Authorization": "Basic " + base64.b64encode(credentials.encode()).decode()},
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            return response.read().decode()
    except urllib.error.HTTPError as error:
        sys.exit(f"ClickHouse {error.code}: {error.read().decode()[:500]}")


def fetched_at(snapshot: dict) -> int:
    return int(datetime.fromisoformat(snapshot["fetched_at"]).timestamp())


def rows(snapshot: dict) -> bytes:
    return "\n".join(
        json.dumps(
            {
                "fetched_at": fetched_at(snapshot),
                "payload": json.dumps(record, ensure_ascii=False, separators=(",", ":")),
            },
            ensure_ascii=False,
        )
        for record in snapshot["records"]
    ).encode()


def main() -> None:
    if len(sys.argv) not in (2, 3) or (len(sys.argv) == 3 and sys.argv[2] != "--dry-run"):
        sys.exit("Usage: import-idfm-history.py <data/raw folder> [--dry-run]")
    folder = pathlib.Path(sys.argv[1])
    dry_run = len(sys.argv) == 3

    loaded = {
        int(line)
        for line in clickhouse("SELECT DISTINCT toUnixTimestamp(fetched_at) FROM lift_status_raw FORMAT TSV").splitlines()
    }

    for path in sorted(folder.glob("etat-ascenseurs_*.json")):
        snapshot = json.loads(path.read_text())
        if len(snapshot["records"]) != snapshot["count"]:
            sys.exit(f"{path.name}: {len(snapshot['records'])} records, count says {snapshot['count']}")
        if fetched_at(snapshot) in loaded:
            print(f"{path.name}: already loaded")
            continue
        if not dry_run:
            clickhouse("INSERT INTO lift_status_raw FORMAT JSONEachRow", rows(snapshot))
        print(f"{path.name}: {'would insert' if dry_run else 'inserted'} {snapshot['count']} rows")


if __name__ == "__main__":
    main()
