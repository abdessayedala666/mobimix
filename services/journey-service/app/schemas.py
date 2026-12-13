"""API contract of the Journey Service (also shown in the OpenAPI docs at /api/journeys/docs)."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

Mode = Literal["WALK", "BIKE", "BICLOO", "BUS", "TRAM", "BOAT", "TRAIN", "CARPOOL"]
Priority = Literal["BALANCED", "FASTEST", "CHEAPEST", "GREENEST", "COMFORTABLE"]
ALL_MODES: list[Mode] = ["WALK", "BIKE", "BICLOO", "BUS", "TRAM", "BOAT", "TRAIN", "CARPOOL"]


class Point(BaseModel):
    label: str | None = None
    # roughly Loire-Atlantique: the project covers Nantes and its surroundings
    lat: float = Field(ge=46.8, le=47.9)
    lon: float = Field(ge=-2.7, le=-0.9)


class Preferences(BaseModel):
    priority: Priority = "BALANCED"
    allowed_modes: list[Mode] = Field(default_factory=lambda: list(ALL_MODES))
    max_walk_m: int = Field(1000, ge=200, le=3000)
    has_own_bike: bool = True


class SearchRequest(BaseModel):
    origin: Point
    destination: Point
    departure_time: datetime | None = Field(None, description="ISO 8601; default: now (Europe/Paris)")
    preferences: Preferences = Field(default_factory=Preferences)

    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "origin": {"label": "Gare de Nantes", "lat": 47.2177, "lon": -1.5417},
                    "destination": {"label": "Trentemoult", "lat": 47.1952, "lon": -1.5791},
                    "departure_time": "2026-12-15T08:30:00+01:00",
                    "preferences": {"priority": "GREENEST", "max_walk_m": 1000, "has_own_bike": True},
                }
            ]
        }
    }


class Place(BaseModel):
    name: str
    lat: float
    lon: float


class LineInfo(BaseModel):
    name: str
    color: str
    text_color: str
    headsign: str | None = None
    stops: int | None = None


class Segment(BaseModel):
    mode: Mode
    start: Place
    end: Place
    departure: str
    arrival: str
    duration_min: int
    wait_min: int
    distance_m: int
    line: LineInfo | None = None
    cost_eur: float
    co2_g: int
    source: str = Field(description="gtfs | ign | sncf | estimate")
    note: str | None = None


class Summary(BaseModel):
    duration_min: int
    cost_eur: float
    co2_g: int
    transfers: int
    walk_m: int
    bike_m: int
    wait_min: int
    comfort: int = Field(description="0-100")
    departure: str
    arrival: str
    modes: list[str]


class Journey(BaseModel):
    id: str
    title: str
    badges: list[str]
    score: int = Field(description="0-100, depends on the priority")
    summary: Summary
    segments: list[Segment]
    notes: list[str]


class SearchResponse(BaseModel):
    search_id: str
    created_at: str
    origin: Point
    destination: Point
    departure_time: str
    preferences: Preferences
    journeys: list[Journey]
    warnings: list[str]
