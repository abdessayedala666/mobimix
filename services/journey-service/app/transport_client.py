"""HTTP client for the Transportation Data Service (the Journey Service never calls
external APIs directly)."""
import asyncio
import logging
import time
from datetime import datetime

import httpx

from app.config import settings
from app.planner import factors as F
from app.planner.transit_search import NetworkIndex

log = logging.getLogger(__name__)


class TransportError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


class TransportClient:
    def __init__(self, base_url: str = settings.transport_service_url):
        self.http = httpx.AsyncClient(base_url=base_url, timeout=settings.http_timeout_s)
        self._index: NetworkIndex | None = None
        self._index_loaded_at = 0.0
        self._index_lock = asyncio.Lock()
        self._reference: dict[str, tuple[float, dict]] = {}

    async def close(self):
        await self.http.aclose()

    async def _get(self, path: str, **params) -> dict:
        try:
            resp = await self.http.get(path, params={k: v for k, v in params.items() if v is not None})
        except httpx.HTTPError as exc:
            raise TransportError("TRANSPORT_SERVICE_UNREACHABLE", str(exc)) from exc
        if resp.status_code >= 400:
            try:
                detail = resp.json().get("detail")
            except ValueError:
                detail = resp.text
            code = detail.get("code", f"HTTP_{resp.status_code}") if isinstance(detail, dict) else f"HTTP_{resp.status_code}"
            message = detail.get("message", str(detail)) if isinstance(detail, dict) else str(detail)
            raise TransportError(code, message)
        return resp.json()

    # ---- network (kept in memory, refreshed every hour) -------------------------
    async def network_index(self) -> NetworkIndex | None:
        fresh = time.monotonic() - self._index_loaded_at < settings.network_refresh_s
        if self._index is not None and fresh:
            return self._index
        async with self._index_lock:
            if self._index is not None and time.monotonic() - self._index_loaded_at < settings.network_refresh_s:
                return self._index
            try:
                data = await self._get("/network")
                self._index = await asyncio.to_thread(NetworkIndex, data)
                self._index_loaded_at = time.monotonic()
                log.info("network loaded: %s stops, %s patterns", len(data["stops"]), len(data["patterns"]))
            except TransportError as exc:
                log.warning("network unavailable: %s", exc)  # keep the previous index if any
        return self._index

    # ---- reference data with fallbacks -----------------------------------------
    async def _reference_data(self, path: str, fallback: dict) -> tuple[dict, bool]:
        cached = self._reference.get(path)
        if cached and time.monotonic() - cached[0] < 3600:
            return cached[1], True
        try:
            data = await self._get(path)
            self._reference[path] = (time.monotonic(), data)
            return data, True
        except TransportError:
            return (cached[1], True) if cached else (fallback, False)

    async def fares(self) -> tuple[dict, bool]:
        data, ok = await self._reference_data("/fares", F.DEFAULT_FARES)
        fares = {
            "naolib_ticket": data.get("naolib_ticket") or F.DEFAULT_FARES["naolib_ticket"],
            "bicloo_pay_as_you_go": data.get("bicloo_pay_as_you_go") or F.DEFAULT_FARES["bicloo_pay_as_you_go"],
        }
        if not fares["bicloo_pay_as_you_go"].get("tiers"):
            fares["bicloo_pay_as_you_go"] = F.DEFAULT_FARES["bicloo_pay_as_you_go"]
        return fares, ok

    async def co2_factors(self) -> tuple[dict, bool]:
        data, ok = await self._reference_data("/co2-factors", {"g_co2e_per_km": F.DEFAULT_CO2})
        return {**F.DEFAULT_CO2, **data.get("g_co2e_per_km", {})}, ok

    # ---- simple pass-through calls ----------------------------------------------
    async def health(self) -> dict:
        return await self._get("/health")

    async def geocode(self, q: str, limit: int = 5) -> dict:
        return await self._get("/geocode", q=q, limit=limit)

    async def route(self, a: dict, b: dict, profile: str) -> dict:
        return await self._get("/route", **{"from": f"{a['lon']},{a['lat']}", "to": f"{b['lon']},{b['lat']}",
                                            "profile": profile})

    async def bike_stations(self, p: dict, radius: int) -> dict:
        return await self._get("/bike/stations", lat=p["lat"], lon=p["lon"], radius=radius)

    async def bike_parks(self, p: dict, radius: int) -> list[dict]:
        return (await self._get("/bike/parks", lat=p["lat"], lon=p["lon"], radius=radius))["results"]

    async def carpool_areas(self, p: dict, radius: int) -> list[dict]:
        return (await self._get("/carpool/areas", lat=p["lat"], lon=p["lon"], radius=radius))["results"]

    async def train_stations(self, p: dict, radius: int) -> list[dict]:
        return (await self._get("/train/stations", lat=p["lat"], lon=p["lon"], radius=radius))["results"]

    async def train_journeys(self, from_id: str, to_id: str, when: datetime) -> list[dict]:
        data = await self._get("/train/journeys", **{"from": from_id, "to": to_id, "datetime": when.isoformat()})
        return data["results"]
