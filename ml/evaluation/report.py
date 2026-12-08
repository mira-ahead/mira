"""Markdown report of one backtest. Pure: the same manifest and metrics always give the same text."""

import os

from evaluation.store import model_slug, run_id

REPORT_PATH = "mira-docs/backtest-report.md"


def pct(value: float | None, digits: int = 1, signed: bool = False) -> str:
    if value is None:
        return "n/a"
    return f"{value * 100:+.{digits}f} %" if signed else f"{value * 100:.{digits}f} %"


def num(value: float | None, digits: int = 4) -> str:
    return "n/a" if value is None else f"{value:.{digits}f}"


def count(value: int) -> str:
    return f"{value:,}"


def replay_command(manifest: dict) -> str:
    dataset = manifest["dataset"]
    return (
        "uv run --project ml python ml/evaluation/run_backtest.py "
        f"--start {dataset['start_date']} --end {dataset['end_date']} --model {manifest['model']}"
    )


def run_directory(manifest: dict) -> str:
    dataset = manifest["dataset"]
    return f"ml/out/backtest-{model_slug(manifest['model'])}-{dataset['start_date']}_{dataset['end_date']}"


def report_command(manifest: dict) -> str:
    return f"uv run --project ml python ml/evaluation/report_backtest.py --run {run_directory(manifest)} --report {REPORT_PATH}"


def verdict(metrics: dict) -> str:
    """What the headline number supports. Never says improvement unless the whole interval is below zero."""
    mae = metrics["mae"]
    difference = mae["relative_difference"]
    interval = metrics["uncertainty"]["relative_difference_ci95"]
    if difference is None:
        return "The relative difference is undefined: there are no scored pairs, or the baseline MAE is zero."
    if difference > 0:
        base = "Timestral did not beat persistence: its MAE is higher."
        if interval and interval[0] > 0:
            return base + " The 95 % interval is entirely above zero, so persistence is better on this period."
        return base + " The 95 % interval includes zero, so this is not a clear win for either side."
    if difference == 0:
        return "Timestral and persistence have the same MAE."
    gap = f"{mae['baseline'] - mae['model']:.4f} lower in absolute terms"
    if interval and interval[1] < 0:
        return f"Timestral's MAE is lower ({gap}). The 95 % interval is entirely below zero; judge whether a gap this size matters."
    return f"Timestral's MAE is lower ({gap}), but the 95 % interval includes zero: this period does not show a clear win."


def headline(metrics: dict) -> str:
    difference = metrics["mae"]["relative_difference"]
    interval = metrics["uncertainty"]["relative_difference_ci95"]
    if difference is None:
        return "Relative MAE difference: n/a"
    text = f"Relative MAE difference (Timestral vs persistence): **{pct(difference, signed=True)}**"
    if interval:
        text += f" (95 % interval {pct(interval[0], signed=True)} to {pct(interval[1], signed=True)})"
    return text


def missed_outage_note(metrics: dict) -> str:
    errors = metrics["largest_errors"]
    if not errors:
        return ""
    missed = sum(1 for entry in errors if entry["actual"] == 0)
    note = (
        f"Of these {len(errors)} errors, {missed} are outages the median did not flag "
        f"and {len(errors) - missed} are available hours it flagged as likely outages."
    )
    tied = metrics["largest_errors_tied"]
    if tied and tied["pairs"] > len(errors):
        note += (
            f" {count(tied['pairs'])} observed hours share the largest error ({num(tied['abs_error'])}); "
            "ties are listed by window id, so this list is not a sample of them."
        )
    return note


def check(metrics: dict, manifest: dict) -> list[str]:
    """Counts that must agree between the rows and the manifest. A mismatch means the rows are not the replay."""
    problems = []
    scored = metrics["pairs"] + metrics["excluded"]["invalid_pair"]
    expected = manifest["observed_hours"]["with_prediction"]
    if scored != expected:
        problems.append(f"{scored} observed hours in the rows, the manifest lists {expected} with a prediction")
    seen = sum(metrics["excluded"]["missing_targets"].values()) + scored
    if seen != manifest["prediction_rows"]:
        problems.append(f"{seen} rows read, the manifest lists {manifest['prediction_rows']}")
    return problems


