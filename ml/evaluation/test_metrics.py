import math
import unittest

from evaluation.metrics import OUTAGE_THRESHOLD, Accumulator, evaluate, outage_scores

CUTOFF = "2017-03-01T05:00:00Z"


def row(
    actual,
    median,
    baseline,
    low=0.0,
    high=1.0,
    status="observed",
    step=0,
    elevator="E1",
    day="2017-03-01",
):
    hour = f"{5 + step:02d}"
    return {
        "elevator_id": elevator,
        "window_id": f"{elevator}@{day}T05:00:00Z",
        "cutoff_at": f"{day}T05:00:00Z",
        "target_hour": f"{day}T{hour}:00:00Z",
        "actual": actual,
        "target_status": status,
        "low": low,
        "median": median,
        "high": high,
        "baseline": baseline,
        "baseline_read_at": f"{day}T03:00:00Z",
        "model": "m",
    }


# Four pairs worked out by hand.
#   actual median baseline  model error  baseline error
#     1     0.8     1          0.2          0
#     0     0.4     1          0.4          1
#     1     0.4     0          0.6          1
#     0     0.1     0          0.1          0
# MAE model 1.3 / 4 = 0.325, baseline 2 / 4 = 0.5, relative difference -0.35.
FIXTURE = [
    row(1, 0.8, 1, low=0.5, high=1.0, step=0),
    row(0, 0.4, 1, low=0.0, high=0.6, step=1),
    row(1, 0.4, 0, low=0.2, high=0.5, step=2),
    row(0, 0.1, 0, low=0.0, high=0.3, step=3),
]


class Mae(unittest.TestCase):
    def test_model_and_baseline_use_the_same_pairs(self):
        result = evaluate(FIXTURE)
        self.assertEqual(result["pairs"], 4)
        self.assertAlmostEqual(result["mae"]["model"], 0.325)
        self.assertAlmostEqual(result["mae"]["baseline"], 0.5)
        self.assertAlmostEqual(result["mae"]["relative_difference"], -0.35)

    def test_an_unusable_pair_is_dropped_for_both_and_counted(self):
        broken = row(1, math.nan, 0)
        result = evaluate(FIXTURE + [broken])
        self.assertEqual(result["pairs"], 4)
        self.assertAlmostEqual(result["mae"]["baseline"], 0.5)
        self.assertEqual(result["excluded"]["invalid_pair"], 1)

    def test_a_missing_value_or_unobserved_actual_is_invalid(self):
        for bad in (row(None, 0.5, 1), row(1, None, 1), row(1, 0.5, None), row(2, 0.5, 1), row(1, 0.5, True)):
            result = evaluate(FIXTURE + [bad])
            self.assertEqual(result["pairs"], 4, bad)
            self.assertEqual(result["excluded"]["invalid_pair"], 1, bad)

    def test_unobserved_hours_are_not_scored(self):
        unobserved = [row(None, 0.5, 1, status=status) for status in ("no_reading", "no_reading", "unknown", "ambiguous")]
        result = evaluate(FIXTURE + unobserved)
        self.assertEqual(result["pairs"], 4)
        self.assertEqual(result["excluded"]["missing_targets"], {"no_reading": 2, "unknown": 1, "ambiguous": 1})
        self.assertAlmostEqual(result["mae"]["model"], 0.325)

    def test_relative_difference_is_positive_when_the_baseline_wins(self):
        rows = [row(1, 0.0, 1), row(0, 1.0, 0)]
        result = evaluate(rows)
        self.assertEqual(result["mae"]["model"], 1.0)
        self.assertEqual(result["mae"]["baseline"], 0.0)
        self.assertIsNone(result["mae"]["relative_difference"])

        worse = evaluate([row(1, 0.5, 1), row(0, 0.5, 0), row(1, 0.9, 0)])
        self.assertGreater(worse["mae"]["relative_difference"], 0)

    def test_empty_input_has_no_scores(self):
        result = evaluate([])
        self.assertEqual(result["pairs"], 0)
        self.assertIsNone(result["mae"]["model"])
        self.assertIsNone(result["mae"]["baseline"])
        self.assertIsNone(result["mae"]["relative_difference"])
        self.assertIsNone(result["coverage"]["q10_q90"])
        self.assertIsNone(result["outage"]["model"]["precision"])
        self.assertIsNone(result["outage"]["model"]["recall"])
        self.assertIsNone(result["outage"]["model"]["f1"])
        self.assertEqual(result["by_horizon"], [])
        self.assertEqual(result["largest_errors"], [])
        self.assertIsNone(result["uncertainty"]["relative_difference_ci95"])


