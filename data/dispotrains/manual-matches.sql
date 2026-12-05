CREATE OR REPLACE TABLE dispotrains_manual_matches (
	dispotrains_id String,
	elevator_id String,
	confidence LowCardinality(String),
	reviewer LowCardinality(String),
	note String
)
ENGINE = MergeTree
ORDER BY dispotrains_id;
