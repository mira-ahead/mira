import hmac
import os

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel


class Item(BaseModel):
    id: str
    series: list[float]


class ForecastRequest(BaseModel):
    items: list[Item]
    horizon: int = 24


def create_app() -> FastAPI:
    from forecast import forecast_items

    token = os.environ["FORECAST_TOKEN"]
    api = FastAPI()

    @api.post("/forecast")
    def forecast(request: ForecastRequest, authorization: str = Header(default="")):
        if not hmac.compare_digest(authorization, f"Bearer {token}"):
            raise HTTPException(status_code=401, detail="invalid_token")
        items = [item.model_dump() for item in request.items]
        return {"items": forecast_items(items, request.horizon)}

    return api
