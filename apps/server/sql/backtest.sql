-- Historical evaluation results. Kept apart from the live `forecasts` table:
-- nothing here is read by the traveler-facing application.
-- ReplacingMergeTree: ClickHouse does not enforce unique keys, so a duplicate import collapses on merge.
-- Read with FINAL.

CREATE TABLE IF NOT EXISTS backtest_runs (
	run_id String,
	evaluation_start Date,
	evaluation_end Date,
	model LowCardinality(String),
	context_hours UInt16,
	horizon_hours UInt8,
	created_at DateTime('UTC'),
	pairs UInt64,
	mae_model Nullable(Float64),
	mae_baseline Nullable(Float64),
	relative_mae_difference Nullable(Float64),
	windows_sha256 String,
	predictions_sha256 String,
	source_sha256 String,
	dataset_coverage String,
	metrics String
)
ENGINE = ReplacingMergeTree
ORDER BY run_id;

CREATE TABLE IF NOT EXISTS backtest_predictions (
	run_id String,
	elevator_id String,
	window_id String,
	cutoff_at DateTime('UTC'),
	target_hour DateTime('UTC'),
	actual Nullable(UInt8),
	target_status LowCardinality(String),
	low Float64,
	median Float64,
	high Float64,
	baseline UInt8,
	baseline_read_at DateTime('UTC')
)
ENGINE = ReplacingMergeTree
ORDER BY (run_id, cutoff_at, elevator_id, target_hour);

CREATE TABLE IF NOT EXISTS backtest_failures (
	run_id String,
	window_id String,
	elevator_id String,
	cutoff_at DateTime('UTC'),
	reason LowCardinality(String),
	detail String,
	observed_hours_without_prediction UInt16
)
ENGINE = ReplacingMergeTree
ORDER BY (run_id, cutoff_at, elevator_id);
