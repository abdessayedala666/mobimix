import { config } from "../config.js";
import { getJson } from "./http.js";

const NANTES_CENTER = { lat: 47.2184, lon: -1.5536 };

const first = (value) => (Array.isArray(value) ? value[0] ?? "" : value ?? "");

export async function geocode(query, limit = 5) {
  const data = await getJson(`${config.ignBase}/geocodage/search`, {
    params: { q: query, limit: 20, index: "address,poi", lat: NANTES_CENTER.lat, lon: NANTES_CENTER.lon },
  });

  const results = [];
  const seen = new Set();
  for (const feature of data.features ?? []) {
    const props = feature.properties;
    const [lon, lat] = feature.geometry.coordinates;
    let label, city, kind;
    if (props._type === "poi") {
      const postcodes = [].concat(props.postcode ?? []);
      if (!postcodes.some((pc) => String(pc).startsWith("44"))) continue;
      const name = props.toponym || first(props.name);
      city = first(props.city);
      label = city ? `${name}, ${city}` : name;
      kind = first(props.category) || "poi";
    } else {
      if (String(props.depcode) !== "44") continue;
      label = props.label ?? "";
      city = props.city ?? "";
      kind = props.type ?? "address";
    }
    if (!label || seen.has(label)) continue;
    seen.add(label);
    results.push({ label, lat, lon, city, kind });
  }
  return results.slice(0, limit);
}

export async function route(start, end, profile) {
  const data = await getJson(`${config.ignBase}/navigation/itineraire`, {
    params: {
      resource: "bdtopo-osrm",
      profile,
      optimization: "fastest",
      start: start.join(","),
      end: end.join(","),
      geometryFormat: "geojson",
      getSteps: "false",
    },
  });
  const coords = data.geometry?.coordinates ?? [];
  const step = Math.max(1, Math.floor(coords.length / 100));
  const points = coords.filter((_, i) => i % step === 0);
  if (coords.length && points.at(-1) !== coords.at(-1)) points.push(coords.at(-1));
  return { distance_m: Math.round(data.distance), duration_s: Math.round(data.duration), geometry: points };
}
