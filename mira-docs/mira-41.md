# MIRA-41: Run a rolling backtest with Timestral

Replays one 24-hour forecast per window of the MIRA-40 dataset with the production Timestral code and a persistence baseline. No metrics and no storage here (MIRA-42).

## Run

```bash
uv run --project ml python ml/evaluation/run_backtest.py [--start 2017-01-01] [--end 2017-12-31] [--model mistralai/Timestral-5M] [--out DIR]
```

`--start` and `--end` are cutoff dates, inclusive. The model defaults to the production one (`forecast.DEFAULT_MODEL`, Timestral-5M). Credentials as for `build_eval_dataset.py`. Output: `ml/out/backtest-<model>-<start>_<end>/` (git-ignored): `predictions.jsonl.gz`, `failures.jsonl`, `manifest.json`. Tests: `cd ml && python3 -m unittest`.

Code: `ml/evaluation/backtest.py` (replay, no I/O), `ml/evaluation/run_backtest.py` (CLI), `ml/evaluation/test_backtest.py`.

## How it works

- Windows come from the MIRA-40 code (`eval_dataset.build_window`) on the same ClickHouse read, so they match the dataset. A window holds only readings before its cutoff (06:00 Paris); future readings reach only the `actual` column.
- Timestral input is the window `context`, the series the production job builds. The call is `forecast.forecast_items`, the function behind the production endpoint, with a `model` argument added (default unchanged). Every window gets `low` (q10), `median` (q50) and `high` (q90) for 24 hours; step 0 is the first hour from the cutoff.
- Baseline: the last known status before the cutoff, repeated for the 24 hours. It is the last value of the context, so it cannot see later data. `baseline_read_at` is the time of that reading.
- One call per cutoff day. If a call raises, its windows are retried one by one; 5 failed retries in a row abort the replay (exit 1, this run's outputs left as `*.partial`), since the cause is then the model, not the windows.
- Exit codes: 0 complete; 1 aborted; 2 finished with failed windows or no predictions. Outputs are written as `*.partial` and renamed together once the run completes, so an aborted run, or one that produced no prediction, leaves the previous run's outputs untouched.

## Output

`predictions.jsonl.gz`, one row per window and target hour (24 per window), sorted by cutoff, elevator, hour:

| Field | Meaning |
|---|---|
| `elevator_id`, `window_id`, `cutoff_at`, `target_hour` | Identity, UTC |
| `actual` | 1 available, 0 not, `null` if the hour was not observed |
| `target_status` | `observed`, `no_reading`, `unknown`, `ambiguous` (MIRA-40) |
| `low`, `median`, `high` | Timestral rates in [0, 1] |
| `baseline`, `baseline_read_at` | Persistence prediction (0 or 1) and its source reading |
| `model` | Model identifier as passed to `--model` |

Score only rows with `target_status = observed`; the 24 rows are kept so no rerun is needed.

`failures.jsonl`: one record per failed window: `window_id`, `elevator_id`, `cutoff_at`, `reason` (`forecast_error`: the call raised; `invalid_forecast`: wrong length or non-finite values), `detail`, `observed_hours_without_prediction`, `model`. A failed window has no prediction rows and no baseline rows: the baseline never stands in for Timestral.

`manifest.json`: model, dataset counts as in MIRA-40 (with `windows_sha256`, comparable with the dataset manifest), windows replayed, forecast and failed by reason, prediction rows, observed hours with and without a prediction, source fingerprint, `predictions_sha256`.

## Status

Unit-tested with a fake forecaster. The full 2017 run needs ClickHouse credentials and the model weights and has not been run from this branch.
