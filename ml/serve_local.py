import os

import uvicorn

from clickhouse_env import load_envs
from forecast_api import create_app

if __name__ == "__main__":
    load_envs()
    uvicorn.run(create_app(), host="127.0.0.1", port=int(os.environ.get("FORECAST_PORT", "8000")))
