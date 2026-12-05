-- One row per elevator and hour, from its first reading to its last. A state holds until the next reading.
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
				dispotrains.state = 'Disponible', 1,
				dispotrains.state IN ('Inconnu ce jour', 'Information non disponible'), NULL,
				0
			) AS available
		FROM dispotrains_readings AS dispotrains
		INNER JOIN elevator_id_map AS map ON map.dispotrains_id = dispotrains.elevator_id
		WHERE map.elevator_id != ''
		UNION ALL
		SELECT
			elevator_id,
			toDateTime(fetched_at, 'UTC'),
			'idfm',
			multiIf(status = 'available', 1, status = 'notavailable', 0, NULL)
		FROM elevator_readings
		-- Stations close at night: IDFM then reports about a third of its elevators as failing.
		WHERE toHour(fetched_at, 'Europe/Paris') NOT BETWEEN 1 AND 4
	),
	reading_hours AS (
		SELECT
			elevator_id,
			toStartOfHour(read_at) AS hour,
			avg(assumeNotNull(available)) AS mean,
			argMax(assumeNotNull(available), read_at) AS last_state,
			argMax(source, read_at) AS source
		FROM readings
		WHERE available IS NOT NULL
		GROUP BY elevator_id, hour
	),
	series AS (
		SELECT
			elevator_id,
			arraySort(groupArray((hour, mean, last_state, source))) AS sorted,
			arrayMap(r -> r.1, sorted) AS hours,
			-- Hours each reading hour covers: up to the next reading hour, 1 for the last one.
			arrayMap((h, next) -> dateDiff('hour', h, next), hours, arrayPushBack(arrayPopFront(hours), hours[-1] + INTERVAL 1 HOUR)) AS spans,
			-- The reading hour keeps the mean of its readings, the following hours its last state.
			arrayFlatten(arrayMap((r, n) -> arrayConcat([r.2], arrayResize([toFloat64(r.3)], n - 1, toFloat64(r.3))), sorted, spans)) AS hourly_available,
			arrayFlatten(arrayMap((r, n) -> arrayResize([r.4], n, r.4), sorted, spans)) AS hourly_source,
			-- Rolling 24 hour mean from a running sum and the same sum 24 hours earlier. A lambda reading
			-- hourly_available directly would copy the whole array once per hour. Rounding drops float drift.
			arrayCumSum(hourly_available) AS running_sum,
			arrayResize(arrayConcat(arrayWithConstant(24, 0.), running_sum), length(running_sum)) AS running_sum_24h_before,
			arrayMap(
				(total, before, i) -> round((total - before) / least(i, 24), 9),
				running_sum, running_sum_24h_before, arrayEnumerate(running_sum)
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
