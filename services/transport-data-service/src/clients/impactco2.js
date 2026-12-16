import { config } from "../config.js";
import { getJson } from "./http.js";

const ID_TO_MODES = {
  30: ["WALK"],
  7: ["BIKE"],
  8: ["BIKESHARE"],
  9: ["BUS"],
  10: ["TRAM"],
  22: ["CARPOOL"],
  4: ["CAR"],
};

export async function emissionFactors() {
  const data = await getJson(`${config.impactco2Base}/transport`, {
    params: { km: 1, displayAll: 1, ignoreRadiativeForcing: 1 },
  });
  const factors = {};
  const labels = {};
  for (const item of data.data ?? []) {
    for (const mode of ID_TO_MODES[item.id] ?? []) {
      factors[mode] = Math.round(Number(item.value) * 1000 * 100) / 100;
      labels[mode] = item.name;
    }
  }
  if (!Object.keys(factors).length) throw new Error("no emission factors in response");
  return { g_co2e_per_km: factors, ademe_labels: labels };
}
