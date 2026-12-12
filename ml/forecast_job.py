import json
import os
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

HERE = os.path.dirname(os.path.abspath(__file__))


def load_env(path):
    if not os.path.exists(path):
        return
    with open(path) as file:
        for line in file:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip("'\""))


def load_envs():
    # The shell wins, then ml/.env, then the server's .env that `pnpm setup:local` reads.
    load_env(os.path.join(HERE, ".env"))
    load_env(os.path.join(HERE, "..", "apps", "server", ".env"))


def ask_timestral(items, horizon=24):
    body = json.dumps({"items": items, "horizon": horizon}).encode()
    request = urllib.request.Request(
        os.environ["FORECAST_URL"].rstrip("/") + "/forecast",
        data=body,
        headers={
            "Authorization": f"Bearer {os.environ['FORECAST_TOKEN']}",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(request, timeout=300) as response:
        return json.load(response)["items"]


DAYS = 14
NIGHT_END_HOUR = 6


def connection_settings(env):
    # CLICKHOUSE_HOST + CLICKHOUSE_PORT is the Modal secret of production and is always HTTPS.
    # CLICKHOUSE_URL is the variable of apps/server/.env: http:// for the local Docker, https:// for Cloud.
    if env.get("CLICKHOUSE_HOST"):
        host, port, secure = env["CLICKHOUSE_HOST"], int(env["CLICKHOUSE_PORT"]), True
    else:
        url = urlparse(env["CLICKHOUSE_URL"])
        secure = url.scheme == "https"
        host, port = url.hostname, url.port or (443 if secure else 80)
    return {
        "host": host,
        "port": port,
        "username": env["CLICKHOUSE_USER"],
        "password": env["CLICKHOUSE_PASSWORD"],
        "secure": secure,
    }


def connect():
    import clickhouse_connect

    return clickhouse_connect.get_client(**connection_settings(os.environ))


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


def write_forecasts(client, table, rows):
    client.insert(table, rows, column_names=COLUMNS)


def run():
    load_envs()
    table = os.environ.get("FORECASTS_TABLE", "default.forecasts")
    now_ts = int(time.time())
    settings = connection_settings(os.environ)
    scheme = "https" if settings["secure"] else "http"
    print(f"connexion {settings['username']}@{scheme}://{settings['host']}:{settings['port']} -> {table}")
    client = connect()
    items = build_series(read_readings(client, now_ts), now_ts)
    print(f"{len(items)} séries d'entrée, longueur max {max((len(i['series']) for i in items), default=0)} h")
    if not items:
        raise SystemExit("aucune série exploitable: collecte plus de relevés (voir CONTRIBUTING.md)")
    forecasts = ask_timestral(items)
    made_at = datetime.fromtimestamp(now_ts, tz=timezone.utc)
    rows = to_rows(forecasts, made_at)
    write_forecasts(client, table, rows)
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
