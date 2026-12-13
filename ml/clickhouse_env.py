import os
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


def connect(settings=None):
    import clickhouse_connect

    if settings is None:
        load_envs()
        settings = connection_settings(os.environ)
    return clickhouse_connect.get_client(**settings)
