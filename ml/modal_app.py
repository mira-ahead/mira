import modal

app = modal.App("mira-forecast")

image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("git")
    .uv_pip_install("torch", extra_index_url="https://download.pytorch.org/whl/cpu")
    .uv_pip_install("numpy", "fastapi[standard]", "git+https://github.com/mistralai/timestral.git")
    .add_local_python_source("forecast", "forecast_api")
)


@app.function(image=image, secrets=[modal.Secret.from_name("mira-forecast")], timeout=600)
@modal.asgi_app()
def web():
    from forecast_api import create_app

    return create_app()
