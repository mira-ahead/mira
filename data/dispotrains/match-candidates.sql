CREATE OR REPLACE VIEW dispotrains_match_candidates AS
WITH
	['de', 'du', 'des', 'la', 'le', 'les', 'et', 'a', 'au', 'aux', 'l', 'd', 'vers', 'en', 'sur', 'sous'] AS stop_words,
	['gare', 'paris', 'rer', 'sncf', 'metro', 'm14', 't2', 't4'] AS station_noise,
	['courtilles', 'marne torcy vallee'] AS station_aliases,
	['asnieres courtilles gennevilliers', 'torcy'] AS station_alias_targets,
	idfm AS (
		SELECT
			JSONExtractString(payload, 'liftid') AS elevator_id,
			argMax(JSONExtractString(payload, 'zdcid'), fetched_at) AS station_id,
			argMax(JSONExtractString(payload, 'zdcname'), fetched_at) AS station_name,
			argMax(concat(JSONExtractString(payload, 'liftsituation'), ' ', JSONExtractString(payload, 'liftdirection')), fetched_at) AS place
		FROM default.lift_status_raw
		GROUP BY elevator_id
	),
	daily_2008 AS (
		SELECT
			lift_code AS dispotrains_id,
			any(station) AS station_name,
			any(concat(decodeHTMLComponent(situation), ' ', decodeHTMLComponent(direction))) AS place
		FROM scratch.dispotrains_daily_2008
		WHERE lift_code IN (SELECT elevator_id FROM dispotrains_readings)
		GROUP BY lift_code
		HAVING uniqExact(station) = 1
	),
	station_keys AS (
		SELECT
			station_name,
			transform(
				arrayStringConcat(arraySort(arrayFilter(
					word -> NOT has(stop_words, word) AND NOT has(station_noise, word),
					arrayMap(word -> multiIf(word = 'st', 'saint', word = 'ste', 'sainte', word = 'piquet', 'picquet', word),
						splitByNonAlpha(lower(removeDiacriticsUTF8(replaceRegexpAll(station_name, '\\([^)]*\\)', ' ')))))
				)), ' '),
				station_aliases,
				station_alias_targets
			) AS station_key
		FROM (
			SELECT station_name FROM idfm
			UNION DISTINCT
			SELECT station_name FROM daily_2008
		)
	),
	idfm_places AS (
		SELECT
			idfm.elevator_id AS elevator_id,
			idfm.station_id AS station_id,
			idfm.station_name AS station_name,
			idfm.place AS place,
			station_keys.station_key AS station_key,
			arrayDistinct(arrayFilter(word -> NOT has(stop_words, word), splitByNonAlpha(lower(removeDiacriticsUTF8(idfm.place))))) AS words
		FROM idfm
		INNER JOIN station_keys ON station_keys.station_name = idfm.station_name
	),
	dispotrains_places AS (
		SELECT
			daily_2008.dispotrains_id AS dispotrains_id,
			daily_2008.station_name AS station_name,
			daily_2008.place AS place,
			station_keys.station_key AS station_key,
			arrayDistinct(arrayFilter(word -> NOT has(stop_words, word), splitByNonAlpha(lower(removeDiacriticsUTF8(daily_2008.place))))) AS words
		FROM daily_2008
		INNER JOIN station_keys ON station_keys.station_name = daily_2008.station_name
	)
SELECT
	dispotrains_places.dispotrains_id AS dispotrains_id,
	dispotrains_places.station_name AS dispotrains_station,
	dispotrains_places.place AS dispotrains_place,
	idfm_places.elevator_id AS elevator_id,
	idfm_places.station_id AS station_id,
	idfm_places.station_name AS idfm_station,
	idfm_places.place AS idfm_place,
	length(arrayIntersect(dispotrains_places.words, idfm_places.words))
		/ greatest(1, length(arrayDistinct(arrayConcat(dispotrains_places.words, idfm_places.words)))) AS similarity
FROM dispotrains_places
INNER JOIN idfm_places ON idfm_places.station_key = dispotrains_places.station_key;
