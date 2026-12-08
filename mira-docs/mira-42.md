# MIRA-42: Store and report backtest metrics

Scores the MIRA-41 replay, stores it in ClickHouse and writes the report. No traveler-facing change: nothing in `apps/` reads these tables.

## Run

```bash
uv run --project ml python ml/evaluation/report_backtest.py --run ml/out/backtest-<model>-<start>_<end> [--report mira-docs/backtest-report.md] [--store]
uv run --project ml python ml/evaluation/run_backtest.py ... --store      # replay, then store
uv run --project ml python ml/evaluation/report_backtest.py --from-clickhouse <run_id>
```

`--run` reads the saved `predictions.jsonl.gz` of MIRA-41: no model, no ClickHouse. `--store` needs the credentials of `build_eval_dataset.py`. `--from-clickhouse` recomputes the report from the stored rows. The report is deterministic (no date in it): the same predictions give the same text. Tests: `cd ml && python3 -m unittest`.

Code: `ml/evaluation/metrics.py` (metrics, no I/O), `ml/evaluation/report.py` (Markdown), `ml/evaluation/store.py` (ClickHouse), `ml/evaluation/report_backtest.py` (CLI). Report: [backtest-report.md](backtest-report.md).

## Metrics

- **Pair**: an hour with `target_status = observed` and a usable Timestral median, q10, q90 and baseline. Timestral and the baseline are scored on the same pairs, so MAE uses identical targets. An observed hour with an unusable row is dropped for both and counted as `invalid_pair`. Observed hours of failed windows have no Timestral forecast, so they are not pairs; the manifest counts them.
- **Headline**: relative MAE difference, `(MAE Timestral - MAE baseline) / MAE baseline`. Negative means Timestral is better. Undefined (n/a) when there is no pair or the baseline MAE is 0. The report says "did not beat persistence" when it is positive, and only says "lower" with the absolute gap and the interval.
- **Uncertainty**: 95 % interval of the relative difference, bootstrap over elevators (2,000 resamples, seed 42), since the hours of one elevator are not independent. It does not cover the sparse observation times or the choice of period.
- **q10-q90 coverage**: share of observed values with `low <= actual <= high`.
- **Outage** is the positive class (`actual = 0`). The median predicts an outage when it is below 0.5, so exactly 0.5 is available. The baseline predicts one when its status is 0. Precision is n/a with no predicted outage; recall and F1 are n/a with no observed outage (never 0). F1 is `2 TP / (2 TP + FP + FN)`.
- **By horizon**: hours after the 06:00 cutoff (0 is the first hour). Hours with no pair do not appear.
- **Largest misses**: 20 largest absolute errors of the median, ties by window id then hour. The report states how many hours tie for the largest error, since a list of ties is not a sample.

The CLI stops without writing or storing if the rows do not agree with the manifest: the SHA-256 of the rows must equal `predictions_sha256` (same serialization as `run_backtest.py`), and the observed-hour and row counts must match.

## Tables

DDL: `apps/server/sql/backtest.sql`, created by `--store` (`CREATE TABLE IF NOT EXISTS`). They are separate from the live `forecasts` table, which the code never writes to here.

| Table | Content |
|---|---|
| `backtest_runs` | One row per run: `run_id`, `evaluation_start`, `evaluation_end`, `model`, `context_hours` (336), `horizon_hours`, `created_at`, headline columns (`pairs`, `mae_model`, `mae_baseline`, `relative_mae_difference`), hashes of windows, predictions and source, `dataset_coverage` (the full MIRA-41 manifest, JSON) and `metrics` (JSON) |
| `backtest_predictions` | Every per-window result row of the replay (24 per window, `actual` null when unobserved), keyed by `run_id`. Enough to recompute every metric without inference |
| `backtest_failures` | Failed windows with reason and detail |

`run_id` is `<start>_<end>-<model>-<first 12 characters of predictions_sha256>`: the same replay gets the same id, so storing it twice inserts nothing. Per-window rows are inserted first and the `backtest_runs` row last: a listed run is complete. Leftover rows of an interrupted attempt are deleted before a retry. Before the run row is written, the stored prediction rows and failed windows must equal the manifest's counts, so an empty `failures.jsonl` is refused when the manifest lists a failed window.

ClickHouse does not enforce unique keys. Imports of one run are serialized by a file lock on the machine that runs them. The tables are `ReplacingMergeTree`, so a duplicate from another host collapses on merge, and the code reads them with `FINAL`; query them with `FINAL` too.

## Status

Tested with fixtures and a fake ClickHouse client. The report was generated from the full 2017 replay saved locally in `ml/out/`. The storage code has not been run against the real ClickHouse: no row is stored yet, and `--store` is the step that does it.
