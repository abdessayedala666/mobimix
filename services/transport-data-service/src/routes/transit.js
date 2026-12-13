// Public transport (Naolib tram, bus, Navibus boats) from the imported GTFS.
import { Router } from "express";
import { db } from "../db.js";
import { HttpError, numberParam, stringParam } from "../errors.js";
import { nearQuery, placeOut } from "../geo.js";
import { IMPORT_STATE, importGtfs } from "../importers/importer.js";

export const router = Router();
const MODES = ["TRAM", "BUS", "BOAT"];
const SOURCE = "nantes_open_data:gtfs";

async function requireNetwork() {
  if ((await db.collection("line_patterns").countDocuments()) === 0) {
    throw new HttpError(503, "NETWORK_NOT_READY", `GTFS import status: ${IMPORT_STATE.gtfs}`);
  }
}

router.get("/lines", async (req, res) => {
  await requireNetwork();
  const mode = stringParam(req.query, "mode", { allowed: MODES, fallback: null });
  const patterns = await db
    .collection("line_patterns")
    .find(mode ? { mode } : {}, { projection: { stops: 0, offsets_s: 0 } })
    .sort({ line: 1 })
    .toArray();
  const seen = new Set();
  const results = [];
  for (const p of patterns) {
    if (seen.has(p.route_id)) continue;
    seen.add(p.route_id);
    results.push({ id: p.route_id, line: p.line, name: p.long_name, mode: p.mode, color: p.color, text_color: p.text_color });
  }
  res.json({ source: SOURCE, stale: false, results });
});

router.get("/stops", async (req, res) => {
  await requireNetwork();
  const lat = numberParam(req.query, "lat", { min: -90, max: 90 });
  const lon = numberParam(req.query, "lon", { min: -180, max: 180 });
  const radius = numberParam(req.query, "radius", { min: 50, max: 5000, fallback: 600 });
  const mode = stringParam(req.query, "mode", { allowed: MODES, fallback: null });
  const query = nearQuery(lat, lon, radius);
  if (mode) query.modes = mode;
  const docs = await db.collection("stops").find(query).limit(30).toArray();
  res.json({ source: SOURCE, stale: false, results: docs.map((d) => placeOut(d, lat, lon)) });
});

/** The compact network used by the Journey Service (kept in its memory). */
router.get("/network", async (_req, res) => {
  await requireNetwork();
  const status = (await db.collection("import_status").findOne({ _id: "gtfs" })) ?? {};
  const stops = {};
  for await (const d of db.collection("stops").find()) {
    stops[d._id] = { name: d.name, lon: d.location.coordinates[0], lat: d.location.coordinates[1], modes: d.modes };
  }
  const patterns = (await db.collection("line_patterns").find().toArray()).map(({ _id, ...p }) => ({ id: _id, ...p }));
  res.json({
    source: SOURCE,
    version: status.version ?? null,
    valid_from: status.valid_from ?? null,
    valid_to: status.valid_to ?? null,
    reference_dates: status.reference_dates ?? null,
    default_fare: status.default_fare ?? null,
    stops,
    patterns,
  });
});

router.post("/admin/import-gtfs", (_req, res) => {
  if (IMPORT_STATE.gtfs === "importing") return res.status(202).json({ status: "already importing" });
  importGtfs(true); // runs in the background
  res.status(202).json({ status: "import started" });
});
