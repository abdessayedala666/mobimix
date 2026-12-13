// SNCF API (Navitia engine). Requires a free personal token (HTTP Basic, token as username).
// Get a token: https://numerique.sncf.com/startup/api/   Docs: https://doc.navitia.io/
// We only use it for station-to-station train legs: MobiMix builds the multimodal
// combination itself.
import { config } from "../config.js";
import { fetchWithRetry } from "./http.js";

export const isConfigured = () => Boolean(config.sncfApiToken);

function authHeader() {
  return { Authorization: `Basic ${Buffer.from(`${config.sncfApiToken}:`).toString("base64")}` };
}

/** Offset of Europe/Paris at a given instant, e.g. "+01:00". */
function parisOffset(date) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris", timeZoneName: "longOffset" })
    .formatToParts(date)
    .find((p) => p.type === "timeZoneName").value; // "GMT+01:00"
  return name === "GMT" ? "+00:00" : name.replace("GMT", "");
}

/** Navitia local time "20261214T083000" -> ISO 8601 with the Paris offset. */
export function navitiaToIso(value) {
  const [, y, mo, d, h, mi, s] = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/);
  const approx = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  return `${y}-${mo}-${d}T${h}:${mi}:${s}${parisOffset(approx)}`;
}

/** Date -> Navitia local time "YYYYMMDDTHHMMSS" in Europe/Paris. */
export function toNavitia(date) {
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(date); // "2026-12-14 08:30:00"
  return local.replace(/[-:]/g, "").replace(" ", "T");
}

function place(obj) {
  const embedded = obj[obj.embedded_type] ?? {};
  const coord = embedded.coord ?? {};
  return { id: obj.id, name: embedded.name ?? obj.name, lat: Number(coord.lat ?? 0), lon: Number(coord.lon ?? 0) };
}

async function sncfGet(path, params) {
  const response = await fetchWithRetry(`${config.sncfBase}${path}`, { params, headers: authHeader() });
  if (response.status === 404) return null; // Navitia answers 404 when there is no result
  if (!response.ok) throw new Error(`HTTP ${response.status} from SNCF API`);
  return response.json();
}

export async function stationsNear(lat, lon, radiusM) {
  const data = await sncfGet(`/coords/${lon};${lat}/places_nearby`, {
    "type[]": "stop_area", distance: radiusM, count: 10,
  });
  return (data?.places_nearby ?? [])
    .filter((p) => p.embedded_type === "stop_area")
    .map((p) => ({ ...place(p), distance_m: Math.round(Number(p.distance ?? 0)) }));
}

function fareEur(journey) {
  const fare = journey.fare ?? {};
  if (!fare.found) return null;
  const value = Number(fare.total?.value);
  if (!Number.isFinite(value)) return null;
  return (fare.total.currency ?? "").toLowerCase().startsWith("cent") ? Math.round(value) / 100 : value;
}

export async function journeys(fromId, toId, when) {
  const data = await sncfGet("/journeys", {
    from: fromId, to: toId, datetime: toNavitia(when), count: 3, max_nb_transfers: 1, data_freshness: "realtime",
  });
  const results = [];
  for (const j of data?.journeys ?? []) {
    const legs = (j.sections ?? [])
      .filter((s) => s.type === "public_transport")
      .map((s) => {
        const info = s.display_informations ?? {};
        return {
          commercial_mode: info.commercial_mode || info.physical_mode || "Train",
          line: info.code || info.label || info.name || "",
          headsign: info.direction ?? "",
          color: info.color ?? "",
          from: place(s.from),
          to: place(s.to),
          departure: navitiaToIso(s.departure_date_time),
          arrival: navitiaToIso(s.arrival_date_time),
          co2_g: s.co2_emission?.value ?? null,
        };
      });
    if (legs.length) {
      results.push({
        departure: legs[0].departure,
        arrival: legs.at(-1).arrival,
        legs,
        co2_g: j.co2_emission?.value ?? null,
        fare_eur: fareEur(j),
      });
    }
  }
  return results;
}