class Coverage(unittest.TestCase):
    def test_share_of_actuals_inside_the_q10_q90_band_inclusive(self):
        result = evaluate(FIXTURE)
        # Pair 3: actual 1 outside [0.2, 0.5]. The other three are inside, bounds included.
        self.assertAlmostEqual(result["coverage"]["q10_q90"], 0.75)
        self.assertEqual(result["coverage"]["inside"], 3)


class Outage(unittest.TestCase):
    def test_threshold_is_fixed_at_one_half(self):
        self.assertEqual(OUTAGE_THRESHOLD, 0.5)

    def test_precision_recall_f1_for_model_and_baseline(self):
        result = evaluate(FIXTURE)
        self.assertEqual(result["outage"]["observations"], 2)
        self.assertEqual(result["outage"]["available_observations"], 2)
        model = result["outage"]["model"]
        self.assertEqual((model["tp"], model["fp"], model["fn"], model["tn"]), (2, 1, 0, 1))
        self.assertAlmostEqual(model["precision"], 2 / 3)
        self.assertEqual(model["recall"], 1.0)
        self.assertAlmostEqual(model["f1"], 0.8)
        baseline = result["outage"]["baseline"]
        self.assertEqual((baseline["tp"], baseline["fp"], baseline["fn"], baseline["tn"]), (1, 1, 1, 1))
        self.assertEqual((baseline["precision"], baseline["recall"], baseline["f1"]), (0.5, 0.5, 0.5))

    def test_a_median_of_exactly_one_half_is_not_an_outage(self):
        result = evaluate([row(0, 0.5, 1)])
        self.assertEqual(result["outage"]["model"]["tp"], 0)
        self.assertEqual(result["outage"]["model"]["fn"], 1)

    def test_no_outage_in_the_data_leaves_recall_and_f1_undefined(self):
        quiet = [row(1, 0.9, 1), row(1, 0.8, 1)]
        scores = evaluate(quiet)["outage"]["model"]
        self.assertIsNone(scores["precision"])
        self.assertIsNone(scores["recall"])
        self.assertIsNone(scores["f1"])
        self.assertEqual(evaluate(quiet)["outage"]["observations"], 0)

    def test_false_alarms_without_any_outage_give_zero_precision_and_no_f1(self):
        scores = evaluate([row(1, 0.1, 1), row(1, 0.9, 1)])["outage"]["model"]
        self.assertEqual(scores["precision"], 0.0)
        self.assertIsNone(scores["recall"])
        self.assertIsNone(scores["f1"])

    def test_outages_but_no_alarm_gives_zero_recall_and_f1_with_undefined_precision(self):
        scores = evaluate([row(0, 0.9, 1), row(1, 0.9, 1)])["outage"]["model"]
        self.assertIsNone(scores["precision"])
        self.assertEqual(scores["recall"], 0.0)
        self.assertEqual(scores["f1"], 0.0)

    def test_scores_from_counts(self):
        self.assertEqual(outage_scores(0, 0, 0, 5), {"tp": 0, "fp": 0, "fn": 0, "tn": 5, "precision": None, "recall": None, "f1": None})


