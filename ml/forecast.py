import os

import numpy as np

DEFAULT_MODEL = "mistralai/Timestral-5M"
MODEL = os.environ.get("TIMESTRAL_MODEL", DEFAULT_MODEL)
LOW, HIGH = 0.1, 0.9

_forecasters: dict = {}


def get_forecaster(model: str | None = None):
    model = model or MODEL
    if model not in _forecasters:
        from timestral import TimestralForecaster

        _forecasters[model] = TimestralForecaster.from_pretrained(model)
    return _forecasters[model]


def as_rates(values: np.ndarray) -> list[list[float]]:
    return np.clip(values, 0, 1).astype(np.float64).round(4).tolist()


def forecast_items(items: list[dict], horizon: int, model: str | None = None) -> list[dict]:
    groups: dict[int, list[int]] = {}
    for index, item in enumerate(items):
        groups.setdefault(len(item["series"]), []).append(index)

    results: list[dict | None] = [None] * len(items)
    for indexes in groups.values():
        context = np.array([items[i]["series"] for i in indexes], dtype=np.float32)[:, None, :]
        forecast = get_forecaster(model).forecast(context, prediction_length=horizon)

        bands = {
            "low": as_rates(forecast.quantile(LOW).numpy().reshape(len(indexes), horizon)),
            "median": as_rates(forecast.median.numpy().reshape(len(indexes), horizon)),
            "high": as_rates(forecast.quantile(HIGH).numpy().reshape(len(indexes), horizon)),
        }
        for row, i in enumerate(indexes):
            results[i] = {"id": items[i]["id"], **{name: band[row] for name, band in bands.items()}}

    return results