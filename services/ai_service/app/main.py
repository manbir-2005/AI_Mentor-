from contextlib import asynccontextmanager

from fastapi import FastAPI

from .api import router
from .providers.base import close_http_client


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    close_http_client()


app = FastAPI(
    title="AI Mentor AI Service",
    version="0.1.0",
    description="Validated AI content generation for Phase 1",
    lifespan=lifespan,
)

app.include_router(router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "ai-service", "version": "0.1.0"}
