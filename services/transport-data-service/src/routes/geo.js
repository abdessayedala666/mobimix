// Geocoding and street routing (IGN Géoplateforme).
import { Router } from "express";
import { cached } from "../cache.js";
import * as ign from "../clients/ign.js";
import { config } from "../config.js";
import { lonLatParam, numberParam, stringParam } from "../errors.js";

export const router = Router();

router.get("/geocode", async (req, res) => {
  const q = stringParam(req.query, "q", { minLength: 2 });
  const limit = numberParam(req.query, "limit", { min: 1, max: 10, fallback: 5 });
  const key = `ign:geocode:${q.trim().toLowerCase()}:${limit}`;
  const { data, stale } = await cached(key, "ign", config.ttl.geocode, () => ign.geocode(q, limit));
  res.json({ source: "ign", stale, results: data });
});

router.get("/route", async (req, res) => {
  const start = lonLatParam(req.query, "from");
  const end = lonLatParam(req.query, "to");
  const profile = stringParam(req.query, "profile", { allowed: ["pedestrian", "car"], fallback: "pedestrian" });
  // round to ~10 m so nearby requests share the same cache entry
  const r = (n) => n.toFixed(4);
  const key = `ign:route:${profile}:${r(start[0])},${r(start[1])}:${r(end[0])},${r(end[1])}`;
  const { data, stale } = await cached(key, "ign", config.ttl.route, () => ign.route(start, end, profile));
  res.json({ source: "ign", stale, profile, ...data });
});
