-- One row per elevator and hour, from its first reading to its last. A state holds until the next reading,
-- for 48 hours at most; after that, and for unknown states, available is NULL.
-- Built with arrays grouped by elevator rather than window functions: ClickHouse pushes a filter on
-- elevator_id through GROUP BY but not through a window, and reading one elevator must stay under a second.
CREATE OR REPLACE VIEW elevator_availability_hourly AS
WITH
	readings AS (
		SELECT
			map.elevator_id AS elevator_id,
			toDateTime(dispotrains.read_at, 'UTC') AS read_at,
			'dispotrains' AS source,
			multiIf(
				dispotrains.state = 'Disponible', 1.,
				dispotrains.state IN ('Inconnu ce jour', 'Information non disponible'), NULL,
				0.
			) AS available
		FROM dispotrains_readings AS dispotrains
		INNER JOIN elevator_id_map AS map ON map.dispotrains_id = dispotrains.elevator_id
		LEFT JOIN dispotrains_manual_matches AS manual ON manual.dispotrains_id = map.dispotrains_id
		WHERE map.elevator_id != ''
			AND (map.match != 'manual' OR manual.confidence = 'high')
		UNION ALL
		SELECT
			elevator_id,
			toDateTime(fetched_at, 'UTC'),
			'idfm',
			multiIf(status = 'available', 1., status = 'notavailable', 0., NULL)
		FROM elevator_readings
	),
	reading_hours AS (
		SELECT
			elevator_id,
			toStartOfHour(read_at) AS hour,
			avg(available) AS mean,
			argMax(tuple(available), read_at).1 AS last_state,
			argMax(source, read_at) AS source
		FROM readings
		GROUP BY elevator_id, hour
	),
	series AS (
		SELECT
			elevator_id,
			arraySort(groupArray((hour, mean, last_state, source))) AS sorted,
			arrayMap(r -> r.1, sorted) AS hours,
			-- Hours each reading hour covers: up to the next reading hour, 1 for the last one.
			arrayMap((h, next) -> dateDiff('hour', h, next), hours, arrayPushBack(arrayPopFront(hours), hours[-1] + INTERVAL 1 HOUR)) AS spans,
			-- The reading hour keeps the mean of its readings, the next 48 hours its last state, later hours NULL.
			arrayFlatten(arrayMap(
				(r, n) -> arrayConcat(
					[r.2],
					arrayResize(arrayResize([r.3], least(n - 1, 48), r.3), n - 1, CAST(NULL, 'Nullable(Float64)'))
				),
				sorted, spans
			)) AS hourly_available,
			arrayFlatten(arrayMap((r, n) -> arrayResize([r.4], n, r.4), sorted, spans)) AS hourly_source,
			-- Rolling 24 hour mean of the known hours, from running sums and the same sums 24 hours earlier.
			-- A lambda reading hourly_available directly would copy the whole array once per hour.
			-- Rounding drops float drift.
			arrayCumSum(arrayMap(x -> ifNull(x, 0.), hourly_available)) AS running_sum,
			arrayCumSum(arrayMap(x -> toUInt32(x IS NOT NULL), hourly_available)) AS running_known,
			arrayResize(arrayConcat(arrayWithConstant(24, 0.), running_sum), length(running_sum)) AS running_sum_24h_before,
			arrayResize(arrayConcat(arrayWithConstant(24, toUInt32(0)), running_known), length(running_known)) AS running_known_24h_before,
			arrayMap(
				(total, before, known, known_before) ->
					if(known = known_before, NULL, round((total - before) / (known - known_before), 9)),
				running_sum, running_sum_24h_before, running_known, running_known_24h_before
			) AS hourly_availability_24h
		FROM reading_hours
		GROUP BY elevator_id
	)
SELECT
	elevator_id,
	hours[1] + toIntervalHour(step - 1) AS hour,
	available,
	source,
	availability_24h
FROM series
ARRAY JOIN
	hourly_available AS available,
	hourly_source AS source,
	hourly_availability_24h AS availability_24h,
	arrayEnumerate(hourly_available) AS step;
