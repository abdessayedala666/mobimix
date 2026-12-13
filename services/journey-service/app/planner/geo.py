import math

from app.planner.factors import DETOUR_FACTOR


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def distance(a: dict, b: dict) -> float:
    """Straight-line distance between two places {lat, lon}."""
    return haversine_m(a["lat"], a["lon"], b["lat"], b["lon"])


def street_estimate_m(a: dict, b: dict) -> float:
    """Estimated street distance before asking IGN for the real route."""
    return distance(a, b) * DETOUR_FACTOR
