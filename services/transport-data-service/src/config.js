const env = process.env;
const int = (value, fallback) => (value ? Number.parseInt(value, 10) : fallback);

export const config = {
  port: int(env.PORT, 8001),
  mongoUri: env.MONGO_URI ?? "mongodb://localhost:27017",
  mongoDb: env.MONGO_DB ?? "transport_db",

  nantesApiBase: "https://data.nantesmetropole.fr/api/explore/v2.1/catalog/datasets",
  datasets: {
    gtfs: "244400404_transports_commun_naolib_nantes_metropole_gtfs",
    bikeParks: "244400404_abris-velos-nantes-metropole",
    carpool: "244400404_lieux-covoiturage-nantes-metropole",
  },
  gbfsBase: "https://api.voiapp.io/gbfs/fr/6bb6b5dc-1cda-4da7-9216-d3023a0bc54a/v2/421",
  ignBase: "https://data.geopf.fr",
  impactco2Base: "https://impactco2.fr/api/v1",

  httpTimeoutMs: int(env.HTTP_TIMEOUT_MS, 15000),
  gtfsCacheDir: env.GTFS_CACHE_DIR ?? "./data/gtfs",

  ttl: {
    bikeStatus: 60,
    bikeInfo: 6 * 3600,
    geocode: 30 * 24 * 3600,
    route: 7 * 24 * 3600,
    co2: 7 * 24 * 3600,
    fares: 7 * 24 * 3600,
  },
};
