import json
import os
import time
import urllib.request
from datetime import datetime, timedelta, timezone

import clickhouse_connect


def load_env(path):
    if not os.path.exists(path):
        return
    with open(path) as file:
        for line in file:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ[key.strip()] = value.strip().strip("'\"")


load_env(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

URL = os.environ["FORECAST_URL"]
TOKEN = os.environ["FORECAST_TOKEN"]


def ask_timestral(items, horizon=24):
    body = json.dumps({"items": items, "horizon": horizon}).encode()
    request = urllib.request.Request(
        URL + "/forecast",
        data=body,
        headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=300) as response:
        return json.load(response)["items"]


DAYS = 14
NIGHT_END_HOUR = 6


def connect():
    return clickhouse_connect.get_client(
        host=os.environ["CLICKHOUSE_HOST"],
        port=int(os.environ["CLICKHOUSE_PORT"]),
        username=os.environ["CLICKHOUSE_USER"],
        password=os.environ["CLICKHOUSE_PASSWORD"],
        secure=True,
    )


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


TABLE = os.environ.get("FORECASTS_TABLE", "default.forecasts")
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


def write_forecasts(client, rows):
    client.insert(TABLE, rows, column_names=COLUMNS)


def run():
    now_ts = int(time.time())
    print(
        f"connexion {os.environ['CLICKHOUSE_USER']}@{os.environ['CLICKHOUSE_HOST']}"
        f":{os.environ['CLICKHOUSE_PORT']} -> {TABLE}"
    )
    client = connect()
    items = build_series(read_readings(client, now_ts), now_ts)
    forecasts = ask_timestral(items)
    made_at = datetime.fromtimestamp(now_ts, tz=timezone.utc)
    rows = to_rows(forecasts, made_at)
    write_forecasts(client, rows)
    written = client.query(
        f"SELECT count(), uniqExact(elevator_id) FROM {TABLE} WHERE made_at = {{made_at:DateTime}}",
        parameters={"made_at": made_at},
    ).result_rows[0]
    print(f"envoyé {len(rows)} lignes, relu {written[0]} lignes pour {written[1]} ascenseurs dans {TABLE}")


if __name__ == "__main__":
    run()