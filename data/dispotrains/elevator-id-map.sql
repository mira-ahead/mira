CREATE OR REPLACE TABLE elevator_id_map
ENGINE = MergeTree
ORDER BY dispotrains_id
AS
WITH
	idfm AS (
		SELECT
			JSONExtractString(payload, 'liftid') AS elevator_id,
			argMax(JSONExtractString(payload, 'privateelevatorid'), fetched_at) AS private_id,
			argMax(JSONExtractString(payload, 'zdcid'), fetched_at) AS station_id
		FROM default.lift_status_raw
		GROUP BY elevator_id
	),
	dispotrains AS (
		SELECT DISTINCT elevator_id AS dispotrains_id
		FROM dispotrains_readings
	),
	by_uuid AS (
		SELECT dispotrains.dispotrains_id AS dispotrains_id, idfm.elevator_id AS elevator_id, idfm.station_id AS station_id
		FROM dispotrains
		INNER JOIN idfm ON idfm.elevator_id = lower(dispotrains.dispotrains_id)
	),
	by_private_id AS (
		SELECT dispotrains.dispotrains_id AS dispotrains_id, idfm.elevator_id AS elevator_id, idfm.station_id AS station_id
		FROM dispotrains
		INNER JOIN idfm ON idfm.private_id = dispotrains.dispotrains_id
		WHERE idfm.private_id != ''
	),
	by_manual AS (
		SELECT manual.dispotrains_id AS dispotrains_id, manual.elevator_id AS elevator_id, idfm.station_id AS station_id
		FROM dispotrains_manual_matches AS manual
		INNER JOIN idfm ON idfm.elevator_id = manual.elevator_id
	),
	candidates AS (
		SELECT dispotrains_id, elevator_id, station_id, similarity
		FROM dispotrains_match_candidates
		WHERE dispotrains_id NOT IN (SELECT dispotrains_id FROM by_manual)
	),
	by_name AS (
		SELECT
			dispotrains_id,
			argMax(elevator_id, similarity) AS elevator_id,
			argMax(station_id, similarity) AS station_id
		FROM candidates
		GROUP BY dispotrains_id
		HAVING max(similarity) >= 0.6
			AND max(similarity) - arraySort(score -> -score, groupArray(similarity))[2] >= 0.2
	),
	by_station AS (
		SELECT dispotrains_id, '' AS elevator_id, any(station_id) AS only_station_id
		FROM candidates
		WHERE dispotrains_id NOT IN (SELECT dispotrains_id FROM by_name)
		GROUP BY dispotrains_id
		HAVING uniqExact(station_id) = 1
	)
SELECT dispotrains_id, elevator_id, station_id, 'exact' AS match FROM by_uuid
UNION ALL
SELECT dispotrains_id, elevator_id, station_id, 'exact' AS match FROM by_private_id
UNION ALL
SELECT dispotrains_id, elevator_id, station_id, 'manual' AS match FROM by_manual
UNION ALL
SELECT dispotrains_id, elevator_id, station_id, 'name' AS match FROM by_name
UNION ALL
SELECT dispotrains_id, elevator_id, only_station_id AS station_id, 'station' AS match FROM by_station;
