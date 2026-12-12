import unittest

from datetime import datetime, timezone

from forecast_job import build_series, connection_settings, to_rows

USER = {"CLICKHOUSE_USER": "mira", "CLICKHOUSE_PASSWORD": "secret"}


class ConnectionSettingsTest(unittest.TestCase):
    def test_local_http_url(self):
        settings = connection_settings({**USER, "CLICKHOUSE_URL": "http://localhost:8123"})
        self.assertEqual(
            settings,
            {"host": "localhost", "port": 8123, "username": "mira", "password": "secret", "secure": False},
        )

    def test_cloud_https_url(self):
        settings = connection_settings({**USER, "CLICKHOUSE_URL": "https://abc.clickhouse.cloud:8443"})
        self.assertEqual((settings["host"], settings["port"], settings["secure"]), ("abc.clickhouse.cloud", 8443, True))

    def test_url_without_port_uses_the_scheme_default(self):
        self.assertEqual(connection_settings({**USER, "CLICKHOUSE_URL": "https://abc.clickhouse.cloud"})["port"], 443)
        self.assertEqual(connection_settings({**USER, "CLICKHOUSE_URL": "http://localhost"})["port"], 80)

    def test_production_host_and_port_stay_https(self):
        env = {**USER, "CLICKHOUSE_HOST": "abc.clickhouse.cloud", "CLICKHOUSE_PORT": "8443"}
        settings = connection_settings({**env, "CLICKHOUSE_URL": "http://localhost:8123"})
        self.assertEqual((settings["host"], settings["port"], settings["secure"]), ("abc.clickhouse.cloud", 8443, True))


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
