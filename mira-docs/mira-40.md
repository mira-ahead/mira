# MIRA-40: Build the historical evaluation dataset

Windows that the backtest (MIRA-41) replays: for each elevator and day, the readings known before a 06:00 Paris cutoff, and what was observed in the next 24 hours. No forecasting or scoring here.

## Build

```bash
uv run --project ml python ml/evaluation/build_eval_dataset.py [--start 2017-01-01] [--end 2017-12-31] [--out DIR]
```

`--start` and `--end` are cutoff dates, both inclusive, defaulting to 2017. Credentials come from `ml/.env` (`CLICKHOUSE_HOST`, `CLICKHOUSE_PORT`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD`) or, failing that, `CLICKHOUSE_URL`, `CLICKHOUSE_USER` and `CLICKHOUSE_PASSWORD` in `apps/server/.env`. The default output is `ml/out/eval-<start>_<end>/`, git-ignored: `windows.jsonl.gz` and `manifest.json`. Tests: `cd ml && python3 -m unittest`.

Code: `ml/evaluation/eval_dataset.py` (selection rules, no I/O), `ml/evaluation/build_eval_dataset.py` (ClickHouse read, output).

## Source

`default.dispotrains_readings` joined to `default.elevator_id_map` (MIRA-22), read by `toUnixTimestamp(read_at)`. Verified mappings only: `exact`, `name`, and `manual` with confidence `high` in `dispotrains_manual_matches`. `medium` pairs and `station` matches are out, as in `elevator_availability_hourly` (MIRA-28). Elevators are the IDFM `liftid`. Several Dispotrains ids on one elevator are merged.

The view `elevator_availability_hourly` is not used: it forward-fills up to 48 hours, which would blur observed and reconstructed hours.

Encoding, same as production: `Disponible` = 1; `Inconnu ce jour` and `Information non disponible` = missing; every other state (`Hors service`, `Perturbation`, `Autre problème`, `En travaux`, with or without "jusqu'au …") = 0.

## Windows

One candidate window per elevator seen in the source and per cutoff day. Cutoff: 06:00 Europe/Paris, which is 04:00 or 05:00 UTC. All timestamps are UTC.

**Context** (inputs), as in `ml/forecast_job.py`:

- Known readings with `cutoff - 14 days <= read_at < cutoff`. A reading at the cutoff instant is excluded.
- Hourly series from the hour of the first known reading to the hour before the cutoff. The last reading of an hour wins, hours without a reading repeat the previous state. Unknown readings are dropped. Two readings of one elevator at the same second that disagree are a conflict: neither enters the context, and their target hour is `ambiguous`.
- `context_observed_hours` counts the hours that hold a real reading; the rest of the series is reconstructed.
- Production skips an elevator whose last known reading is more than 24 hours old; so does this dataset (`stale_context`).

**Target** (24 hours from the cutoff, `cutoff <= hour < cutoff + 24 h`), one entry per hour in `target`, with its reason in `target_status`:

| `target_status` | Meaning | `target` |
|---|---|---|
| `observed` | At least one reading in the hour, all known and equal | 1 or 0 |
| `no_reading` | No reading in the hour (a forward-fill would be a guess) | `null` |
| `unknown` | Only unknown readings | `null` |
| `ambiguous` | Known readings that disagree, or known mixed with unknown | `null` |

Only `observed` hours are ground truth. The others must be left out of scoring.

**Excluded windows** (exclusive reasons, in this order): `no_context_reading` (no known reading in the 14 days), `stale_context`, `no_observed_target` (no observed hour in the horizon).

## Output

`windows.jsonl.gz`: one JSON object per window, sorted by cutoff then elevator, keys sorted. Fields: `window_id`, `elevator_id`, `cutoff_at`, `context_start`, `context`, `context_observed_hours`, `last_reading_at`, `target_start`, `target`, `target_status`.

`manifest.json`: dates, candidate and kept elevators and windows, excluded windows by reason, target hours (total, eligible, missing, missing by reason), and the source (row count and SHA-256 of the rows read, mapping rule). It holds no build date, so an unchanged source gives the same dataset, which `windows_sha256` (hash of the uncompressed lines, not of the .gz bytes, which depend on the zlib build) checks. Verified on 2026-12-08: two runs gave identical hashes. The build warns when the requested cutoffs fall outside the source readings, whose bounds the manifest records.

## Coverage, 2017 (built 2026-12-08)

| | |
|---|---|
| Source rows read (2016-12-18 → 2018-01-01) | 259,584 |
| Elevators in the source | 277 (of 564 Dispotrains ids seen in 2017) |
| Candidate windows | 101,105 |
| Kept windows | 76,333 (277 elevators) |
| Excluded: `no_context_reading` | 15,514 |
| Excluded: `stale_context` | 6,489 |
| Excluded: `no_observed_target` | 2,769 |
| Target hours in kept windows (excludes windows dropped as `no_observed_target`) | 1,831,992 |
| Eligible (observed) | 228,624 (12.5 %) |
| Missing: `no_reading` | 1,601,297 |
| Missing: `unknown` | 1,778 |
| Missing: `ambiguous` | 293 |

About 3 observed hours per window; every month has at least 2.8. November has 2,903 windows against about 6,500 elsewhere: Dispotrains has no data from 2017-11-07 to 2017-11-23 (`donnees.md`).

## Limits

- Sparse targets. Dispotrains reads each elevator about 3 times a day, so only 12.5 % of target hours are observed, almost all of the rest because nothing was read. Scores rest on those hours, which cluster around the reading times (about 8 h, 12 h, 15 h and 20 h Paris) and miss the night. Do not read them as a full 24-hour truth.
- Only elevators with a verified mapping. 277 of 564 ids; unmapped elevators do not appear, so results do not cover the whole network.
- `read_at` is Dispotrains' `lastupdate`, taken as the time the state was observed. Whether it is the scrape time or the time of the last change is not verified.
- Context is partly reconstructed. Production has the same forward-fill, so the backtest matches what the model sees, but `context_observed_hours` is low for many windows.
- The IDFM night filter of `forecast_job.py` (readings before 06:00 Paris ignored) is not applied: it corrects an IDFM night closure artifact that Dispotrains does not show (`donnees.md`).
- Mapping `manual` `high` pairs are Claude's review, not a human validation (MIRA-22).
- 2017 observations evaluate the method, not present-day elevator reliability. The model is not tuned on them.
