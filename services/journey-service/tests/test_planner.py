"""Unit tests for the planning logic (no network, no database).

Run:  pip install -r requirements.txt -r requirements-dev.txt && pytest
"""
from datetime import datetime
from zoneinfo import ZoneInfo

from app.planner import factors as F
from app.planner import legs, metrics, scoring
from app.planner.transit_search import NetworkIndex, search

PARIS = ZoneInfo("Europe/Paris")
TUESDAY_8AM = datetime(2026, 12, 15, 8, 0, tzinfo=PARIS)


def per_hour(n: int) -> dict:
    return {day: [n] * 24 for day in ("weekday", "saturday", "sunday")}


# A tiny network: tram line T goes A -> B -> C, bus line X goes C -> D.
NETWORK = {
    "default_fare": {"price_eur": 1.8, "validity_s": 3600},
    "stops": {
        "A": {"name": "Alpha", "lat": 47.2000, "lon": -1.5500, "modes": ["TRAM"]},
        "B": {"name": "Bravo", "lat": 47.2100, "lon": -1.5500, "modes": ["TRAM"]},
        "C": {"name": "Charlie", "lat": 47.2200, "lon": -1.5500, "modes": ["TRAM", "BUS"]},
        "D": {"name": "Delta", "lat": 47.2200, "lon": -1.5300, "modes": ["BUS"]},
    },
    "patterns": [
        {"id": "T:0", "route_id": "T", "line": "1", "mode": "TRAM", "color": "#007a45", "text_color": "#fff",
         "headsign": "Charlie", "stops": ["A", "B", "C"], "offsets_s": [0, 120, 300],
         "departures_per_hour": per_hour(10), "fare_eur": 1.8, "fare_validity_s": 3600},
        {"id": "X:0", "route_id": "X", "line": "X", "mode": "BUS", "color": "#333", "text_color": "#fff",
         "headsign": "Delta", "stops": ["C", "D"], "offsets_s": [0, 360],
         "departures_per_hour": per_hour(4), "fare_eur": 1.8, "fare_validity_s": 3600},
    ],
}


def test_direct_transit_option():
    index = NetworkIndex(NETWORK)
    origin, dest = {"lat": 47.2001, "lon": -1.5501}, {"lat": 47.2199, "lon": -1.5499}
    options = search(index, origin, dest, TUESDAY_8AM, {"TRAM", "BUS"}, 500)
    best = options[0]
    assert len(best.legs) == 1
    assert index.patterns[best.legs[0].pattern]["line"] == "1"
    assert best.legs[0].wait_min == 3  # 10 departures/hour -> half of 6 min


def test_transfer_option_and_mode_filter():
    index = NetworkIndex(NETWORK)
    origin, dest = {"lat": 47.2001, "lon": -1.5501}, {"lat": 47.2200, "lon": -1.5301}
    options = search(index, origin, dest, TUESDAY_8AM, {"TRAM", "BUS"}, 500)
    assert [index.patterns[leg.pattern]["line"] for leg in options[0].legs] == ["1", "X"]
    assert search(index, origin, dest, TUESDAY_8AM, {"TRAM"}, 500) == []  # bus not allowed


def test_one_ticket_covers_transfer_and_comfort():
    index = NetworkIndex(NETWORK)
    origin, dest = {"name": "o", "lat": 47.2001, "lon": -1.5501}, {"name": "d", "lat": 47.2200, "lon": -1.5301}
    option = search(index, origin, dest, TUESDAY_8AM, {"TRAM", "BUS"}, 500)[0]
    segments = legs.transit(index, option, origin, dest)
    start = metrics.schedule(segments, TUESDAY_8AM)
    metrics.apply_costs_and_co2(segments, F.DEFAULT_FARES, F.DEFAULT_CO2)
    summary = metrics.summarize(segments, start)
    assert summary["cost_eur"] == 1.8  # transfer within one hour: one ticket
    assert summary["transfers"] == 1
    assert summary["comfort"] < 100
    assert summary["modes"] == ["TRAM", "BUS"]


def test_bikeshare_price_per_started_minute():
    assert metrics.bikeshare_price(10, {"unlock_eur": 0.0, "per_min_eur": 0.21}) == 2.10  # example given by Naolib
    assert metrics.bikeshare_price(9.2, {"unlock_eur": 1.0, "per_min_eur": 0.2}) == 3.0


def test_shared_ebike_is_faster_than_own_bike():
    a, b = {"name": "a", "lat": 47.21, "lon": -1.55}, {"name": "b", "lat": 47.23, "lon": -1.55}
    assert legs.bike(a, b, "BIKESHARE")["duration_min"] < legs.bike(a, b)["duration_min"]


def _journey(duration, cost, co2, comfort, transfers=0, mode="BUS"):
    return {
        "segments": [{"mode": mode, "line": {"name": f"{duration}"}}],
        "summary": {"duration_min": duration, "cost_eur": cost, "co2_g": co2, "comfort": comfort, "transfers": transfers},
    }


def test_scoring_depends_on_priority():
    fast_dirty = _journey(20, 3.0, 2000, 90)
    slow_green = _journey(45, 0.0, 0, 80)
    scoring.score([fast_dirty, slow_green], "FASTEST")
    assert fast_dirty["score"] > slow_green["score"]
    scoring.score([fast_dirty, slow_green], "GREENEST")
    assert slow_green["score"] > fast_dirty["score"]


def test_badges_and_dedupe():
    a, b = _journey(20, 3.0, 2000, 90), _journey(45, 0.0, 0, 80, transfers=1)
    duplicate = _journey(25, 3.0, 2000, 90)
    duplicate["segments"] = a["segments"]
    result = scoring.select([a, b, duplicate], "BALANCED")
    assert len(result) == 2
    assert "FASTEST" in a["badges"] and "GREENEST" in b["badges"] and "CHEAPEST" in b["badges"]
    assert "FEWEST_TRANSFERS" in a["badges"]
