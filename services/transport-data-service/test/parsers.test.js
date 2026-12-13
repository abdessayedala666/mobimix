// Unit tests for the pure parsing functions (no network, no database).
// Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseBiclooFares } from "../src/clients/nantesOpenData.js";
import { navitiaToIso, toNavitia } from "../src/clients/sncf.js";
import { parseCsvLine, parseGtfs, referenceDates, toSeconds } from "../src/importers/gtfsParser.js";

const FIXTURE = fileURLToPath(new URL("./fixtures/mini-gtfs.zip", import.meta.url));
const JUNE_1_2026 = Date.UTC(2026, 5, 1);

test("parseGtfs builds one pattern per line and direction", async () => {
  const result = await parseGtfs(FIXTURE, JUNE_1_2026);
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
  const { stops } = await parseGtfs(FIXTURE, JUNE_1_2026);
  const byId = Object.fromEntries(stops.map((s) => [s._id, s]));
  assert.deepEqual(byId.SB.lines, ["1", "N1"]);
  assert.deepEqual(byId.SB.modes, ["BOAT", "TRAM"]);
  assert.deepEqual(byId.SA.location.coordinates, [-1.55, 47.21]);
});

test("referenceDates picks the next Tuesday, Saturday and Sunday", () => {
  const ref = referenceDates(Date.UTC(2026, 0, 1), Date.UTC(2026, 11, 31), Date.UTC(2026, 11, 13)); // a Sunday
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  assert.equal(iso(ref.sunday), "2026-12-13");
  assert.equal(iso(ref.weekday), "2026-12-15");
  assert.equal(iso(ref.saturday), "2026-12-19");
});

test("parseCsvLine handles quotes and commas inside quotes", () => {
  assert.deepEqual(parseCsvLine('"a,b",c,"say ""hi"""'), ["a,b", "c", 'say "hi"']);
  assert.deepEqual(parseCsvLine("x,,z"), ["x", "", "z"]);
  assert.equal(toSeconds("25:10:00"), 25 * 3600 + 600);
});

test("parseBiclooFares keeps the pay-as-you-go tiers", () => {
  const usage = "Coût d'usage de la formule sur mesure";
  const fares = parseBiclooFares([
    { type_de_tarif: usage, libelle_tarif: "usage de 30 à 60mn", montant: "1.25" },
    { type_de_tarif: usage, libelle_tarif: "usage de 0 à 30 min", montant: "0.75" },
    { type_de_tarif: usage, libelle_tarif: "au dessus de 90 min par demi-heure supplémentaire", montant: "2" },
    { type_de_tarif: "Coût d'accès du Ticket", libelle_tarif: "3 jours", montant: "5" },
  ]);
  assert.deepEqual(fares.tiers, [{ up_to_min: 30, eur: 0.75 }, { up_to_min: 60, eur: 1.25 }]);
  assert.equal(fares.extra_per_30_min_eur, 2);
});

test("SNCF local times convert with the right Paris offset", () => {
  assert.equal(navitiaToIso("20261214T083000"), "2026-12-14T08:30:00+01:00"); // winter
  assert.equal(navitiaToIso("20260714T083000"), "2026-07-14T08:30:00+02:00"); // summer
  assert.equal(toNavitia(new Date("2026-12-14T07:30:00Z")), "20261214T083000");
});
