import os
import sys

import uvicorn

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from forecast_api import create_app
from forecast_job import load_envs

if __name__ == "__main__":
    load_envs()
    if not os.environ.get("FORECAST_TOKEN"):
        sys.exit("Set FORECAST_TOKEN (see ml/.env.example)")
    uvicorn.run(create_app(), host="127.0.0.1", port=int(os.environ.get("FORECAST_PORT", "8000")))
