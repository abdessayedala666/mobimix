"""Journey planning, step by step:

1. Collect the data we need (network, bike stations, bike parks, carpool areas, stations).
2. Build candidate journeys from a fixed list of patterns (walk, bike, Bicloo, transit,
   bike + transit, train, carpool).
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
            self._simple(ctx), self._transit(ctx), self._bicloo(ctx),
            self._park_and_ride(ctx), self._carpool(ctx), self._train(ctx),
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
        if start is None:
            return None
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

    async def _bicloo(self, ctx) -> list[dict]:
        o, d, prefs = ctx["origin"], ctx["destination"], ctx["prefs"]
        if "BICLOO" not in ctx["allowed"] or not (F.BICLOO_MIN_M <= ctx["straight"] <= F.BICLOO_MAX_M):
            return []
        try:
            near_o, near_d = await asyncio.gather(
                self.client.bike_stations(o, prefs["max_walk_m"]), self.client.bike_stations(d, prefs["max_walk_m"])
            )
        except TransportError as exc:
            ctx["warnings"].append(f"Bicloo data unavailable ({exc.code}).")
            return []

        if near_o.get("renting_stations_total", 1) == 0:
            age = near_o.get("newest_report_age_min")
            since = f" (last station update {age // 1440} days ago)" if age and age > 1440 else ""
            ctx["warnings"].append(f"Bicloo: the live feed reports that no station is renting bikes right now{since}.")
            return []

        soon = ctx["depart"] - datetime.now(timezone.utc) < timedelta(hours=1)
        if soon:  # live availability only matters for a departure within the next hour
            starts = [s for s in near_o["results"] if s.get("is_renting") and s.get("bikes_available", 0) > 0]
            ends = [s for s in near_d["results"] if s.get("is_returning") and s.get("docks_available", 0) > 0]
        else:
            starts, ends = near_o["results"], near_d["results"]
        if not starts or not ends:
            ctx["warnings"].append("Bicloo: no bike or free dock available near your start or destination.")
            return []

        a, b = starts[0], ends[0]
        st_a = legs.place(f"Bicloo · {a['name']}", a["lat"], a["lon"])
        st_b = legs.place(f"Bicloo · {b['name']}", b["lat"], b["lon"])
        note = "Live availability: {} bikes at start, {} free docks at arrival".format(
            a.get("bikes_available", "?"), b.get("docks_available", "?")
        ) if soon else "Availability not guaranteed for a later departure"
        segments = [legs.walk(o, st_a),
                    legs.bike(st_a, st_b, "BICLOO", F.BICLOO_TAKE_MIN + F.BICLOO_RETURN_MIN, note),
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

    async def _train(self, ctx) -> list[dict]:
        o, d, prefs = ctx["origin"], ctx["destination"], ctx["prefs"]
        if "TRAIN" not in ctx["allowed"] or ctx["straight"] < F.TRAIN_MIN_M:
            return []
        try:
            near_o, near_d = await asyncio.gather(
                self.client.train_stations(o, F.TRAIN_STATION_RADIUS_M),
                self.client.train_stations(d, F.TRAIN_STATION_RADIUS_M),
            )
        except TransportError as exc:
            if exc.code == "SNCF_NOT_CONFIGURED":
                ctx["warnings"].append("Train journeys disabled: no SNCF API token configured (see README).")
            else:
                ctx["warnings"].append(f"SNCF data unavailable ({exc.code}).")
            return []
        if not near_o or not near_d or near_o[0]["id"] == near_d[0]["id"]:
            return []

        st_o, st_d = near_o[0], near_d[0]
        place_o = legs.place(st_o["name"], st_o["lat"], st_o["lon"])
        place_d = legs.place(st_d["name"], st_d["lat"], st_d["lon"])
        bike_ok = "BIKE" in ctx["allowed"] and prefs["has_own_bike"]

        access = self._local_legs(ctx, o, place_o, ctx["depart"], bike_ok)
        access_min = sum(s["duration_min"] + s["wait_min"] for s in access)
        try:
            trains = await self.client.train_journeys(
                st_o["id"], st_d["id"], ctx["depart"] + timedelta(minutes=access_min + F.TRAIN_BUFFER_MIN)
            )
        except TransportError as exc:
            ctx["warnings"].append(f"SNCF journeys unavailable ({exc.code}).")
            return []

        took_bike = any(s["mode"] == "BIKE" for s in access)  # your bike travels with you on the train
        out = []
        for sncf_journey in trains[:2]:
            train_segments = legs.train(sncf_journey)
            arrival = train_segments[-1]["_fixed_arrival"]
            egress = self._local_legs(ctx, place_d, d, arrival, took_bike)
            out.append({"segments": [dict(s) for s in access] + train_segments + egress})
        return out

    def _local_legs(self, ctx, a: dict, b: dict, when: datetime, bike_ok: bool) -> list[dict]:
        """Best way to cover a short distance (to or from a station): walk, own bike or transit."""
        est = street_estimate_m(a, b)
        if est < 30:
            return []
        options = []
        if est <= ctx["prefs"]["max_walk_m"] * 1.5:
            options.append([legs.walk(a, b)])
        if bike_ok and est <= F.BIKE_ONLY_MAX_M:
            options.append([legs.bike(a, b, extra_min=F.BIKE_PARK_MIN)])
        index, modes = ctx["index"], ctx["allowed"] & set(F.TRANSIT_MODES)
        if index is not None and modes:
            found = search(index, a, b, when, modes, ctx["prefs"]["max_walk_m"], max_results=1)
            if found:
                options.append(legs.transit(index, found[0], a, b))
        if not options:
            return [legs.walk(a, b)]
        return min(options, key=lambda segs: sum(s["duration_min"] + s["wait_min"] for s in segs))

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
                elif s["mode"] in ("BIKE", "BICLOO"):
                    s["duration_min"] = route["distance_m"] / F.BIKE_M_PER_MIN + extra
                else:  # CARPOOL: IGN car route
                    s["duration_min"] = route["duration_s"] / 60 + extra
                s["source"] = "ign"
        if failed:
            warnings.append("Street routing (IGN) partly unavailable: some walking/cycling times are estimates.")
