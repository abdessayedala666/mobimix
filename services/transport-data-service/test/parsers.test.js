// Unit tests for the pure parsing functions (no network, no database).
// Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { countBikes, parseBikePlan } from "../src/clients/gbfs.js";
import { parseCsvLine, parseGtfs, referenceDates, toSeconds } from "../src/importers/gtfsParser.js";

const FIXTURE = fileURLToPath(new URL("./fixtures/mini-gtfs.zip", import.meta.url));

test("parseGtfs builds one pattern per line and direction", async () => {
  const result = await parseGtfs(FIXTURE);
  const tram = result.patterns.find((p) => p.line === "1");

  // the longest trip is the representative one; quays are mapped to parent stops
  assert.deepEqual(tram.stops, ["SA", "SB", "QC"]);
  assert.deepEqual(tram.offsets_s, [0, 300, 720]);
  assert.equal(tram.mode, "TRAM");
  assert.equal(tram.departures_per_hour.weekday[8], 2);
  assert.equal(tram.departures_per_hour.sunday[8], 0);
  assert.equal(tram.fare_eur, 1.8);

  const boat = result.patterns.find((p) => p.line === "N1");
  assert.equal(boat.mode, "BOAT");
  assert.equal(boat.departures_per_hour.weekday[1], 1); // 25:10 -> 01h
});

test("parseGtfs stops know their lines and modes", async () => {
  const { stops } = await parseGtfs(FIXTURE);
  const byId = Object.fromEntries(stops.map((s) => [s._id, s]));
  assert.deepEqual(byId.SB.lines, ["1", "N1"]);
  assert.deepEqual(byId.SB.modes, ["BOAT", "TRAM"]);
  assert.deepEqual(byId.SA.location.coordinates, [-1.55, 47.21]);
});

test("referenceDates always picks the second week of the feed", () => {
  const ref = referenceDates(Date.UTC(2026, 11, 3), Date.UTC(2027, 2, 7)); // the feed starts on a Thursday
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  assert.equal(iso(ref.saturday), "2026-12-12");
  assert.equal(iso(ref.sunday), "2026-12-13");
  assert.equal(iso(ref.weekday), "2026-12-15");
  assert.equal(iso(referenceDates(Date.UTC(2026, 11, 3), Date.UTC(2026, 11, 10)).weekday), "2026-12-08"); // short feed
});

test("parseCsvLine handles quotes and commas inside quotes", () => {
  assert.deepEqual(parseCsvLine('"a,b",c,"say ""hi"""'), ["a,b", "c", 'say "hi"']);
  assert.deepEqual(parseCsvLine("x,,z"), ["x", "", "z"]);
  assert.equal(toSeconds("25:10:00"), 25 * 3600 + 600);
});

test("parseBikePlan reads the unlock fee and the price per minute", () => {
  const plans = [
    { plan_id: "plan-scooter-421", price: 1, per_min_pricing: [{ start: 0, rate: 0.5, interval: 1 }] },
    { plan_id: "plan-bike-421", price: 0, per_min_pricing: [{ start: 0, rate: 0.21, interval: 1 }] },
  ];
  assert.deepEqual(parseBikePlan(plans), { unlock_eur: 0, per_min_eur: 0.21 });
  assert.throws(() => parseBikePlan([]));
});

test("countBikes ignores scooters", () => {
  const types = [{ vehicle_type_id: "voi_scooter", count: 3 }, { vehicle_type_id: "voi_bike", count: 4 }];
  assert.equal(countBikes({ num_bikes_available: 7, vehicle_types_available: types }), 4);
});
