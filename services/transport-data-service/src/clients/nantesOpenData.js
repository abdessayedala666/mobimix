// Nantes Métropole Open Data (Opendatasoft Explore API v2.1, no API key needed).
// Portal: https://data.nantesmetropole.fr/explore/
import { createWriteStream } from "node:fs";
import { mkdir, rename } from "node:fs/promises";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { config } from "../config.js";
import { fetchWithRetry, getJson } from "./http.js";

/** Read every record of a dataset (the API returns at most 100 per page). */
export async function fetchAllRecords(dataset, pageSize = 100, maxRecords = 2000) {
  const records = [];
  for (let offset = 0; offset < maxRecords; offset += pageSize) {
    const data = await getJson(`${config.nantesApiBase}/${dataset}/records`, {
      params: { limit: pageSize, offset },
    });
    const page = data.results ?? [];
    records.push(...page);
    if (page.length < pageSize) break;
  }
  return records;
}

/** The GTFS dataset has one record pointing to the current zip file. */
export async function gtfsFileInfo() {
  const data = await getJson(`${config.nantesApiBase}/${config.datasets.gtfs}/records`, { params: { limit: 1 } });
  const record = data.results[0];
  return {
    fileId: record.fichier.id,
    url: record.fichier.url,
    validFrom: record.debut_de_validite ?? null,
    validTo: record.fin_de_validite ?? null,
  };
}

export async function download(url, target) {
  await mkdir(dirname(target), { recursive: true });
  const response = await fetchWithRetry(url, { timeoutMs: 300000 });
  if (!response.ok) throw new Error(`download failed: HTTP ${response.status}`);
  const tmp = `${target}.part`;
  await pipeline(Readable.fromWeb(response.body), createWriteStream(tmp));
  await rename(tmp, target);
}
