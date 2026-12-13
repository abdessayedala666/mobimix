// Reference data used for cost and CO2 calculations.
import { Router } from "express";
import { cached } from "../cache.js";
import * as impactco2 from "../clients/impactco2.js";
import * as nantes from "../clients/nantesOpenData.js";
import { config } from "../config.js";
import { db } from "../db.js";

export const router = Router();

router.get("/fares", async (_req, res) => {
  const status = (await db.collection("import_status").findOne({ _id: "gtfs" })) ?? {};
  const { data, stale } = await cached("nantes:bicloo_fares", "nantes_open_data", config.ttl.fares, async () =>
    nantes.parseBiclooFares(await nantes.fetchAllRecords(config.datasets.biclooFares)),
  );
  res.json({
    source: "nantes_open_data",
    stale,
    naolib_ticket: status.default_fare ?? null, // from GTFS fare_attributes.txt
    bicloo_pay_as_you_go: data,
  });
});

router.get("/co2-factors", async (_req, res) => {
  const { data, stale } = await cached("ademe:co2", "impactco2", config.ttl.co2, impactco2.emissionFactors);
  res.json({ source: "impactco2", stale, ...data });
});
