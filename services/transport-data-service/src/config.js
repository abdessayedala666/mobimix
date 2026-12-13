// All configuration comes from environment variables (see .env.example at the repo root).
const env = process.env;
const int = (value, fallback) => (value ? Number.parseInt(value, 10) : fallback);

export const config = {
  port: int(env.PORT, 8001),
  mongoUri: env.MONGO_URI ?? "mongodb://localhost:27017",
  mongoDb: env.MONGO_DB ?? "transport_db",

  // External APIs
  nantesApiBase: "https://data.nantesmetropole.fr/api/explore/v2.1/catalog/datasets",
  datasets: {
    gtfs: "244400404_transports_commun_naolib_nantes_metropole_gtfs",
    bikeParks: "244400404_abris-velos-nantes-metropole",
    carpool: "244400404_lieux-covoiturage-nantes-metropole",
    biclooFares: "244400404_services-velos-bicloo-nantes-metropole-tarifs",
  },
  gbfsBase: "https://api.cyclocity.fr/contracts/nantes/gbfs/v2",
  ignBase: "https://data.geopf.fr",
  sncfBase: "https://api.sncf.com/v1/coverage/sncf",
  sncfApiToken: env.SNCF_API_TOKEN ?? "", // free token: https://numerique.sncf.com/startup/api/
  impactco2Base: "https://impactco2.fr/api/v1",

  httpTimeoutMs: int(env.HTTP_TIMEOUT_MS, 15000),
  gtfsCacheDir: env.GTFS_CACHE_DIR ?? "./data/gtfs",

  // Cache freshness, in seconds
  ttl: {
    bikeStatus: 60,
    bikeInfo: 24 * 3600,
    geocode: 30 * 24 * 3600,
    route: 7 * 24 * 3600,
    trainJourneys: 10 * 60,
    trainStations: 30 * 24 * 3600,
    co2: 30 * 24 * 3600,
    fares: 7 * 24 * 3600,
  },
};
