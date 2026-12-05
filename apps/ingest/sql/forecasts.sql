CREATE TABLE IF NOT EXISTS forecasts (
	elevator_id String,
	made_at DateTime('UTC'),
	target_hour DateTime('UTC'),
	low Float32,
	median Float32,
	high Float32,
	model LowCardinality(String)
)
ENGINE = MergeTree
ORDER BY (elevator_id, made_at, target_hour);