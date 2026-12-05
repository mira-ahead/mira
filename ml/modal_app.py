import modal

app = modal.App("mira-forecast")

image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("git")
    .uv_pip_install("torch", extra_index_url="https://download.pytorch.org/whl/cpu")
    .uv_pip_install("numpy", "fastapi[standard]", "git+https://github.com/mistralai/timestral.git")
    .add_local_python_source("forecast")
)


@app.function(image=image, secrets=[modal.Secret.from_name("mira-forecast")], timeout=600)
@modal.asgi_app()
def web():
    import hmac
    import os

    from fastapi import FastAPI, Header, HTTPException
    from pydantic import BaseModel

    from forecast import forecast_items

    class Item(BaseModel):
        id: str
        series: list[float]

    class ForecastRequest(BaseModel):
        items: list[Item]
        horizon: int = 24

    api = FastAPI()

    @api.post("/forecast")
    def forecast(request: ForecastRequest, authorization: str = Header(default="")):
        expected = f"Bearer {os.environ['FORECAST_TOKEN']}"
        if not hmac.compare_digest(authorization, expected):
            raise HTTPException(status_code=401, detail="invalid_token")
        items = [item.model_dump() for item in request.items]
        return {"items": forecast_items(items, request.horizon)}

    return api