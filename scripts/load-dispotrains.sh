#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SQL="$ROOT/data/dispotrains"

ENV_FILE="$ROOT/apps/server/.env"

env_value() {
	sed -n "s/^$1[[:space:]]*=[[:space:]]*//p" "$ENV_FILE" | tail -n 1 | sed -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}

CLICKHOUSE_URL="$(env_value CLICKHOUSE_URL)"
CLICKHOUSE_USER="$(env_value CLICKHOUSE_USER)"
CLICKHOUSE_PASSWORD="$(env_value CLICKHOUSE_PASSWORD)"

for name in CLICKHOUSE_URL CLICKHOUSE_USER CLICKHOUSE_PASSWORD; do
	[ -n "${!name}" ] || { echo "Missing $name in $ENV_FILE" >&2; exit 1; }
done

clickhouse() {
	printf 'user = "%s:%s"\n' "$CLICKHOUSE_USER" "$CLICKHOUSE_PASSWORD" |
		curl -sS --fail-with-body -K - "${CLICKHOUSE_URL%/}/?$1" --data-binary @"$2"
}

clickhouse "" "$SQL/readings.sql"
clickhouse "" "$SQL/manual-matches.sql"
clickhouse "query=INSERT%20INTO%20dispotrains_manual_matches%20FORMAT%20CSVWithNames" "$SQL/manual-matches.csv"
clickhouse "" "$SQL/match-candidates.sql"
clickhouse "" "$SQL/elevator-id-map.sql"
clickhouse "" "$SQL/manual-review.sql" > "$SQL/manual-review.csv"

echo "Loaded. Review $SQL/manual-review.csv, copy the right pairs into manual-matches.csv, then run this script again."