class ByHorizon(unittest.TestCase):
    def test_groups_by_hours_after_the_cutoff(self):
        rows = FIXTURE + [row(1, 0.9, 1, step=0, elevator="E2")]
        result = evaluate(rows)["by_horizon"]
        self.assertEqual([entry["hours_after_cutoff"] for entry in result], [0, 1, 2, 3])
        first = result[0]
        self.assertEqual(first["pairs"], 2)
        self.assertAlmostEqual(first["mae"]["model"], (0.2 + 0.1) / 2)
        self.assertAlmostEqual(first["mae"]["baseline"], 0.0)
        self.assertIsNone(first["mae"]["relative_difference"])
        self.assertEqual(result[2]["pairs"], 1)
        self.assertEqual(result[2]["coverage"]["q10_q90"], 0.0)

    def test_hours_without_pairs_do_not_appear(self):
        result = evaluate([row(1, 0.9, 1, step=7)])["by_horizon"]
        self.assertEqual([entry["hours_after_cutoff"] for entry in result], [7])


class LargestErrors(unittest.TestCase):
    def test_ranks_by_model_error_and_is_deterministic(self):
        result = evaluate(FIXTURE, top_errors=2)["largest_errors"]
        self.assertEqual([entry["abs_error"] for entry in result], [0.6, 0.4])
        top = result[0]
        self.assertEqual(top["window_id"], "E1@2017-03-01T05:00:00Z")
        self.assertEqual(top["target_hour"], "2017-03-01T07:00:00Z")
        self.assertEqual((top["actual"], top["median"], top["baseline"]), (1, 0.4, 0))
        self.assertEqual(top["baseline_abs_error"], 1)

    def test_ties_break_on_window_then_hour(self):
        rows = [row(1, 0.5, 1, elevator="B"), row(1, 0.5, 1, elevator="A", step=1), row(1, 0.5, 1, elevator="A")]
        result = evaluate(rows, top_errors=3)["largest_errors"]
        self.assertEqual(
            [(entry["window_id"][0], entry["target_hour"][11:13]) for entry in result],
            [("A", "05"), ("A", "06"), ("B", "05")],
        )

    def test_counts_how_many_pairs_share_the_largest_error(self):
        rows = [row(1, 0.0, 1, elevator="A"), row(0, 1.0, 0, elevator="B"), row(1, 0.5, 1, elevator="C")]
        result = evaluate(rows, top_errors=1)
        self.assertEqual(result["largest_errors_tied"], {"abs_error": 1.0, "pairs": 2})
        self.assertIsNone(evaluate([])["largest_errors_tied"])

    def test_trimming_while_streaming_keeps_the_true_top(self):
        accumulator = Accumulator(top_errors=3)
        errors = [0.05 * index for index in range(1, 40)]
        for index, error in enumerate(errors):
            accumulator.add(row(1, 1 - error, 1, elevator=f"E{index:02d}"))
        top = accumulator.result()["largest_errors"]
        self.assertEqual([entry["abs_error"] for entry in top], [round(value, 4) for value in sorted(errors, reverse=True)[:3]])


class Uncertainty(unittest.TestCase):
    def test_needs_at_least_two_elevators(self):
        self.assertIsNone(evaluate(FIXTURE)["uncertainty"]["relative_difference_ci95"])

    def test_bootstrap_resamples_elevators_and_is_reproducible(self):
        rows = []
        for index in range(8):
            rows.append(row(1, 0.9, 1, elevator=f"E{index}"))
            rows.append(row(0, 0.3, 1 if index % 2 else 0, elevator=f"E{index}", step=1))
        first = evaluate(rows)["uncertainty"]
        second = evaluate(rows)["uncertainty"]
        self.assertEqual(first, second)
        low, high = first["relative_difference_ci95"]
        self.assertLessEqual(low, high)
        point = evaluate(rows)["mae"]["relative_difference"]
        self.assertLessEqual(low, point + 1e-9)
        self.assertGreaterEqual(high, point - 1e-9)
        self.assertEqual(first["method"], "bootstrap over elevators")
        self.assertEqual(first["elevators"], 8)


if __name__ == "__main__":
    unittest.main()
