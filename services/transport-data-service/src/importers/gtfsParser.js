// Turn the Naolib GTFS zip into a compact network (no database here).
//
// The full timetable (stop_times.txt) is ~460 MB, far too big to query live. We read it
// once, line by line, and keep for each (line, direction):
//   - one representative trip: its ordered stops and the travel time from the first stop,
//   - the number of departures per hour, for 3 day types (weekday, saturday, sunday).
// From that, the Journey Service estimates "wait = half the headway" and "ride time".
import readline from "node:readline";
import yauzl from "yauzl";

const MODE_BY_ROUTE_TYPE = { 0: "TRAM", 1: "METRO", 2: "TRAIN", 3: "BUS", 4: "BOAT" };
const WEEKDAY_COLUMNS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_TYPES = { weekday: 2, saturday: 6, sunday: 0 }; // day type -> JS getUTCDay() (Tuesday = 2)
const DAY_MS = 24 * 3600 * 1000;

// ---------------------------------------------------------------- zip + csv reading

function openZip(path) {
  return new Promise((resolve, reject) => {
    yauzl.open(path, { lazyEntries: true, autoClose: false }, (err, zip) => {
      if (err) return reject(err);
      const entries = {};
      zip.on("entry", (entry) => {
        entries[entry.fileName] = entry;
        zip.readEntry();
      });
      zip.on("end", () => resolve({ zip, entries }));
      zip.on("error", reject);
      zip.readEntry();
    });
  });
}

function openEntry({ zip, entries }, name) {
  if (!entries[name]) throw new Error(`${name} missing from GTFS zip`);
  return new Promise((resolve, reject) => {
    zip.openReadStream(entries[name], (err, stream) => (err ? reject(err) : resolve(stream)));
  });
}

/** Split one CSV line, handling quoted fields ("a,b" and "" escapes). */
export function parseCsvLine(line) {
  if (!line.includes('"')) return line.split(",");
  const cells = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { cells.push(cell); cell = ""; }
    else cell += ch;
  }
  cells.push(cell);
  return cells;
}

/** Yields each row as an array, after calling onHeader(headerCells) once. */
async function* csvRows(archive, name, onHeader) {
  const stream = await openEntry(archive, name);
  const lines = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let header = null;
  for await (const line of lines) {
    if (!line) continue;
    const cells = parseCsvLine(line);
    if (!header) {
      header = cells.map((h) => h.replace(/^﻿/, "").trim());
      onHeader?.(header);
      continue;
    }
    yield cells;
  }
}

/** Reads a whole (small) file as objects keyed by column name. */
async function readObjects(archive, name) {
  const rows = [];
  let header;
  for await (const cells of csvRows(archive, name, (h) => (header = h))) {
    rows.push(Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""])));
  }
  return rows;
}

// ---------------------------------------------------------------- dates & services

const parseDate = (yyyymmdd) => Date.UTC(+yyyymmdd.slice(0, 4), +yyyymmdd.slice(4, 6) - 1, +yyyymmdd.slice(6, 8));
const isoDate = (ms) => new Date(ms).toISOString().slice(0, 10);

/** "25:10:00" -> seconds (GTFS times can exceed 24:00 for trips after midnight). */
export const toSeconds = (hms) => {
  const [h, m, s] = hms.split(":").map(Number);
  return h * 3600 + m * 60 + s;
};

/** Today's date in Nantes, as a UTC-midnight timestamp. */
export function todayInParis() {
  const local = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date());
  return Date.parse(`${local}T00:00:00Z`);
}

/** First Tuesday / Saturday / Sunday inside the feed validity, from today on. */
export function referenceDates(feedStart, feedEnd, today) {
  const result = {};
  for (const [dayType, weekday] of Object.entries(DAY_TYPES)) {
    const start = Math.max(today, feedStart);
    let d = start + (((weekday - new Date(start).getUTCDay()) + 7) % 7) * DAY_MS;
    if (d > feedEnd) d = feedStart + (((weekday - new Date(feedStart).getUTCDay()) + 7) % 7) * DAY_MS;
    result[dayType] = d;
  }
  return result;
}

async function activeServices(archive, today) {
  const calendar = await readObjects(archive, "calendar.txt");
  const starts = calendar.map((r) => parseDate(r.start_date));
  const ends = calendar.map((r) => parseDate(r.end_date));
  const ref = referenceDates(Math.min(...starts), Math.max(...ends), today);

  const services = Object.fromEntries(Object.keys(ref).map((dt) => [dt, new Set()]));
  calendar.forEach((row, i) => {
    for (const [dayType, d] of Object.entries(ref)) {
      if (starts[i] <= d && d <= ends[i] && row[WEEKDAY_COLUMNS[new Date(d).getUTCDay()]] === "1") {
        services[dayType].add(row.service_id);
      }
    }
  });
  for (const row of await readObjects(archive, "calendar_dates.txt")) {
    const d = parseDate(row.date);
    for (const [dayType, refDate] of Object.entries(ref)) {
      if (d !== refDate) continue;
      if (row.exception_type === "1") services[dayType].add(row.service_id);
      else services[dayType].delete(row.service_id);
    }
  }
  const refIso = Object.fromEntries(Object.entries(ref).map(([k, v]) => [k, isoDate(v)]));
  return { services, refIso };
}

async function parseFares(archive) {
  const fares = {};
  for (const r of await readObjects(archive, "fare_attributes.txt")) {
    fares[r.fare_id] = { fare_id: r.fare_id, price_eur: Number(r.price), validity_s: Number(r.transfer_duration || 3600) };
  }
  const byRoute = {};
  for (const r of await readObjects(archive, "fare_rules.txt")) {
    if (fares[r.fare_id]) byRoute[r.route_id] = fares[r.fare_id];
  }
  const all = Object.values(fares);
  const defaultFare =
    Object.entries(fares).find(([id]) => id.includes("TICKET_UNITE"))?.[1] ??
    all.reduce((a, b) => (b.price_eur < a.price_eur ? b : a));
  return { byRoute, defaultFare };
}

