// Shared e-bikes of Nantes (operator: Voi), read from its public GBFS feed. No API key needed.
// GBFS is the standard format for bike-share data: another operator only means another URL.
import { config } from "../config.js";
import { getJson } from "./http.js";

export async function stationInformation() {
  const data = await getJson(`${config.gbfsBase}/station_information.json`);
  return data.data.stations.map((s) => ({
    id: s.station_id,
    code: s.name, // e.g. "NAN_ILE_035"
    lat: s.lat,
    lon: s.lon,
    capacity: s.capacity ?? null,
  }));
}

/** Number of bikes at a station. The feed can also list scooters, which we ignore. */
export function countBikes(station) {
  const types = station.vehicle_types_available;
  if (!types) return station.num_bikes_available ?? 0;
  return types.filter((t) => t.vehicle_type_id.includes("bike")).reduce((n, t) => n + t.count, 0);
}

export async function stationStatus() {
  const data = await getJson(`${config.gbfsBase}/station_status.json`);
  const stations = {};
  for (const s of data.data.stations) {
    stations[s.station_id] = {
      bikes_available: countBikes(s),
      is_renting: Boolean(s.is_installed && s.is_renting),
      is_returning: Boolean(s.is_installed && s.is_returning),
      last_reported: s.last_reported ?? null,
    };
  }
  return { last_updated: data.last_updated ?? null, stations };
}

/** Pay-as-you-go price of a bike: unlock fee + price per minute. */
export function parseBikePlan(plans) {
  const plan = plans.find((p) => p.plan_id.includes("bike"));
  const perMin = plan?.per_min_pricing?.[0];
  if (!perMin || !(perMin.interval > 0)) throw new Error("no bike pricing plan in the GBFS feed");
  return { unlock_eur: Number(plan.price) || 0, per_min_eur: perMin.rate / perMin.interval };
}

export async function bikePricing() {
  const data = await getJson(`${config.gbfsBase}/system_pricing_plans.json`);
  return parseBikePlan(data.data.plans);
}
