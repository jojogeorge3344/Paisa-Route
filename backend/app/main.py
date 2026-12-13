"""PaisaFlow extras API (ADR-023). Never stores user finance data: that stays on the device and in the user's Drive."""
from fastapi import FastAPI

app = FastAPI(title="PaisaFlow extras API")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
