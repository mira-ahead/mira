CREATE OR REPLACE TABLE dispotrains_readings
ENGINE = MergeTree
ORDER BY (elevator_id, read_at)
AS
WITH stations AS (
	SELECT lift_code AS elevator_id, any(station) AS station_name
	FROM scratch.dispotrains_daily_2008
	GROUP BY lift_code
	HAVING uniqExact(station) = 1
	UNION ALL
	SELECT JSONExtractString(elevator, 'id'), JSONExtractString(payload, 'name')
	FROM scratch.dispotrains_stations
	ARRAY JOIN JSONExtractArrayRaw(payload, 'elevators') AS elevator
)
SELECT DISTINCT
	readings.elevatorid AS elevator_id,
	stations.station_name AS station,
	readings.lastupdate AS read_at,
	readings.state AS state
FROM scratch.dispotrains_statuses AS readings
LEFT JOIN stations ON stations.elevator_id = readings.elevatorid
WHERE readings.elevatorid != '';
