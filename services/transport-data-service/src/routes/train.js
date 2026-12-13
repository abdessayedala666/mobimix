// Train stations and station-to-station train journeys (SNCF API).
import { Router } from "express";
import { cached } from "../cache.js";
import * as sncf from "../clients/sncf.js";
import { config } from "../config.js";
import { HttpError, numberParam, stringParam } from "../errors.js";

export const router = Router();

function requireToken() {
  if (!sncf.isConfigured()) {
    throw new HttpError(503, "SNCF_NOT_CONFIGURED", "Set SNCF_API_TOKEN to enable train journeys");
  }
}

router.get("/train/stations", async (req, res) => {
  requireToken();
  const lat = numberParam(req.query, "lat", { min: -90, max: 90 });
  const lon = numberParam(req.query, "lon", { min: -180, max: 180 });
  const radius = numberParam(req.query, "radius", { min: 100, max: 20000, fallback: 3000 });
  const key = `sncf:stations:${lat.toFixed(3)},${lon.toFixed(3)}:${radius}`;
  const { data, stale } = await cached(key, "sncf", config.ttl.trainStations, () => sncf.stationsNear(lat, lon, radius));
  res.json({ source: "sncf", stale, results: data });
});

router.get("/train/journeys", async (req, res) => {
  requireToken();
  const from = stringParam(req.query, "from");
  const to = stringParam(req.query, "to");
  const raw = stringParam(req.query, "datetime", { fallback: null });
  const when = raw ? new Date(raw) : new Date();
  if (Number.isNaN(when.getTime())) throw new HttpError(422, "INVALID_PARAMETER", "'datetime' must be ISO 8601");
  // 5-minute buckets so close requests share a cache entry
  const bucket = Math.floor(when.getTime() / 300000);
  const key = `sncf:journeys:${from}:${to}:${bucket}`;
  const { data, stale } = await cached(key, "sncf", config.ttl.trainJourneys, () => sncf.journeys(from, to, when));
  res.json({ source: "sncf", stale, results: data });
});
