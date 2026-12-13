import modal

app = modal.App("mira-forecast-job")

image = (
    modal.Image.debian_slim(python_version="3.12")
    .uv_pip_install("clickhouse-connect")
    .add_local_python_source("forecast_job", "clickhouse_env")
)


@app.function(
    image=image,
    secrets=[modal.Secret.from_name("mira-forecast-job")],
    schedule=modal.Cron("50 9,14,20 * * *", timezone="Europe/Paris"),
    timeout=900,
)
def run():
    import forecast_job

    forecast_job.run()
