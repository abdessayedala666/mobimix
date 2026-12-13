"""Timeline, cost, CO2 and comfort of a journey. Straightforward formulas only."""
import math
from datetime import datetime, timedelta

from app.planner import factors as F


def schedule(segments: list[dict], depart: datetime) -> datetime | None:
    """Give every segment a departure / arrival time. Returns the journey start time,
    or None when a fixed train departure cannot be reached."""
    start = depart
    fixed = next((i for i, s in enumerate(segments) if s.get("_fixed_departure")), None)
    if fixed is not None:
        # leave home later rather than wait at the station
        before = sum(s["duration_min"] + s["wait_min"] for s in segments[:fixed])
        latest = segments[fixed]["_fixed_departure"] - timedelta(minutes=before + F.TRAIN_BUFFER_MIN)
        start = max(depart, latest)

    t = start
    for s in segments:
        if s.get("_fixed_departure"):
            if s["_fixed_departure"] < t:
                return None
            s["wait_min"] = (s["_fixed_departure"] - t).total_seconds() / 60
            s["departure"], s["arrival"] = s["_fixed_departure"], s["_fixed_arrival"]
        else:
            s["departure"] = t + timedelta(minutes=s["wait_min"])
            s["arrival"] = s["departure"] + timedelta(minutes=s["duration_min"])
        t = s["arrival"]
    return start


def bicloo_price(minutes: float, fares: dict) -> float:
    tiers = fares["tiers"]
    for tier in tiers:
        if minutes <= tier["up_to_min"]:
            return tier["eur"]
    extra = fares.get("extra_per_30_min_eur") or 0
    return tiers[-1]["eur"] + math.ceil((minutes - tiers[-1]["up_to_min"]) / 30) * extra


def apply_costs_and_co2(segments: list[dict], fares: dict, co2: dict) -> list[str]:
    """Fill cost_eur and co2_g on each segment. Returns notes about estimates."""
    notes = []
    ticket = fares["naolib_ticket"]

    # Naolib: one ticket covers every bus/tram/boat leg started within its validity (1 h)
    window_start, paid = None, 0.0
    for s in segments:
        s["cost_eur"] = 0.0
        if s["mode"] in F.TRANSIT_MODES and s["source"] == "gtfs":
            fare = s.get("_fare_eur") or ticket["price_eur"]
            validity = s.get("_fare_validity_s") or ticket["validity_s"]
            if window_start is None or s["departure"] > window_start + timedelta(seconds=validity):
                window_start, paid = s["departure"], fare
                s["cost_eur"] = fare
            elif fare > paid:  # e.g. airport shuttle: pay the difference
                s["cost_eur"], paid = fare - paid, fare

    for s in segments:
        km = s["distance_m"] / 1000
        mode = s["mode"]
        if mode == "BICLOO":
            s["cost_eur"] = bicloo_price(s["duration_min"], fares["bicloo_pay_as_you_go"])
        elif mode == "CARPOOL":
            s["cost_eur"] = km * F.CARPOOL_EUR_PER_KM
        elif s["source"] == "sncf":
            if s.get("_fare_eur") is None:
                s["cost_eur"] = km * F.TRAIN_EUR_PER_KM
                notes.append(f"Train fare estimated at {F.TRAIN_EUR_PER_KM} €/km (no fare in the SNCF answer)")
            else:
                s["cost_eur"] = s["_fare_eur"]

        if s["source"] == "sncf" and s.get("co2_g") is not None:
            continue  # real value from SNCF
        factor_mode = F.BOAT_FALLBACK_MODE if mode == "BOAT" else mode
        s["co2_g"] = km * co2.get(factor_mode, F.DEFAULT_CO2.get(factor_mode, 0))
    return sorted(set(notes))


def summarize(segments: list[dict], start: datetime) -> dict:
    arrival = segments[-1]["arrival"]
    duration = (arrival - start).total_seconds() / 60
    walk_m = sum(s["distance_m"] for s in segments if s["mode"] == "WALK")
    bike_m = sum(s["distance_m"] for s in segments if s["mode"] in ("BIKE", "BICLOO"))
    walk_min = sum(s["duration_min"] for s in segments if s["mode"] == "WALK")
    bike_min = sum(s["duration_min"] for s in segments if s["mode"] in ("BIKE", "BICLOO"))
    wait_min = sum(s["wait_min"] for s in segments)
    vehicles = [s for s in segments if s["mode"] in F.VEHICLE_MODES]
    transfers = max(0, len(vehicles) - 1)

    c = F.COMFORT
    comfort = (
        100
        - c["per_transfer"] * transfers
        - c["per_walk_min"] * max(0.0, walk_min - c["walk_free_min"])
        - c["per_bike_min"] * max(0.0, bike_min - c["bike_free_min"])
        - c["per_wait_min"] * wait_min
    )
    modes = []
    for s in vehicles:
        if not modes or modes[-1] != s["mode"]:
            modes.append(s["mode"])
    return {
        "duration_min": round(duration),
        "cost_eur": round(sum(s["cost_eur"] for s in segments), 2),
        "co2_g": round(sum(s["co2_g"] for s in segments)),
        "transfers": transfers,
        "walk_m": round(walk_m),
        "bike_m": round(bike_m),
        "wait_min": round(wait_min),
        "comfort": round(max(0.0, min(100.0, comfort))),
        "departure": start.isoformat(),
        "arrival": arrival.isoformat(),
        "modes": modes or ["WALK"],
    }


def title(segments: list[dict]) -> str:
    names = {"WALK": "Walk", "BIKE": "Bike", "BICLOO": "Bicloo", "BUS": "Bus", "TRAM": "Tram",
             "BOAT": "Navibus", "TRAIN": "Train", "CARPOOL": "Carpool"}
    parts = []
    for s in segments:
        if s["mode"] == "WALK":
            continue
        label = names[s["mode"]]
        if s.get("line") and s["source"] == "gtfs":
            label = f"{label} {s['line']['name']}"
        if not parts or parts[-1] != label:
            parts.append(label)
    return " + ".join(parts) or "Walk"
