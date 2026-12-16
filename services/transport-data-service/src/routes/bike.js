// Shared e-bike stations (Voi, real-time) and secure bike parks (véloparcs).
import { Router } from "express";
import { cached } from "../cache.js";
import * as gbfs from "../clients/gbfs.js";
import { config } from "../config.js";
import { db } from "../db.js";
import { numberParam } from "../errors.js";
import { haversineM, nearQuery, placeOut } from "../geo.js";

export const router = Router();

/** The feed only gives codes (NAN_ILE_035): name a station after the closest Naolib stop. */
function stationName(station, stops) {
  let best = null;
  for (const stop of stops) {
    const [lon, lat] = stop.location.coordinates;
    const d = haversineM(station.lat, station.lon, lat, lon);
    if (d <= 400 && (!best || d < best.d)) best = { d, name: stop.name };
  }
  return best ? `near ${best.name}` : station.code;
}

router.get("/bike/stations", async (req, res) => {
  const lat = numberParam(req.query, "lat", { min: -90, max: 90 });
  const lon = numberParam(req.query, "lon", { min: -180, max: 180 });
  const radius = numberParam(req.query, "radius", { min: 50, max: 5000, fallback: 800 });

  const info = await cached("voi:info", "gbfs", config.ttl.bikeInfo, gbfs.stationInformation);
  const status = await cached("voi:status", "gbfs", config.ttl.bikeStatus, gbfs.stationStatus);

  const results = info.data
    .map((s) => ({ ...s, ...(status.data.stations[s.id] ?? {}), distance_m: Math.round(haversineM(lat, lon, s.lat, s.lon)) }))
    .filter((s) => s.distance_m <= radius)
    .sort((a, b) => a.distance_m - b.distance_m);

  const stops = await db.collection("stops").find({}, { projection: { name: 1, location: 1 } }).toArray();
  for (const s of results) s.name = stationName(s, stops);

  const all = Object.values(status.data.stations);
  const newest = Math.max(0, ...all.map((s) => s.last_reported ?? 0));
  res.json({
    source: "gbfs",
    operator: "Voi",
    stale: info.stale || status.stale,
    realtime: !status.stale,
    last_updated: status.data.last_updated,
    // minutes since the most recent station report: a large value means the feed is frozen
    newest_report_age_min: newest ? Math.round((Date.now() / 1000 - newest) / 60) : null,
    renting_stations_total: all.filter((s) => s.is_renting).length,
    results,
  });
});

router.get("/bike/parks", async (req, res) => {
  const lat = numberParam(req.query, "lat", { min: -90, max: 90 });
  const lon = numberParam(req.query, "lon", { min: -180, max: 180 });
  const radius = numberParam(req.query, "radius", { min: 50, max: 10000, fallback: 1000 });
  const docs = await db.collection("places").find({ ...nearQuery(lat, lon, radius), type: "bike_park" }).limit(30).toArray();
  res.json({ source: "nantes_open_data", stale: false, results: docs.map((d) => placeOut(d, lat, lon)) });
});
