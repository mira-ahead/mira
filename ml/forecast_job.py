import json
import os
import time
import urllib.request
from datetime import datetime, timedelta, timezone

from clickhouse_env import connect, connection_settings, load_envs


def ask_timestral(items, horizon=24):
    body = json.dumps({"items": items, "horizon": horizon}).encode()
    request = urllib.request.Request(
        os.environ["FORECAST_URL"] + "/forecast",
        data=body,
        headers={"Authorization": f"Bearer {os.environ['FORECAST_TOKEN']}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=300) as response:
        return json.load(response)["items"]


DAYS = 14
NIGHT_END_HOUR = 6


def read_readings(client, now_ts):
    since = (now_ts // 3600 - DAYS * 24) * 3600
    rows = client.query(
        "SELECT elevator_id, toUnixTimestamp(fetched_at) AS ts, status "
        "FROM default.elevator_readings "
        "WHERE ts >= {since:UInt32} AND status != 'unknown' "
        "AND toHour(fetched_at, 'Europe/Paris') >= {night_end:UInt8} "
        "ORDER BY elevator_id, ts",
        parameters={"since": since, "night_end": NIGHT_END_HOUR},
    ).result_rows
    readings = {}
    for elevator_id, ts, status in rows:
        value = 1.0 if status == "available" else 0.0
        readings.setdefault(elevator_id, []).append((ts // 3600, value))
    return readings


def build_series(readings, now_ts):
    last_hour = now_ts // 3600
    items = []
    for elevator_id, points in readings.items():
        if last_hour - points[-1][0] > 24:
            continue
        by_hour = dict(points)
        value = None
        series = []
        for hour in range(points[0][0], last_hour + 1):
            if hour in by_hour:
                value = by_hour[hour]
            series.append(value)
        items.append({"id": elevator_id, "series": series})
    return items


MODEL = "timestral-5m"
COLUMNS = ["elevator_id", "made_at", "target_hour", "low", "median", "high", "model"]


def to_rows(forecasts, made_at):
    rows = []
    first_hour = made_at.replace(minute=0, second=0, microsecond=0)
    for forecast in forecasts:
        for step in range(len(forecast["median"])):
            target_hour = first_hour + timedelta(hours=step + 1)
            rows.append(
                [
                    forecast["id"],
                    made_at,
                    target_hour,
                    forecast["low"][step],
                    forecast["median"][step],
                    forecast["high"][step],
                    MODEL,
                ]
            )
    return rows


def run():
    load_envs()
    table = os.environ.get("FORECASTS_TABLE", "default.forecasts")
    now_ts = int(time.time())
    settings = connection_settings(os.environ)
    print(f"connexion {settings['username']}@{settings['host']}:{settings['port']} secure={settings['secure']} -> {table}")
    client = connect(settings)
    items = build_series(read_readings(client, now_ts), now_ts)
    if not items:
        raise SystemExit("aucune série exploitable: collecte plus de relevés (voir CONTRIBUTING.md)")
    forecasts = ask_timestral(items)
    made_at = datetime.fromtimestamp(now_ts, tz=timezone.utc)
    rows = to_rows(forecasts, made_at)
    client.insert(table, rows, column_names=COLUMNS)
    written = client.query(
        "SELECT count(), uniqExact(elevator_id), any(model), min(target_hour), max(target_hour) "
        f"FROM {table} WHERE made_at = {{made_at:DateTime}}",
        parameters={"made_at": made_at},
    ).result_rows[0]
    print(
        f"envoyé {len(rows)} lignes, relu {written[0]} lignes pour {written[1]} ascenseurs dans {table}\n"
        f"modèle {written[2]}, made_at {made_at:%Y-%m-%d %H:%M:%S} UTC, "
        f"target_hour de {written[3]:%Y-%m-%d %H:%M} à {written[4]:%Y-%m-%d %H:%M} UTC"
    )


if __name__ == "__main__":
    run()
