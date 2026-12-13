import unittest

from datetime import datetime, timezone

from clickhouse_env import connection_settings
from forecast_job import build_series, to_rows

USER = {"CLICKHOUSE_USER": "mira", "CLICKHOUSE_PASSWORD": "secret"}


class ConnectionSettingsTest(unittest.TestCase):
    def test_settings_follow_the_url_scheme_or_the_production_host(self):
        cases = [
            ({"CLICKHOUSE_URL": "http://localhost:8123"}, ("localhost", 8123, False)),
            ({"CLICKHOUSE_URL": "https://abc.clickhouse.cloud:8443"}, ("abc.clickhouse.cloud", 8443, True)),
            ({"CLICKHOUSE_URL": "https://abc.clickhouse.cloud"}, ("abc.clickhouse.cloud", 443, True)),
            ({"CLICKHOUSE_URL": "http://localhost"}, ("localhost", 80, False)),
            (
                {"CLICKHOUSE_URL": "http://localhost:8123", "CLICKHOUSE_HOST": "h.cloud", "CLICKHOUSE_PORT": "8443"},
                ("h.cloud", 8443, True),
            ),
        ]
        for env, expected in cases:
            with self.subTest(env=env):
                settings = connection_settings({**USER, **env})
                self.assertEqual((settings["host"], settings["port"], settings["secure"]), expected)
                self.assertEqual((settings["username"], settings["password"]), ("mira", "secret"))


class SeriesAndRowsTest(unittest.TestCase):
    def test_series_forward_fills_missing_hours(self):
        series = build_series({"A": [(100, 1.0), (103, 0.0)]}, now_ts=103 * 3600)
        self.assertEqual(series, [{"id": "A", "series": [1.0, 1.0, 1.0, 0.0]}])

    def test_series_whose_last_reading_is_older_than_a_day_are_dropped(self):
        self.assertEqual(build_series({"A": [(100, 1.0)]}, now_ts=126 * 3600), [])

    def test_rows_start_at_the_next_full_hour(self):
        made_at = datetime(2026, 1, 1, 10, 30, tzinfo=timezone.utc)
        rows = to_rows([{"id": "A", "low": [0.1, 0.2], "median": [0.5, 0.6], "high": [0.9, 1.0]}], made_at)
        self.assertEqual([row[2].hour for row in rows], [11, 12])
        self.assertEqual(rows[0][0], "A")
        self.assertEqual(rows[0][1], made_at)
        self.assertEqual(rows[0][6], "timestral-5m")


if __name__ == "__main__":
    unittest.main()
