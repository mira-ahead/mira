CREATE OR REPLACE VIEW elevator_readings AS
SELECT
	fetched_at,
	JSONExtractString(payload, 'liftid') AS elevator_id,
	JSONExtractString(payload, 'zdcid') AS station_id,
	JSONExtractString(payload, 'zdcname') AS station_name,
	JSONExtractString(payload, 'liftstatus') AS status,
	JSONExtract(payload, 'liftreason', 'Nullable(String)') AS reason,
	JSONExtractString(payload, 'liftsituation') AS situation,
	JSONExtractString(payload, 'liftdirection') AS direction,
	parseDateTimeBestEffortOrNull(JSONExtractString(payload, 'liftstateupdate'), 'Europe/Paris') AS state_updated_at,
	JSONExtractFloat(payload, 'centroidzdc', 'lat') AS lat,
	JSONExtractFloat(payload, 'centroidzdc', 'lon') AS lon
FROM lift_status_raw;

CREATE OR REPLACE VIEW elevators AS
SELECT
	elevator_id,
	latest.1 AS fetched_at,
	latest.2 AS station_id,
	latest.3 AS station_name,
	latest.4 AS status,
	latest.5 AS reason,
	latest.6 AS situation,
	latest.7 AS direction,
	latest.8 AS state_updated_at,
	latest.9 AS lat,
	latest.10 AS lon
FROM (
	SELECT
		elevator_id,
		argMax(
			tuple(fetched_at, station_id, station_name, status, reason, situation, direction, state_updated_at, lat, lon),
			fetched_at
		) AS latest
	FROM elevator_readings
	GROUP BY elevator_id
);
