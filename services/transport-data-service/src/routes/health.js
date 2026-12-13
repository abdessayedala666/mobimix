import { Router } from "express";
import { SOURCE_STATUS } from "../cache.js";
import { config } from "../config.js";
import { ping } from "../db.js";
import { IMPORT_STATE } from "../importers/importer.js";

export const router = Router();

router.get("/health", async (_req, res) => {
  const mongo = await ping();
  res.status(mongo ? 200 : 503).json({
    service: "transport-data-service",
    status: mongo ? "ok" : "down",
    mongo,
    imports: IMPORT_STATE,
    sources: SOURCE_STATUS,
    sncf_configured: Boolean(config.sncfApiToken),
  });
});
