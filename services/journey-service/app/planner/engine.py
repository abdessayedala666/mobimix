"""Journey planning, step by step:

1. Collect the data we need (network, bike stations, bike parks, carpool areas).
2. Build candidate journeys from a fixed list of patterns (walk, bike, shared e-bike, transit,
   bike + transit, carpool).
3. Compute timeline, cost, CO2 and comfort with estimated street distances.
4. Keep the best candidates and ask IGN for their real walking / cycling / car routes.
5. Recompute, score, assign badges, return up to 6 journeys.
"""
import asyncio
import logging
from datetime import datetime, timedelta, timezone

from app.planner import factors as F
from app.planner import legs, metrics, scoring
from app.planner.geo import distance, street_estimate_m
from app.planner.transit_search import NetworkIndex, search
from app.transport_client import TransportClient, TransportError

log = logging.getLogger(__name__)


class Planner:
    def __init__(self, client: TransportClient):
        self.client = client

    async def plan(self, origin: dict, destination: dict, depart: datetime, prefs: dict) -> tuple[list[dict], list[str]]:
        warnings: list[str] = []
        allowed = set(prefs["allowed_modes"])
        straight = distance(origin, destination)
        if straight < 50:
            raise ValueError("Origin and destination are the same place")

        index, (fares, fares_ok), (co2, co2_ok) = await asyncio.gather(
            self.client.network_index(), self.client.fares(), self.client.co2_factors()
        )
        if index is None:
            warnings.append("Public transport data is not available yet (GTFS import running or failed).")
        if not fares_ok:
            warnings.append("Live fare data unavailable: default fares used.")
        if not co2_ok:
            warnings.append("ADEME CO2 factors unavailable: stored default factors used.")

        ctx = {"origin": origin, "destination": destination, "depart": depart, "prefs": prefs,
               "allowed": allowed, "index": index, "warnings": warnings, "straight": straight}

        groups = await asyncio.gather(
            self._simple(ctx), self._transit(ctx), self._bikeshare(ctx),
            self._park_and_ride(ctx), self._carpool(ctx),
        )
        candidates = [c for group in groups for c in group]

        # first pass with estimated street distances
        evaluated = [j for c in candidates if (j := self._evaluate(c, depart, fares, co2))]
        shortlist = scoring.select(evaluated, prefs["priority"])[: F.MAX_RESULTS + 2]

        # second pass with real IGN routes for the shortlisted journeys
        await self._refine_with_ign(shortlist, warnings)
        shortlist = [c for c in shortlist if self._walkable(c, prefs["max_walk_m"])]
        final = [j for c in shortlist if (j := self._evaluate(c, depart, fares, co2))]
        journeys = scoring.select(final, prefs["priority"])

        if not journeys:
            warnings.append("No journey found with these preferences. Try allowing more modes or a longer walk.")
        return journeys, sorted(set(warnings), key=warnings.index)

    # ------------------------------------------------------------------ evaluate
    @staticmethod
    def _evaluate(candidate: dict, depart: datetime, fares: dict, co2: dict) -> dict | None:
        segments = candidate["segments"]
        if not segments:
            return None
        start = metrics.schedule(segments, depart)
        notes = metrics.apply_costs_and_co2(segments, fares, co2)
        candidate["summary"] = metrics.summarize(segments, start)
        candidate["title"] = metrics.title(segments)
        candidate["notes"] = sorted(set(candidate.get("base_notes", []) + notes))
        return candidate

    @staticmethod
    def _walkable(candidate: dict, max_walk_m: int) -> bool:
        """After IGN refinement a short-looking walk can turn out long, typically when the
        stop is on the other bank of the Loire. Such journeys are dropped."""
        segments = candidate["segments"]
        if len(segments) == 1:  # a walk-only journey has its own distance limit
            return True
        return not any(
            s["mode"] == "WALK" and s["source"] == "ign" and s["distance_m"] > max_walk_m * 1.6 for s in segments
        )

    # ------------------------------------------------------------ candidates
    async def _simple(self, ctx) -> list[dict]:
        o, d, prefs, allowed = ctx["origin"], ctx["destination"], ctx["prefs"], ctx["allowed"]
        est = street_estimate_m(o, d)
        out = []
        if "WALK" in allowed and est <= F.WALK_ONLY_MAX_M:
            out.append({"segments": [legs.walk(o, d)]})
        if "BIKE" in allowed and prefs["has_own_bike"] and est <= F.BIKE_ONLY_MAX_M:
            out.append({"segments": [legs.bike(o, d)]})
        return out

    async def _transit(self, ctx) -> list[dict]:
        index: NetworkIndex | None = ctx["index"]
        modes = ctx["allowed"] & set(F.TRANSIT_MODES)
        if index is None or not modes or ctx["straight"] < F.TRANSIT_MIN_M:
            return []
        options = await asyncio.to_thread(
            search, index, ctx["origin"], ctx["destination"], ctx["depart"], modes, ctx["prefs"]["max_walk_m"]
        )
        if not options:
            ctx["warnings"].append("No bus/tram/boat stop within walking distance at this time.")
        return [{"segments": legs.transit(index, o, ctx["origin"], ctx["destination"])} for o in options]

    async def _bikeshare(self, ctx) -> list[dict]:
        o, d, prefs = ctx["origin"], ctx["destination"], ctx["prefs"]
        if "BIKESHARE" not in ctx["allowed"] or not (F.BIKESHARE_MIN_M <= ctx["straight"] <= F.BIKESHARE_MAX_M):
            return []
        try:
            near_o, near_d = await asyncio.gather(
                self.client.bike_stations(o, prefs["max_walk_m"]), self.client.bike_stations(d, prefs["max_walk_m"])
            )
        except TransportError as exc:
            ctx["warnings"].append(f"Voi data unavailable ({exc.code}).")
            return []

        if near_o.get("renting_stations_total", 1) == 0:
            ctx["warnings"].append("Voi: no station is renting bikes right now.")
            return []

        soon = ctx["depart"] - datetime.now(timezone.utc) < timedelta(hours=1)
        if soon:  # live availability only matters for a departure within the next hour
            starts = [s for s in near_o["results"] if s.get("is_renting") and s.get("bikes_available", 0) > 0]
            ends = [s for s in near_d["results"] if s.get("is_returning")]
        else:
            starts, ends = near_o["results"], near_d["results"]
        if not starts or not ends:
            ctx["warnings"].append("Voi: no bike or parking spot available near your start or destination.")
            return []

        a, b = starts[0], ends[0]
        st_a = legs.place(f"Station {a['name']}", a["lat"], a["lon"])
        st_b = legs.place(f"Station {b['name']}", b["lat"], b["lon"])
        n = a.get("bikes_available", 0)
        note = f"{n} bike{'s' if n != 1 else ''} at this station right now" if soon else "Availability not guaranteed for a later departure"
        segments = [legs.walk(o, st_a),
                    legs.bike(st_a, st_b, "BIKESHARE", F.BIKESHARE_TAKE_MIN + F.BIKESHARE_RETURN_MIN, note),
                    legs.walk(st_b, d)]
        return [{"segments": [s for s in segments if s["distance_m"] >= 30 or s["mode"] != "WALK"]}]

    async def _park_and_ride(self, ctx) -> list[dict]:
        """Ride your own bike to a secure bike park, then take a direct bus/tram/boat."""
        index, prefs, o, d = ctx["index"], ctx["prefs"], ctx["origin"], ctx["destination"]
        modes = ctx["allowed"] & set(F.TRANSIT_MODES)
        if index is None or not modes or "BIKE" not in ctx["allowed"] or not prefs["has_own_bike"]:
            return []
        if ctx["straight"] < 2 * F.PARK_RIDE_MIN_M:
            return []
        try:
            parks = await self.client.bike_parks(o, F.PARK_RIDE_MAX_M)
        except TransportError:
            return []
        parks = [p for p in parks if p["distance_m"] >= F.PARK_RIDE_MIN_M and distance(p, d) < ctx["straight"]]
        parks.sort(key=lambda p: distance(p, d))  # bike parks in the direction of the destination first

        found = []
        for park in parks[:6]:
            park_place = legs.place(f"Bike park · {park['name']}", park["lat"], park["lon"])
            ride = legs.bike(o, park_place, extra_min=F.BIKE_PARK_MIN)
            after = ctx["depart"] + timedelta(minutes=ride["duration_min"])
            options = search(index, park_place, d, after, modes, 300, allow_transfer=False, max_results=1)
            if options:
                total = ride["duration_min"] + options[0].total_min
                found.append((total, [ride] + legs.transit(index, options[0], park_place, d)))
        found.sort(key=lambda x: x[0])
        return [{"segments": segs} for _, segs in found[:2]]

    async def _carpool(self, ctx) -> list[dict]:
        o, d = ctx["origin"], ctx["destination"]
        if "CARPOOL" not in ctx["allowed"] or ctx["straight"] < F.CARPOOL_MIN_M:
            return []
        try:
            areas = await self.client.carpool_areas(o, ctx["prefs"]["max_walk_m"])
        except TransportError:
            areas = []
        if areas:
            meet = legs.place(f"Carpool area · {areas[0]['name']}", areas[0]["lat"], areas[0]["lon"])
            segments = [legs.walk(o, meet), legs.carpool(meet, d)]
            return [{"segments": [s for s in segments if s["distance_m"] >= 30]}]
        return [{"segments": [legs.carpool(o, d)], "base_notes": ["Pickup at your start point (no carpool area nearby)"]}]

    # ------------------------------------------------------------ IGN refinement
    async def _refine_with_ign(self, journeys: list[dict], warnings: list[str]) -> None:
        jobs: dict[tuple, list[dict]] = {}
        for j in journeys:
            for s in j["segments"]:
                if s.get("_ign"):
                    key = (s["_ign"], round(s["start"]["lat"], 4), round(s["start"]["lon"], 4),
                           round(s["end"]["lat"], 4), round(s["end"]["lon"], 4))
                    jobs.setdefault(key, []).append(s)
        if not jobs:
            return

        limit = asyncio.Semaphore(4)

        async def fetch(key, segs):
            async with limit:
                return key, await self.client.route(segs[0]["start"], segs[0]["end"], key[0])

        results = await asyncio.gather(*(fetch(k, v) for k, v in jobs.items()), return_exceptions=True)
        failed = False
        for result in results:
            if isinstance(result, Exception):
                failed = True
                continue
            key, route = result
            for s in jobs[key]:
                s["distance_m"] = route["distance_m"]
                extra = s.get("_extra_min", 0)
                if s["mode"] == "WALK":
                    s["duration_min"] = route["duration_s"] / 60
                elif s["mode"] in ("BIKE", "BIKESHARE"):
                    speed = F.EBIKE_M_PER_MIN if s["mode"] == "BIKESHARE" else F.BIKE_M_PER_MIN
                    s["duration_min"] = route["distance_m"] / speed + extra
                else:  # CARPOOL: IGN car route
                    s["duration_min"] = route["duration_s"] / 60 + extra
                s["source"] = "ign"
        if failed:
            warnings.append("Street routing (IGN) partly unavailable: some walking/cycling times are estimates.")
