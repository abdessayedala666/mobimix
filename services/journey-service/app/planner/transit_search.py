"""Public transport search over the Naolib network (tram, bus, Navibus).

Deliberately simple: we look for
  - DIRECT options:   walk -> line A -> walk
  - 1-TRANSFER options: walk -> line A -> (short walk) -> line B -> walk
Waiting time = half the interval between vehicles at that hour (from GTFS),
ride time = scheduled time between the two stops on the representative trip.
"""
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime

from app.planner.factors import DETOUR_FACTOR, MAX_WAIT_MIN, TRANSFER_MIN, WALK_M_PER_MIN
from app.planner.geo import haversine_m

TRANSFER_RADIUS_M = 250  # stops this close can be used for a transfer on foot


def day_type(dt: datetime) -> str:
    return {5: "saturday", 6: "sunday"}.get(dt.weekday(), "weekday")


class NetworkIndex:
    """Lookup tables built once from the /network data and kept in memory."""

    def __init__(self, network: dict):
        self.stops: dict[str, dict] = network["stops"]
        self.patterns: list[dict] = network["patterns"]
        self.default_fare = network.get("default_fare")
        self.stop_patterns: dict[str, list[tuple[int, int]]] = defaultdict(list)
        self.cum_dist: list[list[float]] = []

        for pi, p in enumerate(self.patterns):
            seen = set()
            cum = [0.0]
            for idx, sid in enumerate(p["stops"]):
                if idx > 0:
                    a, b = self.stops.get(p["stops"][idx - 1]), self.stops.get(sid)
                    step = haversine_m(a["lat"], a["lon"], b["lat"], b["lon"]) if a and b else 0
                    cum.append(cum[-1] + step)
                if sid not in seen:  # loop lines can visit a stop twice: keep the first visit
                    seen.add(sid)
                    self.stop_patterns[sid].append((pi, idx))
            self.cum_dist.append(cum)

        self.neighbors = self._build_neighbors()

    def _build_neighbors(self) -> dict[str, list[tuple[str, float]]]:
        """Stops within TRANSFER_RADIUS_M of each other, using a coarse grid to stay fast."""
        cell = 0.004  # ~400 m
        grid = defaultdict(list)
        for sid, s in self.stops.items():
            grid[(int(s["lat"] / cell), int(s["lon"] / cell))].append(sid)
        neighbors = defaultdict(list)
        for sid, s in self.stops.items():
            gx, gy = int(s["lat"] / cell), int(s["lon"] / cell)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for other in grid.get((gx + dx, gy + dy), []):
                        if other == sid:
                            continue
                        o = self.stops[other]
                        d = haversine_m(s["lat"], s["lon"], o["lat"], o["lon"])
                        if d <= TRANSFER_RADIUS_M:
                            neighbors[sid].append((other, d))
        return neighbors

    def nearby_stops(self, lat: float, lon: float, max_walk_m: float, limit: int = 10) -> list[tuple[str, float]]:
        """Stops reachable on foot: (stop_id, estimated walking meters)."""
        found = []
        for sid, s in self.stops.items():
            walk = haversine_m(lat, lon, s["lat"], s["lon"]) * DETOUR_FACTOR
            if walk <= max_walk_m:
                found.append((sid, walk))
        found.sort(key=lambda x: x[1])
        return found[:limit]

    def wait_min(self, pi: int, day: str, hour: int) -> float | None:
        """Half the headway at that hour, or None when the line does not run."""
        n = self.patterns[pi]["departures_per_hour"][day][hour % 24]
        if n == 0:
            return None
        return min(MAX_WAIT_MIN, 60 / n / 2)

    def ride_min(self, pi: int, i: int, j: int) -> float:
        offsets = self.patterns[pi]["offsets_s"]
        return max(1.0, (offsets[j] - offsets[i]) / 60)


@dataclass
class TransitLeg:
    pattern: int
    board: int  # index in the pattern's stop list
    alight: int
    wait_min: float


