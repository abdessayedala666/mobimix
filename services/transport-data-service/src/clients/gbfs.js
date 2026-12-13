// Naolib Bicloo bike-share, real-time GBFS feed (linked from the Nantes Open Data portal,
// dataset 244400404_disponibilite-temps-reel-velos-libre-service-naolib-gbfs).
import { config } from "../config.js";
import { getJson } from "./http.js";

const titleCase = (s) => s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());

export async function stationInformation() {
  const data = await getJson(`${config.gbfsBase}/station_information.json`);
  return data.data.stations
    .filter((s) => s.capacity) // placeholder stations with no docks
    .map((s) => ({
      id: s.station_id,
      name: titleCase((s.name ?? "").replace(/^\d+-/, "").trim()) || s.address || `Station ${s.station_id}`,
      lat: s.lat,
      lon: s.lon,
      address: s.address ?? "",
      capacity: s.capacity,
    }));
}

export async function stationStatus() {
  const data = await getJson(`${config.gbfsBase}/station_status.json`);
  const stations = {};
  for (const s of data.data.stations) {
    stations[s.station_id] = {
      bikes_available: s.num_bikes_available ?? 0,
      docks_available: s.num_docks_available ?? 0,
      is_renting: Boolean(s.is_renting),
      is_returning: Boolean(s.is_returning),
      last_reported: s.last_reported ?? null,
    };
  }
  return { last_updated: data.last_updated ?? null, stations };
}