def readme_summary(metrics: dict, manifest: dict) -> str:
    dataset = manifest["dataset"]
    mae = metrics["mae"]
    outage = metrics["outage"]
    model = outage["model"]
    if mae["relative_difference"] is None:
        result = "The relative MAE difference is undefined."
    else:
        direction = "lower" if mae["relative_difference"] < 0 else "higher"
        result = (
            f"Timestral's MAE was {pct(abs(mae['relative_difference']))} {direction} than a persistence baseline "
            f"({num(mae['model'])} vs {num(mae['baseline'])}). {verdict(metrics)}"
        )
    return (
        f"Replayed on {dataset['start_date']} to {dataset['end_date']} Dispotrains history, {count(metrics['pairs'])} observed "
        f"elevator-hours over {dataset['elevator_count']} elevators, with no model tuning. {result} "
        f"The q10 to q90 band held {pct(metrics['coverage']['q10_q90'])} of observations. At a median threshold of 0.5, outage "
        f"precision was {pct(model['precision'])}, recall {pct(model['recall'])} and F1 {pct(model['f1'])} "
        f"({count(outage['observations'])} outage observations). "
        "These are historical results on sparse observations, not a measure of present-day elevator reliability."
    )


def render(metrics: dict, manifest: dict) -> str:
    dataset = manifest["dataset"]
    windows = manifest["windows"]
    hours = dataset["target_hours"]
    outage = metrics["outage"]
    excluded = metrics["excluded"]
    out = []
    add = out.append

    add("# Backtest report: Timestral against persistence")
    add("")
    add(f"Historical replay of 24-hour elevator availability forecasts. Run `{run_id(manifest)}`. Generated by `ml/evaluation/report_backtest.py`; do not edit by hand.")
    add("")
    add("## Result")
    add("")
    add(headline(metrics) + ".")
    add("")
    add(verdict(metrics))
    add("")
    add("A negative difference means Timestral's mean absolute error is lower than persistence. "
        "The interval comes from a bootstrap that resamples whole elevators; it covers sampling noise, not the sparse, uneven observation times (see Limitations).")
    add("")
    add("| | Timestral median | Persistence baseline |")
    add("|---|---|---|")
    add(f"| MAE | {num(metrics['mae']['model'])} | {num(metrics['mae']['baseline'])} |")
    add(f"| Outage precision | {pct(outage['model']['precision'])} | {pct(outage['baseline']['precision'])} |")
    add(f"| Outage recall | {pct(outage['model']['recall'])} | {pct(outage['baseline']['recall'])} |")
    add(f"| Outage F1 | {pct(outage['model']['f1'])} | {pct(outage['baseline']['f1'])} |")
    add("")
    add(f"Empirical q10 to q90 coverage: **{pct(metrics['coverage']['q10_q90'])}** ({count(metrics['coverage']['inside'])} of {count(metrics['pairs'])} observations inside the band). "
        "A calibrated band would hold about 80 %. The baseline has no band.")
    add("")
    add("Outage is the positive class (status 0). The median predicts an outage when it is below 0.5; the baseline predicts one when the last known status before the cutoff was 0. "
        "Precision is undefined without a predicted outage, recall and F1 without an observed one; they show as n/a, never as 0.")
    add("")
    add("### Confusion counts")
    add("")
    add("| | True outages found | False alarms | Missed outages | True available |")
    add("|---|---|---|---|---|")
    for label, key in (("Timestral median", "model"), ("Persistence", "baseline")):
        scores = outage[key]
        add(f"| {label} | {count(scores['tp'])} | {count(scores['fp'])} | {count(scores['fn'])} | {count(scores['tn'])} |")
    add("")

    add("## Setup")
    add("")
    add(f"- Evaluation period: cutoffs from {dataset['start_date']} to {dataset['end_date']}, inclusive, at 06:00 Europe/Paris. Each cutoff forecasts the next {manifest['horizon_hours']} hours.")
    add(f"- Model: `{manifest['model']}`, queried with its production code (`forecast.forecast_items`), no tuning. Input context: the last {dataset['context_days']} days as an hourly series.")
    add("- Baseline: persistence, the last known status before the cutoff repeated for 24 hours.")
    add(f"- Source: Dispotrains readings mapped to IDFM elevators, {count(manifest['source']['rows'])} rows read ({manifest['source']['first_read_at']} to {manifest['source']['last_read_at']}), SHA-256 `{manifest['source']['sha256']}`.")
    add(f"- Hashes: windows `{dataset['windows_sha256']}`, predictions `{manifest['predictions_sha256']}`.")
    add("")

    add("## Sample")
    add("")
    add("| | Count |")
    add("|---|---|")
    add(f"| Scored pairs (observed hour, same hour scored for both) | {count(metrics['pairs'])} |")
    add(f"| of which outage observations | {count(outage['observations'])} |")
    add(f"| of which available observations | {count(outage['available_observations'])} |")
    add(f"| Elevators | {count(dataset['elevator_count'])} |")
    add(f"| Windows replayed | {count(windows['replayed'])} |")
    add(f"| Failed windows | {count(windows['failed'])} (forecast_error {windows['failed_by_reason']['forecast_error']}, invalid_forecast {windows['failed_by_reason']['invalid_forecast']}) |")
    add(f"| Windows excluded from the dataset | {count(sum(dataset['excluded_windows'].values()))} ({', '.join(f'{reason} {count(value)}' for reason, value in dataset['excluded_windows'].items())}) |")
    add(f"| Target hours in kept windows | {count(hours['total'])} |")
    add(f"| Missing targets, not scored | {count(hours['missing'])} ({', '.join(f'{reason} {count(value)}' for reason, value in hours['missing_by_reason'].items())}) |")
    add("")
    add("Excluded pairs, kept apart from the scored ones:")
    add("")
    add(f"- Observed hours of failed windows: {count(manifest['observed_hours']['without_prediction'])}. Timestral produced no forecast for them, so there is no pair; the baseline is not scored on them either.")
    add(f"- Observed hours with an unusable row (missing or non-numeric value): {count(excluded['invalid_pair'])}. Dropped for both methods.")
    add(f"- Hours without an observed target: {count(sum(excluded['missing_targets'].values()))}. Not scored.")
    add("")

    add("## By forecast horizon")
    add("")
    add("Hours after the 06:00 cutoff; 0 is the first hour.")
    add("")
    add("| Hours after cutoff | Pairs | MAE Timestral | MAE persistence | Relative difference | q10-q90 coverage |")
    add("|---|---|---|---|---|---|")
    for entry in metrics["by_horizon"]:
        mae = entry["mae"]
        add(
            f"| {entry['hours_after_cutoff']} | {count(entry['pairs'])} | {num(mae['model'])} | {num(mae['baseline'])} "
            f"| {pct(mae['relative_difference'], signed=True)} | {pct(entry['coverage']['q10_q90'])} |"
        )
    add("")

    add("## Largest misses")
    add("")
    add(f"The {len(metrics['largest_errors'])} observed hours with the largest absolute error of the Timestral median.")
    add("")
    add("| Window | Target hour (UTC) | Actual | Median | Persistence | Timestral error | Persistence error |")
    add("|---|---|---|---|---|---|---|")
    for entry in metrics["largest_errors"]:
        add(
            f"| `{entry['window_id']}` | {entry['target_hour']} | {entry['actual']} | {num(entry['median'])} "
            f"| {entry['baseline']} | {num(entry['abs_error'])} | {num(entry['baseline_abs_error'], 0)} |"
        )
    add("")
    note = missed_outage_note(metrics)
    if note:
        add(note)
        add("")

    add("## Limitations")
    add("")
    add("- Sparse targets. Only observed hours are scored, "
        f"{pct(hours['eligible'] / hours['total'] if hours['total'] else None)} of the target hours of kept windows. "
        "They cluster around Dispotrains' reading times and miss the night, so scores are not a 24-hour truth.")
    add("- Only elevators with a verified Dispotrains to IDFM mapping appear, not the whole network.")
    add("- `read_at` is Dispotrains' last update, taken as the time the state was observed. This is not verified.")
    add("- The context is partly reconstructed by forward-filling, as in production, so the model sees less real data than its length suggests.")
    add("- The persistence baseline is strong when elevators rarely change state: a low or negative difference may only reflect how stable the data is.")
    add("- One period, one model, one threshold (0.5), no tuning. The interval does not cover the choice of period.")
    add("- The mapping's `manual` pairs were reviewed by Claude, not by a human (MIRA-22).")
    add("")
    add("## Historical findings, not present-day reliability")
    add("")
    add(f"These results evaluate a forecasting method on {dataset['start_date']} to {dataset['end_date']} data. "
        "They say nothing about how reliable any elevator is today, and they do not make a forecast shown to a traveler more or less certain. "
        "Elevators, maintenance and data collection may have changed since.")
    add("")
    add("## Reproduce")
    add("")
    add("```bash")
    add(replay_command(manifest))
    add(report_command(manifest))
    add("```")
    add("")
    add("The first command needs ClickHouse credentials and the model weights. The second only reads the replay's saved predictions, so the metrics can be recomputed without running the model again. "
        f"With `--store` it also saves the run in ClickHouse (`backtest_runs`, `backtest_predictions`, `backtest_failures`); `--from-clickhouse {run_id(manifest)}` recomputes the same report from there.")
    add("")
    add("## Summary for the README")
    add("")
    add("> " + readme_summary(metrics, manifest))
    add("")
    return "\n".join(out)


def write_report(path: str, text: str) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "w") as file:
        file.write(text)
