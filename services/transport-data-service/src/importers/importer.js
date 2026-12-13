// Import static datasets into MongoDB: GTFS network, bike parks and carpool areas.
// Runs in the background at startup. If an import fails but older data exists in
// MongoDB, the service keeps working with the older data.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { markError, markOk } from "../cache.js";
import * as nantes from "../clients/nantesOpenData.js";
import { config } from "../config.js";
import { db } from "../db.js";
import { parseGtfs } from "./gtfsParser.js";

// Shown by /health
export const IMPORT_STATE = { gtfs: "pending", places: "pending", gtfs_detail: null };

async function replaceCollection(name, docs) {
  await db.collection(name).deleteMany({});
  if (docs.length) await db.collection(name).insertMany(docs);
}

export async function importGtfs(force = false) {
  IMPORT_STATE.gtfs = "importing";
  try {
    const info = await nantes.gtfsFileInfo();
    const status = await db.collection("import_status").findOne({ _id: "gtfs" });
    const hasData = (await db.collection("line_patterns").countDocuments()) > 0;
    if (!force && hasData && status?.version === info.fileId) {
      Object.assign(IMPORT_STATE, { gtfs: "ready", gtfs_detail: `up to date (valid ${info.validFrom} → ${info.validTo})` });
      markOk("nantes_open_data");
      return;
    }

    const path = join(config.gtfsCacheDir, `${info.fileId}.zip`);
    if (!existsSync(path)) {
      console.log(`downloading GTFS ${info.url}`);
      await nantes.download(info.url, path);
    }
    console.log(`parsing GTFS ${path}`);
    const result = await parseGtfs(path);

    await replaceCollection("stops", result.stops);
    await replaceCollection("line_patterns", result.patterns);
    await db.collection("import_status").replaceOne(
      { _id: "gtfs" },
      {
        version: info.fileId,
        valid_from: info.validFrom,
        valid_to: info.validTo,
        imported_at: new Date(),
        reference_dates: result.referenceDates,
        default_fare: result.defaultFare,
        counts: { stops: result.stops.length, patterns: result.patterns.length },
      },
      { upsert: true },
    );
    markOk("nantes_open_data");
    Object.assign(IMPORT_STATE, { gtfs: "ready", gtfs_detail: `imported ${result.patterns.length} line patterns` });
    console.log(`GTFS imported: ${result.stops.length} stops, ${result.patterns.length} patterns`);
  } catch (error) {
    console.error("GTFS import failed:", error);
    markError("nantes_open_data", error);
    if ((await db.collection("line_patterns").countDocuments().catch(() => 0)) > 0) {
      Object.assign(IMPORT_STATE, { gtfs: "ready", gtfs_detail: `using previous import (refresh failed: ${error.message})` });
    } else {
      Object.assign(IMPORT_STATE, { gtfs: "failed", gtfs_detail: String(error.message).slice(0, 200) });
    }
  }
}

function point(record) {
  const geo = record.geo_point_2d ?? {};
  if (geo.lon == null || geo.lat == null) return null;
  return { type: "Point", coordinates: [geo.lon, geo.lat] };
}

/** Bike parks (véloparcs) and carpool areas, refreshed weekly. */
export async function importPlaces(force = false) {
  IMPORT_STATE.places = "importing";
  try {
    const status = await db.collection("import_status").findOne({ _id: "places" });
    if (!force && status && status.imported_at > new Date(Date.now() - 7 * 24 * 3600 * 1000)) {
      IMPORT_STATE.places = "ready";
      return;
    }

    const docs = new Map(); // keyed by _id: the source datasets contain duplicate ids
    for (const r of await nantes.fetchAllRecords(config.datasets.bikeParks)) {
      const location = point(r);
      if (!location) continue;
      const id = `bike_park:${r.identifiant}`;
      docs.set(id, {
        _id: id,
        type: "bike_park",
        name: r.nom || "Bike park",
        location,
        extra: { address: r.adresse, city: r.commune, capacity: r.capacite, conditions: r.conditions, transit_lines: r.ligne_tc },
      });
    }
    for (const r of await nantes.fetchAllRecords(config.datasets.carpool)) {
      const location = point(r);
      if (!location) continue;
      const id = `carpool_area:${r.id_lieu}`;
      docs.set(id, {
        _id: id,
        type: "carpool_area",
        name: r.nom_lieu || "Carpool area",
        location,
        extra: { address: r.ad_lieu, city: r.com_lieu, spaces: r.nbre_pl, kind: r.type },
      });
    }
    if (docs.size) await replaceCollection("places", [...docs.values()]);
    await db.collection("import_status").replaceOne(
      { _id: "places" },
      { imported_at: new Date(), count: docs.size },
      { upsert: true },
    );
    markOk("nantes_open_data");
    IMPORT_STATE.places = "ready";
  } catch (error) {
    console.error("places import failed:", error);
    markError("nantes_open_data", error);
    const hasData = (await db.collection("places").countDocuments().catch(() => 0)) > 0;
    IMPORT_STATE.places = hasData ? "ready" : "failed";
  }
}

export async function runStartupImports() {
  await importPlaces();
  await importGtfs();
}
