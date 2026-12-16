"""Journey Service: builds, measures and scores multimodal journeys (REST API)."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.routes import router
from app.transport_client import TransportClient

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("journey-service")


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.client = TransportClient()
    yield
    await app.state.client.close()


app = FastAPI(
    title="MobiMix - Journey Service",
    description="Combines walking, cycling, shared e-bikes (Voi), tram, bus, Navibus and carpooling into "
    "scored multimodal journeys around Nantes.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/api/journeys/docs",
    openapi_url="/api/journeys/openapi.json",
)
app.include_router(router)
