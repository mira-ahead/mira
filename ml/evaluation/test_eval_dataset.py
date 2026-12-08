import os
import tempfile
import unittest
from datetime import date

from evaluation import build_eval_dataset

from evaluation.eval_dataset import (
    AMBIGUOUS,
    HOUR,
    NO_CONTEXT_READING,
    NO_OBSERVED_TARGET,
    NO_READING,
    OBSERVED,
    STALE_CONTEXT,
    UNKNOWN,
    Summary,
    build_window,
    cutoff_timestamp,
    group_readings,
    iso_utc,
    read_span,
)

DAY = date(2017, 3, 1)
CUTOFF = cutoff_timestamp(DAY)


def window(readings, cutoff=CUTOFF):
    series = group_readings([("E", ts, value) for ts, value in readings])
    return build_window("E", series["E"], cutoff)


def context_window(readings):
    return window(readings + [(CUTOFF + 22 * HOUR, 1)])


class Cutoff(unittest.TestCase):
    def test_is_six_in_paris_stored_in_utc(self):
        self.assertEqual(iso_utc(CUTOFF), "2017-03-01T05:00:00Z")
        self.assertEqual(iso_utc(cutoff_timestamp(date(2017, 7, 1))), "2017-07-01T04:00:00Z")

    def test_daylight_saving_change_days_keep_six_in_paris(self):
        self.assertEqual(iso_utc(cutoff_timestamp(date(2017, 3, 26))), "2017-03-26T04:00:00Z")
        self.assertEqual(iso_utc(cutoff_timestamp(date(2017, 10, 29))), "2017-10-29T05:00:00Z")

    def test_read_span_covers_context_and_horizon(self):
        since, until = read_span(DAY, DAY)
        self.assertEqual(since, CUTOFF - 336 * HOUR)
        self.assertEqual(until, CUTOFF + 24 * HOUR)


class Context(unittest.TestCase):
    def test_reading_at_the_cutoff_is_not_in_the_context(self):
        result = context_window([(CUTOFF - 2 * HOUR, 1), (CUTOFF, 0)])
        self.assertEqual(result["context"][-1], 1)
        self.assertEqual(set(result["context"]), {1})

    def test_reading_one_second_before_the_cutoff_is_in_the_context(self):
        result = context_window([(CUTOFF - 2 * HOUR, 1), (CUTOFF - 1, 0)])
        self.assertEqual(result["context"][-1], 0)

    def test_context_ends_the_hour_before_the_cutoff_and_forward_fills(self):
        result = context_window([(CUTOFF - 5 * HOUR - 60, 0), (CUTOFF - 3 * HOUR, 1)])
        self.assertEqual(result["context"], [0, 0, 0, 1, 1, 1])
        self.assertEqual(result["context_start"], iso_utc(CUTOFF - 6 * HOUR))
        self.assertEqual(result["context_observed_hours"], 2)

    def test_last_reading_of_an_hour_wins(self):
        result = context_window([(CUTOFF - 2 * HOUR, 1), (CUTOFF - 2 * HOUR + 600, 0)])
        self.assertEqual(result["context"], [0, 0])

    def test_unknown_readings_do_not_enter_the_context(self):
        result = context_window([(CUTOFF - 3 * HOUR, 1), (CUTOFF - 2 * HOUR, None)])
        self.assertEqual(result["context"], [1, 1, 1])

    def test_readings_older_than_14_days_are_ignored(self):
        self.assertEqual(window([(CUTOFF - 336 * HOUR - 1, 1)]), NO_CONTEXT_READING)

    def test_reading_exactly_14_days_before_is_kept(self):
        result = context_window([(CUTOFF - 336 * HOUR, 1), (CUTOFF - HOUR, 1)])
        self.assertEqual(len(result["context"]), 336)

    def test_only_unknown_readings_give_no_context(self):
        self.assertEqual(window([(CUTOFF - HOUR, None), (CUTOFF + HOUR, 1)]), NO_CONTEXT_READING)

    def test_stale_context(self):
        self.assertEqual(window([(CUTOFF - 25 * HOUR - 1, 1), (CUTOFF + HOUR, 1)]), STALE_CONTEXT)

    def test_context_fresh_enough_at_24_hours(self):
        self.assertIsInstance(window([(CUTOFF - 24 * HOUR, 1), (CUTOFF + HOUR, 1)]), dict)


