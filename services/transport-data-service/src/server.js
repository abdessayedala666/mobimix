// Transportation Data Service (Express.js): the only service that talks to external
// transport APIs (Nantes Métropole Open Data, Naolib GBFS, IGN, SNCF, ADEME Impact CO2).
import express from "express";
import { config } from "./config.js";
import { client, ensureIndexes } from "./db.js";
import { HttpError } from "./errors.js";
import { runStartupImports } from "./importers/importer.js";
import { router as bike } from "./routes/bike.js";
import { router as carpool } from "./routes/carpool.js";
import { router as geo } from "./routes/geo.js";
import { router as health } from "./routes/health.js";
import { router as reference } from "./routes/reference.js";
import { router as train } from "./routes/train.js";
import { router as transit } from "./routes/transit.js";

const app = express();
app.disable("x-powered-by");
app.use(express.json());

// minimal request log (health checks are skipped to keep the log readable)
app.use((req, res, next) => {
  const started = Date.now();
  res.on("finish", () => {
    if (!req.path.endsWith("/health")) {
      console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - started}ms`);
    }
  });
  next();
});

const ENDPOINTS = [
  "GET  /api/transport/health",
  "GET  /api/transport/geocode?q=&limit=",
  "GET  /api/transport/route?from=lon,lat&to=lon,lat&profile=pedestrian|car",
  "GET  /api/transport/lines?mode=TRAM|BUS|BOAT",
  "GET  /api/transport/stops?lat=&lon=&radius=&mode=",
  "GET  /api/transport/network",
  "GET  /api/transport/bike/stations?lat=&lon=&radius=",
  "GET  /api/transport/bike/parks?lat=&lon=&radius=",
  "GET  /api/transport/carpool/areas?lat=&lon=&radius=",
  "GET  /api/transport/train/stations?lat=&lon=&radius=",
  "GET  /api/transport/train/journeys?from=&to=&datetime=",
  "GET  /api/transport/fares",
  "GET  /api/transport/co2-factors",
  "POST /api/transport/admin/import-gtfs",
];
app.get("/api/transport", (_req, res) => res.json({ service: "transport-data-service", endpoints: ENDPOINTS }));

for (const router of [health, geo, transit, bike, carpool, train, reference]) {
  app.use("/api/transport", router);
}

app.use((_req, _res, next) => next(new HttpError(404, "NOT_FOUND", "Unknown endpoint, see GET /api/transport")));

// Express 5 forwards errors thrown in async handlers to this middleware.
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ detail: { code: err.code, message: err.message, ...err.extra } });
  }
  console.error(err);
  res.status(500).json({ detail: { code: "INTERNAL_ERROR", message: "Unexpected error" } });
});

ensureIndexes().catch((err) => console.error("could not create indexes (is MongoDB up?)", err.message));
const server = app.listen(config.port, () => {
  console.log(`transport-data-service listening on :${config.port}`);
  runStartupImports(); // don't block startup on downloads
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => server.close(() => client.close().finally(() => process.exit(0))));
}
