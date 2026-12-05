#!/usr/bin/env bash
# Runs elevator_availability_hourly on fixed readings, read-only: CTEs named like the source tables replace them.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT/apps/server/.env"

env_value() {
	sed -n "s/^$1[[:space:]]*=[[:space:]]*//p" "$ENV_FILE" | tail -n 1 | sed -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}

CLICKHOUSE_URL="${CLICKHOUSE_URL:-$(env_value CLICKHOUSE_URL)}"
CLICKHOUSE_USER="$(env_value CLICKHOUSE_USER)"
CLICKHOUSE_PASSWORD="$(env_value CLICKHOUSE_PASSWORD)"

# The view's SELECT, without its CREATE line and final semicolon.
VIEW="$(sed -n '/^WITH/,$p' "$ROOT/apps/ingest/sql/elevator-availability-hourly.sql" | sed '$ s/;$//')"

QUERY="
WITH
	dispotrains_readings AS (
		SELECT 'D1' AS elevator_id, toDateTime(read_at, 'UTC') AS read_at, state
		FROM values('read_at String, state String',
			('2025-01-01 00:00:00', 'Disponible'),
			('2025-01-01 12:00:00', 'Hors service'),
			('2025-01-01 18:00:00', 'Inconnu ce jour'),
			('2025-01-02 00:00:00', 'Disponible'),
			('2025-01-02 05:00:00', 'Disponible'))
	),
	elevator_id_map AS (SELECT 'D1' AS dispotrains_id, 'E1' AS elevator_id),
	elevator_readings AS (
		SELECT 'E2' AS elevator_id, toDateTime(fetched_at, 'UTC') AS fetched_at, status
		FROM values('fetched_at String, status String',
			('2025-06-01 10:00:00', 'available'),
			('2025-06-02 00:30:00', 'notavailable'),
			('2025-06-02 08:00:00', 'notavailable'))
	),
	hourly AS ($VIEW)
SELECT check, ok FROM (
	SELECT 'E1: one row per hour, no gap' AS check,
		count() = 30 AND uniqExact(hour) = 30 AND max(hour) - min(hour) = 29 * 3600 AS ok
	FROM hourly WHERE elevator_id = 'E1'
	UNION ALL
	SELECT 'E1: out of service from 12:00 to the next reading, unknown holds it',
		groupArray(available) = arrayWithConstant(12, 0.)
	FROM (SELECT available FROM hourly WHERE elevator_id = 'E1' AND hour BETWEEN '2025-01-01 12:00:00' AND '2025-01-01 23:00:00' ORDER BY hour)
	UNION ALL
	SELECT 'E1: 12 hours out of service in the last 24 gives 0.5',
		any(availability_24h) = 0.5
	FROM hourly WHERE elevator_id = 'E1' AND hour = '2025-01-01 23:00:00'
	UNION ALL
	SELECT 'E2: night reading ignored, state holds until 08:00',
		count() = 23 AND sum(available) = 22 AND argMax(available, hour) = 0
	FROM hourly WHERE elevator_id = 'E2'
	UNION ALL
	SELECT 'sources', arraySort(groupUniqArray((elevator_id, source))) = [('E1', 'dispotrains'), ('E2', 'idfm')]
	FROM hourly
	UNION ALL
	SELECT 'availability_24h within [0, 1]', min(availability_24h) >= 0 AND max(availability_24h) <= 1
	FROM hourly
)
FORMAT TSV"

RESULT="$(printf 'user = "%s:%s"\n' "$CLICKHOUSE_USER" "$CLICKHOUSE_PASSWORD" |
	curl -sS --fail-with-body -K - "${CLICKHOUSE_URL%/}/?readonly=1" --data-binary "$QUERY")"
echo "$RESULT"
! grep -q $'\t0$' <<<"$RESULT"
