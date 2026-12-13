"""Every constant used by the journey calculation, in one place.

Real data (fares, CO2 factors) comes from the Transportation Data Service; the values
below are only fallbacks used when that data cannot be fetched.
"""

# --- Speeds (meters per minute) -------------------------------------------------
WALK_M_PER_MIN = 75  # 4.5 km/h
BIKE_M_PER_MIN = 250  # 15 km/h (IGN has no bike profile: bike time = distance / speed)
CAR_M_PER_MIN = 500  # 30 km/h, urban estimate before the IGN car route is known
DETOUR_FACTOR = 1.3  # straight-line distance x 1.3 ~ real street distance

# --- Fixed time penalties (minutes) ---------------------------------------------
TRANSFER_MIN = 2  # walking between platforms, even at the same stop
BIKE_PARK_MIN = 2  # locking your bike at a bike park
BICLOO_TAKE_MIN = 2
BICLOO_RETURN_MIN = 1
CARPOOL_PICKUP_MIN = 5
TRAIN_BUFFER_MIN = 3  # arrive at the station a few minutes before the train
MAX_WAIT_MIN = 30

# --- Which journey patterns are worth trying (straight-line meters) -------------
WALK_ONLY_MAX_M = 3000
BIKE_ONLY_MAX_M = 15000
BICLOO_MIN_M, BICLOO_MAX_M = 600, 12000
TRANSIT_MIN_M = 400
PARK_RIDE_MIN_M, PARK_RIDE_MAX_M = 800, 4000  # bike to a bike park, then transit
TRAIN_MIN_M = 8000
TRAIN_STATION_RADIUS_M = 3000
CARPOOL_MIN_M = 5000

# --- Costs that have no public data source (clearly labelled as estimates) ------
CARPOOL_EUR_PER_KM = 0.08  # typical passenger contribution per km
TRAIN_EUR_PER_KM = 0.12  # used only when the SNCF API returns no fare

DEFAULT_FARES = {
    "naolib_ticket": {"price_eur": 1.8, "validity_s": 3600},  # GTFS fare_attributes, Dec 2026
    "bicloo_pay_as_you_go": {
        "tiers": [{"up_to_min": 30, "eur": 0.75}, {"up_to_min": 60, "eur": 1.25}, {"up_to_min": 90, "eur": 2.25}],
        "extra_per_30_min_eur": 2.0,
    },
}

# g CO2e per passenger-km: ADEME Impact CO2 values (snapshot of 2026-12-13)
DEFAULT_CO2 = {
    "WALK": 0.0, "BIKE": 0.0, "BICLOO": 0.0, "BUS": 113.5, "TRAM": 3.8,
    "TRAIN": 22.9, "CARPOOL": 55.28, "CAR": 110.56,
}
# ADEME has no factor for river shuttles: we assume the bus value (conservative).
BOAT_FALLBACK_MODE = "BUS"

# --- Scoring --------------------------------------------------------------------
PRIORITY_WEIGHTS = {
    "BALANCED": {"time": 0.30, "cost": 0.25, "co2": 0.25, "comfort": 0.20},
    "FASTEST": {"time": 0.60, "cost": 0.15, "co2": 0.10, "comfort": 0.15},
    "CHEAPEST": {"time": 0.15, "cost": 0.60, "co2": 0.10, "comfort": 0.15},
    "GREENEST": {"time": 0.15, "cost": 0.10, "co2": 0.60, "comfort": 0.15},
    "COMFORTABLE": {"time": 0.20, "cost": 0.10, "co2": 0.10, "comfort": 0.60},
}

# comfort = 100 - 15 x transfers - 1 x (walk minutes over 10)
#               - 0.5 x (bike minutes over 15) - 0.5 x waiting minutes
COMFORT = {
    "per_transfer": 15,
    "walk_free_min": 10, "per_walk_min": 1.0,
    "bike_free_min": 15, "per_bike_min": 0.5,
    "per_wait_min": 0.5,
}

MAX_RESULTS = 6
TRANSIT_MODES = ("BUS", "TRAM", "BOAT")
VEHICLE_MODES = ("BIKE", "BICLOO", "BUS", "TRAM", "BOAT", "TRAIN", "CARPOOL")
