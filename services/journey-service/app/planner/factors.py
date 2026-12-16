WALK_M_PER_MIN = 75
BIKE_M_PER_MIN = 250
EBIKE_M_PER_MIN = 300
CAR_M_PER_MIN = 500
DETOUR_FACTOR = 1.3

TRANSFER_MIN = 2
BIKE_PARK_MIN = 2
BIKESHARE_TAKE_MIN = 2
BIKESHARE_RETURN_MIN = 1
CARPOOL_PICKUP_MIN = 5
MAX_WAIT_MIN = 30

WALK_ONLY_MAX_M = 3000
BIKE_ONLY_MAX_M = 15000
BIKESHARE_MIN_M, BIKESHARE_MAX_M = 600, 12000
TRANSIT_MIN_M = 400
PARK_RIDE_MIN_M, PARK_RIDE_MAX_M = 800, 4000
CARPOOL_MIN_M = 5000

CARPOOL_EUR_PER_KM = 0.08

DEFAULT_FARES = {
    "naolib_ticket": {"price_eur": 1.8, "validity_s": 3600},
    "bikeshare": {"unlock_eur": 0.0, "per_min_eur": 0.21},
}

DEFAULT_CO2 = {
    "WALK": 0.0, "BIKE": 0.0, "BIKESHARE": 2.23, "BUS": 113.5, "TRAM": 3.8,
    "CARPOOL": 88.45, "CAR": 176.89,
}
BOAT_FALLBACK_MODE = "BUS"

PRIORITY_WEIGHTS = {
    "BALANCED": {"time": 0.30, "cost": 0.25, "co2": 0.25, "comfort": 0.20},
    "FASTEST": {"time": 0.60, "cost": 0.15, "co2": 0.10, "comfort": 0.15},
    "CHEAPEST": {"time": 0.15, "cost": 0.60, "co2": 0.10, "comfort": 0.15},
    "GREENEST": {"time": 0.15, "cost": 0.10, "co2": 0.60, "comfort": 0.15},
    "COMFORTABLE": {"time": 0.20, "cost": 0.10, "co2": 0.10, "comfort": 0.60},
}

COMFORT = {
    "per_transfer": 15,
    "walk_free_min": 10, "per_walk_min": 1.0,
    "bike_free_min": 15, "per_bike_min": 0.5,
    "per_wait_min": 0.5,
}

MAX_RESULTS = 6
TRANSIT_MODES = ("BUS", "TRAM", "BOAT")
VEHICLE_MODES = ("BIKE", "BIKESHARE", "BUS", "TRAM", "BOAT", "CARPOOL")