// ---------------------------------------------------------------- main parser

export async function parseGtfs(zipPath, today = todayInParis()) {
  const archive = await openZip(zipPath);
  try {
    const routes = Object.fromEntries((await readObjects(archive, "routes.txt")).map((r) => [r.route_id, r]));
    const { byRoute: faresByRoute, defaultFare } = await parseFares(archive);
    const { services, refIso } = await activeServices(archive, today);

    // stops: map every quay to its parent "stop place" (one logical stop per name)
    const stopsRaw = Object.fromEntries((await readObjects(archive, "stops.txt")).map((r) => [r.stop_id, r]));
    const parentOf = {};
    for (const [id, r] of Object.entries(stopsRaw)) parentOf[id] = r.parent_station || id;

    // trips running on at least one reference day (trips.txt is large: stream it)
    const trips = new Map();
    let t = {};
    const tripHeader = (h) => {
      t = Object.fromEntries(["route_id", "service_id", "trip_id", "trip_headsign", "direction_id"].map((c) => [c, h.indexOf(c)]));
    };
    for await (const row of csvRows(archive, "trips.txt", tripHeader)) {
      const dayTypes = Object.keys(services).filter((dt) => services[dt].has(row[t.service_id]));
      if (dayTypes.length && routes[row[t.route_id]]) {
        trips.set(row[t.trip_id], {
          key: `${row[t.route_id]}|${row[t.direction_id] || "0"}`,
          headsign: row[t.trip_headsign],
          dayTypes,
          seq: [], // three flat arrays use far less memory than one small array per stop
          stop: [],
          dep: [],
        });
      }
    }

    // stream the huge stop_times.txt once
    let iTrip, iDep, iStop, iSeq;
    const setIdx = (h) => {
      [iTrip, iDep, iStop, iSeq] = ["trip_id", "departure_time", "stop_id", "stop_sequence"].map((c) => h.indexOf(c));
    };
    for await (const row of csvRows(archive, "stop_times.txt", setIdx)) {
      const trip = trips.get(row[iTrip]);
      if (trip && row[iDep]) {
        trip.seq.push(Number(row[iSeq]));
        trip.stop.push(parentOf[row[iStop]] ?? row[iStop]);
        trip.dep.push(toSeconds(row[iDep]));
      }
    }

    // group trips by (route, direction); stops become [seq, stopId, departure] sorted by seq
    const groups = new Map();
    for (const trip of trips.values()) {
      if (trip.seq.length < 2) continue;
      if (!groups.has(trip.key)) groups.set(trip.key, []);
      groups.get(trip.key).push(trip);
    }
    const stopsOf = (trip) =>
      trip.seq.map((seq, i) => [seq, trip.stop[i], trip.dep[i]]).sort((a, b) => a[0] - b[0]);
    const firstDeparture = (trip) => trip.dep[trip.seq.indexOf(Math.min(...trip.seq))];

    const patterns = [];
    const usedStops = new Map();
    for (const [key, group] of groups) {
      const [routeId, direction] = key.split("|");
      const route = routes[routeId];
      const mode = MODE_BY_ROUTE_TYPE[route.route_type] ?? "BUS";

      const perHour = Object.fromEntries(Object.keys(DAY_TYPES).map((dt) => [dt, new Array(24).fill(0)]));
      for (const trip of group) {
        const hour = Math.floor(firstDeparture(trip) / 3600) % 24;
        for (const dt of trip.dayTypes) perHour[dt][hour] += 1;
      }

      const weekdayTrips = group.filter((t) => t.dayTypes.includes("weekday"));
      const rep = (weekdayTrips.length ? weekdayTrips : group).reduce((a, b) => (b.seq.length > a.seq.length ? b : a));
      const repStops = stopsOf(rep);
      const stopIds = [];
      const offsets = [];
      const firstDep = repStops[0][2];
      for (const [, stopId, dep] of repStops) {
        if (stopIds.at(-1) === stopId) continue; // same stop place twice in a row
        stopIds.push(stopId);
        offsets.push(dep - firstDep);
      }

      const fare = faresByRoute[routeId] ?? defaultFare;
      const line = route.route_short_name || route.route_long_name;
      patterns.push({
        _id: `${routeId}:${direction}`,
        route_id: routeId,
        line,
        long_name: route.route_long_name,
        mode,
        color: `#${route.route_color || "777777"}`,
        text_color: `#${route.route_text_color || "FFFFFF"}`,
        direction,
        headsign: rep.headsign,
        stops: stopIds,
        offsets_s: offsets,
        departures_per_hour: perHour,
        fare_eur: fare.price_eur,
        fare_validity_s: fare.validity_s,
      });
      for (const id of stopIds) {
        if (!usedStops.has(id)) usedStops.set(id, { modes: new Set(), lines: new Set() });
        usedStops.get(id).modes.add(mode);
        usedStops.get(id).lines.add(line);
      }
    }

    const stops = [];
    for (const [id, info] of usedStops) {
      const raw = stopsRaw[id];
      if (!raw) continue;
      stops.push({
        _id: id,
        name: raw.stop_name,
        location: { type: "Point", coordinates: [Number(raw.stop_lon), Number(raw.stop_lat)] },
        modes: [...info.modes].sort(),
        lines: [...info.lines].sort(),
      });
    }

    return { stops, patterns, defaultFare, referenceDates: refIso };
  } finally {
    archive.zip.close();
  }
}
