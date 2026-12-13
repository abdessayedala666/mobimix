"""Scores and badges.

score = 100 x (1 - sum(weight_k x normalized_k))
where normalized_k is 0 for the best journey and 1 for the worst one on criterion k
(time, cost, CO2, comfort), and the weights depend on the user's priority.
"""
from app.planner.factors import MAX_RESULTS, PRIORITY_WEIGHTS

# lower is better for every criterion (comfort is negated)
CRITERIA = {
    "time": lambda j: j["summary"]["duration_min"],
    "cost": lambda j: j["summary"]["cost_eur"],
    "co2": lambda j: j["summary"]["co2_g"],
    "comfort": lambda j: -j["summary"]["comfort"],
}


def signature(journey: dict) -> tuple:
    """Two journeys with the same sequence of vehicles/lines are considered duplicates."""
    key = tuple((s["mode"], (s.get("line") or {}).get("name")) for s in journey["segments"] if s["mode"] != "WALK")
    return key or (("WALK", None),)


def dedupe(journeys: list[dict]) -> list[dict]:
    best: dict[tuple, dict] = {}
    for j in journeys:
        key = signature(j)
        if key not in best or j["summary"]["duration_min"] < best[key]["summary"]["duration_min"]:
            best[key] = j
    return list(best.values())


def score(journeys: list[dict], priority: str) -> None:
    weights = PRIORITY_WEIGHTS[priority]
    ranges = {}
    for name, value in CRITERIA.items():
        values = [value(j) for j in journeys]
        ranges[name] = (min(values), max(values))
    for j in journeys:
        penalty = 0.0
        for name, value in CRITERIA.items():
            lo, hi = ranges[name]
            normalized = (value(j) - lo) / (hi - lo) if hi > lo else 0.0
            penalty += weights[name] * normalized
        j["score"] = round(100 * (1 - penalty))


def assign_badges(journeys: list[dict]) -> None:
    for j in journeys:
        j["badges"] = []
    if not journeys:
        return
    s = lambda j: j["summary"]  # noqa: E731
    picks = {
        "FASTEST": min(journeys, key=lambda j: s(j)["duration_min"]),
        "CHEAPEST": min(journeys, key=lambda j: (s(j)["cost_eur"], s(j)["duration_min"])),
        "GREENEST": min(journeys, key=lambda j: (s(j)["co2_g"], s(j)["duration_min"])),
        "MOST_COMFORTABLE": max(journeys, key=lambda j: (s(j)["comfort"], -s(j)["duration_min"])),
        "BEST_BALANCE": max(journeys, key=lambda j: j["score"]),
    }
    transfers = [s(j)["transfers"] for j in journeys]
    if min(transfers) < max(transfers):  # only meaningful when journeys differ
        picks["FEWEST_TRANSFERS"] = min(journeys, key=lambda j: (s(j)["transfers"], s(j)["duration_min"]))
    for badge, journey in picks.items():
        journey["badges"].append(badge)


def select(journeys: list[dict], priority: str) -> list[dict]:
    """Deduplicate, score, badge, and keep the most interesting journeys."""
    journeys = dedupe(journeys)
    if not journeys:
        return []
    score(journeys, priority)
    assign_badges(journeys)
    with_badge = [j for j in journeys if j["badges"]]
    others = sorted((j for j in journeys if not j["badges"]), key=lambda j: -j["score"])
    chosen = (with_badge + others)[: max(MAX_RESULTS, len(with_badge))]
    return sorted(chosen, key=lambda j: -j["score"])
