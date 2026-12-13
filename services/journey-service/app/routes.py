import uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Query, Request

from app.planner import factors as F
from app.planner.engine import Planner
from app.planner.legs import public
from app.schemas import SearchRequest, SearchResponse
from app.transport_client import TransportError

router = APIRouter(prefix="/api/journeys")
PARIS = ZoneInfo("Europe/Paris")


@router.get("/health")
async def health(request: Request):
    """The service is stateless (no database): it is up as long as it answers."""
    try:
        transport = (await request.app.state.client.health()).get("status")
    except TransportError as exc:
        transport = f"unreachable ({exc.code})"
    return {"service": "journey-service", "status": "ok", "transport_data_service": transport}


@router.get("/geocode")
async def geocode(request: Request, q: str = Query(..., min_length=2), limit: int = Query(5, ge=1, le=10)):
    """Proxy to the Transportation Data Service so the frontend talks to a single REST API."""
    try:
        return await request.app.state.client.geocode(q, limit)
    except TransportError as exc:
        raise HTTPException(503, detail={"code": exc.code, "message": str(exc)})


@router.get("/scoring")
async def scoring_rules(request: Request):
    """Everything used to compute journeys, for transparency."""
    client = request.app.state.client
    (fares, fares_live), (co2, co2_live) = await client.fares(), await client.co2_factors()
    return {
        "priority_weights": F.PRIORITY_WEIGHTS,
        "score_formula": "score = 100 x (1 - sum(weight_k x normalized_k)); normalized_k = 0 for the best "
        "journey and 1 for the worst on time, cost, CO2 and comfort",
        "comfort_formula": "comfort = 100 - 15 x transfers - 1 x (walk min over 10) "
        "- 0.5 x (bike min over 15) - 0.5 x waiting min",
        "comfort_parameters": F.COMFORT,
        "speeds_m_per_min": {"walk": F.WALK_M_PER_MIN, "bike": F.BIKE_M_PER_MIN, "car_estimate": F.CAR_M_PER_MIN},
        "co2_g_per_km": co2,
        "co2_source": "ADEME Impact CO2 (live)" if co2_live else "ADEME Impact CO2 (stored defaults)",
        "boat_co2_assumption": "no ADEME factor for river shuttles: bus factor used",
        "fares": fares,
        "fares_source": "Nantes Métropole Open Data (live)" if fares_live else "stored defaults",
        "estimates": {"carpool_eur_per_km": F.CARPOOL_EUR_PER_KM, "train_eur_per_km_if_no_fare": F.TRAIN_EUR_PER_KM},
    }


@router.post("/search", response_model=SearchResponse)
async def search(request: Request, body: SearchRequest):
    depart = body.departure_time or datetime.now(PARIS)
    if depart.tzinfo is None:
        depart = depart.replace(tzinfo=PARIS)
    depart = depart.astimezone(PARIS)  # timetables are in local time

    origin = body.origin.model_dump()
    destination = body.destination.model_dump()
    origin["name"] = body.origin.label or "Start"
    destination["name"] = body.destination.label or "Destination"
    prefs = body.preferences.model_dump()

    planner = Planner(request.app.state.client)
    try:
        journeys, warnings = await planner.plan(origin, destination, depart, prefs)
    except ValueError as exc:
        raise HTTPException(422, detail={"code": "INVALID_SEARCH", "message": str(exc)})

    search_id = uuid.uuid4().hex
    result = {
        "search_id": search_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "origin": body.origin.model_dump(),
        "destination": body.destination.model_dump(),
        "departure_time": depart.isoformat(),
        "preferences": prefs,
        "journeys": [
            {
                "id": uuid.uuid4().hex[:12],
                "title": j["title"],
                "badges": j["badges"],
                "score": j["score"],
                "summary": j["summary"],
                "segments": [public(s) for s in j["segments"]],
                "notes": j["notes"],
            }
            for j in journeys
        ],
        "warnings": warnings,
    }
    return result
