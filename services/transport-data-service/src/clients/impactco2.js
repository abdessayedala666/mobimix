// ADEME Impact CO2 API: emission factors per passenger-km (no API key needed).
// https://impactco2.fr/  (values in kg CO2e per km, converted here to g/km)
import { config } from "../config.js";
import { getJson } from "./http.js";

// Impact CO2 transport ids -> MobiMix modes
const ID_TO_MODES = {
  30: ["WALK"], // Marche
  7: ["BIKE"], // Vélo mécanique
  8: ["BIKESHARE"], // Vélo à assistance électrique
  9: ["BUS"], // Bus thermique
  10: ["TRAM"], // Tramway
  22: ["CARPOOL"], // Covoiturage thermique (2 personnes)
  4: ["CAR"], // Voiture thermique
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