class Target(unittest.TestCase):
    def test_reading_at_the_cutoff_is_in_the_first_target_hour(self):
        result = window([(CUTOFF - HOUR, 1), (CUTOFF, 0)])
        self.assertEqual(result["target"][0], 0)
        self.assertEqual(result["target_status"][0], OBSERVED)

    def test_target_covers_24_hours_and_excludes_the_next_one(self):
        result = window([(CUTOFF - HOUR, 1), (CUTOFF + 23 * HOUR + 59, 0), (CUTOFF + 24 * HOUR, 1)])
        self.assertEqual(len(result["target"]), 24)
        self.assertEqual(result["target"][23], 0)
        self.assertEqual(result["target_start"], iso_utc(CUTOFF))

    def test_hours_without_a_reading_are_missing_not_filled(self):
        result = window([(CUTOFF - HOUR, 1), (CUTOFF + 2 * HOUR, 0)])
        self.assertEqual(result["target"][:4], [None, None, 0, None])
        self.assertEqual(result["target_status"][:4], [NO_READING, NO_READING, OBSERVED, NO_READING])

    def test_unknown_hour_is_missing(self):
        result = window([(CUTOFF - HOUR, 1), (CUTOFF + HOUR, None), (CUTOFF + 2 * HOUR, 1)])
        self.assertEqual(result["target"][1], None)
        self.assertEqual(result["target_status"][1], UNKNOWN)

    def test_conflicting_readings_in_an_hour_are_ambiguous(self):
        result = window([(CUTOFF - HOUR, 1), (CUTOFF + 60, 1), (CUTOFF + 1800, 0), (CUTOFF + 2 * HOUR, 1)])
        self.assertEqual(result["target"][0], None)
        self.assertEqual(result["target_status"][0], AMBIGUOUS)

    def test_known_and_unknown_readings_in_an_hour_are_ambiguous(self):
        result = window([(CUTOFF - HOUR, 1), (CUTOFF + 60, 1), (CUTOFF + 1800, None), (CUTOFF + 2 * HOUR, 1)])
        self.assertEqual(result["target_status"][0], AMBIGUOUS)

    def test_agreeing_readings_in_an_hour_are_observed(self):
        result = window([(CUTOFF - HOUR, 0), (CUTOFF + 60, 1), (CUTOFF + 1800, 1)])
        self.assertEqual(result["target"][0], 1)

    def test_target_never_leaks_into_the_context(self):
        result = window([(CUTOFF - HOUR, 1), (CUTOFF + HOUR, 0)])
        self.assertEqual(set(result["context"]), {1})

    def test_window_without_an_observed_target_is_excluded(self):
        self.assertEqual(window([(CUTOFF - HOUR, 1), (CUTOFF + HOUR, None)]), NO_OBSERVED_TARGET)


class Counting(unittest.TestCase):
    def test_summary_counts_windows_hours_and_reasons(self):
        summary = Summary()
        kept = window([(CUTOFF - HOUR, 1), (CUTOFF + HOUR, 0), (CUTOFF + 2 * HOUR, None)])
        summary.record("E", kept)
        summary.record("F", NO_CONTEXT_READING)
        manifest = summary.manifest(DAY, DAY, 2)
        self.assertEqual(manifest["candidate_windows"], 2)
        self.assertEqual(manifest["window_count"], 1)
        self.assertEqual(manifest["elevator_count"], 1)
        self.assertEqual(manifest["excluded_windows"][NO_CONTEXT_READING], 1)
        self.assertEqual(manifest["target_hours"]["eligible"], 1)
        self.assertEqual(manifest["target_hours"]["missing"], 23)
        self.assertEqual(manifest["target_hours"]["missing_by_reason"][UNKNOWN], 1)
        self.assertEqual(manifest["target_hours"]["total"], 24)

    def test_rebuilding_the_same_readings_gives_the_same_windows(self):
        readings = [(CUTOFF - 3 * HOUR, 1), (CUTOFF + HOUR, 0)]
        self.assertEqual(window(readings), window(list(readings)))


class SameSecondConflict(unittest.TestCase):
    def test_contradicting_readings_at_one_second_are_not_in_the_context(self):
        result = context_window([(CUTOFF - 3 * HOUR, 0), (CUTOFF - HOUR, 0), (CUTOFF - HOUR, 1)])
        self.assertEqual(result["context"], [0, 0, 0])

    def test_input_order_does_not_matter(self):
        a = context_window([(CUTOFF - 3 * HOUR, 0), (CUTOFF - HOUR, 0), (CUTOFF - HOUR, 1)])
        b = context_window([(CUTOFF - 3 * HOUR, 0), (CUTOFF - HOUR, 1), (CUTOFF - HOUR, 0)])
        self.assertEqual(a["context"], b["context"])

    def test_three_readings_with_a_conflict_stay_dropped(self):
        result = context_window([(CUTOFF - 3 * HOUR, 0), (CUTOFF - HOUR, 0), (CUTOFF - HOUR, 1), (CUTOFF - HOUR, 1)])
        self.assertEqual(result["context"], [0, 0, 0])

    def test_conflict_in_the_target_hour_is_ambiguous(self):
        result = window([(CUTOFF - HOUR, 1), (CUTOFF + 60, 0), (CUTOFF + 60, 1), (CUTOFF + 2 * HOUR, 1)])
        self.assertEqual(result["target"][0], None)
        self.assertEqual(result["target_status"][0], AMBIGUOUS)

    def test_identical_duplicates_are_not_a_conflict(self):
        result = window([(CUTOFF - HOUR, 1), (CUTOFF + 60, 1), (CUTOFF + 60, 1)])
        self.assertEqual(result["target"][0], 1)


class Build(unittest.TestCase):
    ROWS = [("E", CUTOFF - 3 * HOUR, 1), ("E", CUTOFF + HOUR, 0), ("F", CUTOFF - HOUR, 1), ("F", CUTOFF + 2 * HOUR, None)]

    def run_build(self, directory, name):
        path = os.path.join(directory, name)
        manifest = build_eval_dataset.build(list(self.ROWS), DAY, DAY, path)
        with open(path, "rb") as file:
            return manifest, file.read()

    def test_building_twice_gives_the_same_manifest_and_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            first, first_bytes = self.run_build(directory, "a.gz")
            second, second_bytes = self.run_build(directory, "b.gz")
        self.assertEqual(first, second)
        self.assertEqual(first_bytes, second_bytes)
        self.assertEqual(first["window_count"], 1)

    def test_query_keeps_only_verified_mappings(self):
        query = build_eval_dataset.READINGS_QUERY
        self.assertIn("map.match IN ('exact', 'name')", query)
        self.assertIn("map.match = 'manual' AND manual.confidence = 'high'", query)
        self.assertIn("map.elevator_id != ''", query)


if __name__ == "__main__":
    unittest.main()
