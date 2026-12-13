// Carpool meeting points. There is no public real-time carpool offer API in France,
// so MobiMix only uses meeting places; the carpool trip itself is estimated.
import { Router } from "express";
import { db } from "../db.js";
import { numberParam } from "../errors.js";
import { nearQuery, placeOut } from "../geo.js";

export const router = Router();

router.get("/carpool/areas", async (req, res) => {
  const lat = numberParam(req.query, "lat", { min: -90, max: 90 });
  const lon = numberParam(req.query, "lon", { min: -180, max: 180 });
  const radius = numberParam(req.query, "radius", { min: 50, max: 20000, fallback: 2000 });
  const docs = await db.collection("places").find({ ...nearQuery(lat, lon, radius), type: "carpool_area" }).limit(20).toArray();
  res.json({ source: "nantes_open_data", stale: false, results: docs.map((d) => placeOut(d, lat, lon)) });
});
