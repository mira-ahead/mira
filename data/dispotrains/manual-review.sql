SELECT
	candidates.dispotrains_id AS dispotrains_id,
	any(candidates.dispotrains_station) AS dispotrains_station,
	any(candidates.dispotrains_place) AS dispotrains_place,
	any(per_elevator.first_read) AS first_read,
	any(per_elevator.last_read) AS last_read,
	any(per_elevator.reading_count) AS readings,
	candidates.elevator_id AS elevator_id,
	any(candidates.idfm_station) AS idfm_station,
	any(candidates.idfm_place) AS idfm_place,
	round(max(candidates.similarity), 2) AS score
FROM dispotrains_match_candidates AS candidates
INNER JOIN (
	SELECT elevator_id, toDate(min(read_at)) AS first_read, toDate(max(read_at)) AS last_read, count() AS reading_count
	FROM dispotrains_readings
	GROUP BY elevator_id
) AS per_elevator ON per_elevator.elevator_id = candidates.dispotrains_id
WHERE candidates.dispotrains_id IN (SELECT dispotrains_id FROM elevator_id_map WHERE match = 'station')
GROUP BY candidates.dispotrains_id, candidates.elevator_id
ORDER BY dispotrains_station, dispotrains_id, score DESC
LIMIT 3 BY dispotrains_id
FORMAT CSVWithNames;
