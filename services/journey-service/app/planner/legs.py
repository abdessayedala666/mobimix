"""Build journey segments.

A segment is a plain dict. Keys starting with "_" are internal and removed from the API output:
  _ign        profile to ask IGN for the real street route ("pedestrian" / "car")
  _extra_min  fixed minutes added to the moving time (locking a bike, pickup...)
  _fare_eur / _fare_validity_s   ticket information for public transport
  _fixed_departure / _fixed_arrival   real train times from the SNCF API
"""
from datetime import datetime

from app.planner import factors as F
from app.planner.geo import distance, street_estimate_m
from app.planner.transit_search import NetworkIndex, TransitOption


def place(name: str, lat: float, lon: float) -> dict:
    return {"name": name, "lat": lat, "lon": lon}


def _segment(mode: str, a: dict, b: dict, distance_m: float, duration_min: float, **extra) -> dict:
    seg = {
        "mode": mode, "start": a, "end": b, "distance_m": round(distance_m),
        "duration_min": duration_min, "wait_min": 0.0, "line": None,
        "source": "estimate", "note": None,
    }
    seg.update(extra)
    return seg


def walk(a: dict, b: dict, distance_m: float | None = None) -> dict:
    d = street_estimate_m(a, b) if distance_m is None else distance_m
    return _segment("WALK", a, b, d, d / F.WALK_M_PER_MIN, _ign="pedestrian")


def bike(a: dict, b: dict, mode: str = "BIKE", extra_min: float = 0, note: str | None = None) -> dict:
    d = street_estimate_m(a, b)
    return _segment(mode, a, b, d, d / F.BIKE_M_PER_MIN + extra_min, _ign="pedestrian", _extra_min=extra_min, note=note)


def carpool(a: dict, b: dict) -> dict:
    d = street_estimate_m(a, b)
    return _segment(
        "CARPOOL", a, b, d, d / F.CAR_M_PER_MIN + F.CARPOOL_PICKUP_MIN,
        _ign="car", _extra_min=F.CARPOOL_PICKUP_MIN,
        note="Estimate: no public real-time carpool offers exist in France. "
        f"Cost = {F.CARPOOL_EUR_PER_KM} €/km (typical passenger share).",
    )


def _stop_place(index: NetworkIndex, stop_id: str) -> dict:
    s = index.stops[stop_id]
    return place(s["name"], s["lat"], s["lon"])


def _pier_walk(segment: dict) -> dict:
    """Ferry piers are not connected in IGN's pedestrian graph (routes snap to the wrong
    side of the pier), so walks to/from a Navibus pier keep the straight-line estimate."""
    segment["_ign"] = None
    segment["note"] = "Estimated walk (ferry piers are not mapped for pedestrians in IGN data)"
    return segment


def transit(index: NetworkIndex, option: TransitOption, origin: dict, destination: dict) -> list[dict]:
    """Turn a TransitOption into walk / ride / walk segments."""
    segments = []
    modes = [index.patterns[leg.pattern]["mode"] for leg in option.legs]
    first_stop, walk_in = option.walk_in
    if walk_in >= 30:
        w = walk(origin, _stop_place(index, first_stop), walk_in)
        segments.append(_pier_walk(w) if modes[0] == "BOAT" else w)

    for n, leg in enumerate(option.legs):
        p = index.patterns[leg.pattern]
        a = _stop_place(index, p["stops"][leg.board])
        b = _stop_place(index, p["stops"][leg.alight])
        if n > 0 and option.transfer_walk_m >= 30:
            w = walk(segments[-1]["end"], a, option.transfer_walk_m)
            segments.append(_pier_walk(w) if "BOAT" in (modes[n - 1], modes[n]) else w)
        cum = index.cum_dist[leg.pattern]
        segments.append(
            _segment(
                p["mode"], a, b, cum[leg.alight] - cum[leg.board], index.ride_min(leg.pattern, leg.board, leg.alight),
                wait_min=leg.wait_min + (F.TRANSFER_MIN if n > 0 else 0),
                line={"name": p["line"], "color": p["color"], "text_color": p["text_color"],
                      "headsign": p["headsign"], "stops": leg.alight - leg.board},
                source="gtfs",
                note="Waiting time estimated from the timetable frequency",
                _fare_eur=p.get("fare_eur"),
                _fare_validity_s=p.get("fare_validity_s"),
            )
        )

    last_stop, walk_out = option.walk_out
    if walk_out >= 30:
        w = walk(_stop_place(index, last_stop), destination, walk_out)
        segments.append(_pier_walk(w) if modes[-1] == "BOAT" else w)
    return segments


def train(sncf_journey: dict) -> list[dict]:
    """Segments for one SNCF journey (one or more train legs)."""
    segments = []
    for n, leg in enumerate(sncf_journey["legs"]):
        commercial = leg["commercial_mode"] or "Train"
        is_coach = commercial.lower().startswith("car") or "bus" in commercial.lower()
        a = place(leg["from"]["name"], leg["from"]["lat"], leg["from"]["lon"])
        b = place(leg["to"]["name"], leg["to"]["lat"], leg["to"]["lon"])
        dep, arr = datetime.fromisoformat(leg["departure"]), datetime.fromisoformat(leg["arrival"])
        segments.append(
            _segment(
                "BUS" if is_coach else "TRAIN", a, b, distance(a, b) * 1.15, (arr - dep).total_seconds() / 60,
                line={"name": f"{commercial} {leg['line']}".strip(),
                      "color": f"#{leg['color']}" if leg.get("color") else "#6b4c7a",
                      "text_color": "#ffffff", "headsign": leg.get("headsign", "")},
                source="sncf",
                note="Real SNCF timetable",
                co2_g=leg.get("co2_g"),
                _fixed_departure=dep,
                _fixed_arrival=arr,
                _fare_eur=sncf_journey.get("fare_eur") if n == 0 else 0.0,
            )
        )
    return segments


def public(segment: dict) -> dict:
    """Segment as returned by the API (internal keys removed, values rounded)."""
    out = {k: v for k, v in segment.items() if not k.startswith("_")}
    out["duration_min"] = round(segment["duration_min"])
    out["wait_min"] = round(segment["wait_min"])
    out["cost_eur"] = round(segment.get("cost_eur", 0.0), 2)
    out["co2_g"] = round(segment.get("co2_g") or 0)
    for key in ("departure", "arrival"):
        if isinstance(out.get(key), datetime):
            out[key] = out[key].isoformat()
    return out