@dataclass
class TransitOption:
    total_min: float
    walk_in: tuple[str, float]  # (first stop, walking meters from origin)
    walk_out: tuple[str, float]  # (last stop, walking meters to destination)
    legs: list[TransitLeg]
    transfer_walk_m: float = 0.0
    key: tuple = field(default_factory=tuple)


def search(
    index: NetworkIndex,
    origin: dict,
    destination: dict,
    depart: datetime,
    allowed_modes: set[str],
    max_walk_m: float,
    allow_transfer: bool = True,
    max_results: int = 5,
) -> list[TransitOption]:
    day = day_type(depart)
    hour = depart.hour
    o_stops = index.nearby_stops(origin["lat"], origin["lon"], max_walk_m)
    d_stops = index.nearby_stops(destination["lat"], destination["lon"], max_walk_m)
    if not o_stops or not d_stops:
        return []

    def allowed(pi: int) -> bool:
        return index.patterns[pi]["mode"] in allowed_modes

    # pattern -> stops near the destination on that pattern
    dest_by_pattern: dict[int, list[tuple[int, str, float]]] = defaultdict(list)
    for sid, walk in d_stops:
        for pi, idx in index.stop_patterns.get(sid, []):
            if allowed(pi):
                dest_by_pattern[pi].append((idx, sid, walk))

    best: dict[tuple, TransitOption] = {}

    def keep(option: TransitOption):
        if option.key not in best or option.total_min < best[option.key].total_min:
            best[option.key] = option

    # ---- direct options
    for sid, walk_in in o_stops:
        for pi, i in index.stop_patterns.get(sid, []):
            if not allowed(pi) or pi not in dest_by_pattern:
                continue
            wait = index.wait_min(pi, day, hour)
            if wait is None:
                continue
            for j, dsid, walk_out in dest_by_pattern[pi]:
                if j <= i:
                    continue
                total = walk_in / WALK_M_PER_MIN + wait + index.ride_min(pi, i, j) + walk_out / WALK_M_PER_MIN
                route = index.patterns[pi]["route_id"]
                keep(TransitOption(total, (sid, walk_in), (dsid, walk_out), [TransitLeg(pi, i, j, wait)], key=(route,)))

    best_direct = min((o.total_min for o in best.values()), default=float("inf"))

    # ---- options with one transfer
    if allow_transfer:
        for sid, walk_in in o_stops:
            for p1, i in index.stop_patterns.get(sid, []):
                if not allowed(p1):
                    continue
                wait1 = index.wait_min(p1, day, hour)
                if wait1 is None:
                    continue
                pat1 = index.patterns[p1]
                start = walk_in / WALK_M_PER_MIN + wait1
                for j in range(i + 1, len(pat1["stops"])):
                    arrive = start + index.ride_min(p1, i, j)
                    if arrive >= best_direct:  # already slower than going direct
                        break
                    t_stop = pat1["stops"][j]
                    for t2, t_walk in [(t_stop, 0.0)] + index.neighbors.get(t_stop, []):
                        for p2, k in index.stop_patterns.get(t2, []):
                            pat2 = index.patterns[p2]
                            if pat2["route_id"] == pat1["route_id"] or p2 not in dest_by_pattern:
                                continue
                            wait2 = index.wait_min(p2, day, hour + int((arrive) // 60))
                            if wait2 is None:
                                continue
                            for m, dsid, walk_out in dest_by_pattern[p2]:
                                if m <= k:
                                    continue
                                total = (arrive + TRANSFER_MIN + t_walk * DETOUR_FACTOR / WALK_M_PER_MIN + wait2
                                         + index.ride_min(p2, k, m) + walk_out / WALK_M_PER_MIN)
                                keep(TransitOption(
                                    total, (sid, walk_in), (dsid, walk_out),
                                    [TransitLeg(p1, i, j, wait1), TransitLeg(p2, k, m, wait2)],
                                    transfer_walk_m=t_walk * DETOUR_FACTOR,
                                    key=(pat1["route_id"], pat2["route_id"]),
                                ))

    options = sorted(best.values(), key=lambda o: o.total_min)
    return options[:max_results]
