// Journeys stored by older versions only have a summary. Their steps are calculated again: same
// places, same date and time, same lines. Nothing is saved: the stored journey never changes.
import { geocode, searchJourneys } from "./api/journeys";
import { EXAMPLES } from "./examples";
import { loadHistory } from "./history";
import type { Journey, Mode, Point } from "./types";

export interface Rebuilt {
  journey: Journey;
  /** false when the same lines were not found: this is then the closest journey. */
  exact: boolean;
}

const MODE_OF_WORD: Record<string, Mode> = {
  Walk: "WALK", Bike: "BIKE", Voi: "BIKESHARE", Bicloo: "BIKESHARE", Bus: "BUS", Tram: "TRAM", Navibus: "BOAT", Carpool: "CARPOOL",
};

/** Exact position of a place from its name: home page examples, then the history, then a new lookup. */
export async function locate(label: string, token: string | null): Promise<Point> {
  const example = EXAMPLES.flatMap((e) => [e.from, e.to]).find((p) => p.label === label);
  if (example) return example;
  const history = await loadHistory(token).catch(() => []);
  const known = history.flatMap((e) => [e.origin, e.destination]).find((p) => p.label === label);
  if (known) return known;
  const found = (await geocode(label))[0];
  if (!found) throw new Error(`« ${label} » est introuvable. Cherchez ce lieu depuis la page Itinéraire.`);
  return { label: found.label, lat: found.lat, lon: found.lon };
}

/** "Bus 89 + Tram 2" -> the modes to search with. */
function modesOf(title: string): Mode[] {
  const modes = title.split(" + ").map((part) => MODE_OF_WORD[part.split(" ")[0]]);
  return [...new Set<Mode>(["WALK", ...modes.filter(Boolean)])];
}

export async function rebuild(origin: Point, destination: Point, title: string, minutes: number, at: string): Promise<Rebuilt | null> {
  const modes = modesOf(title);
  const wanted = title.replace(/Bicloo/g, "Voi");
  const daytime = new Date(at);
  daytime.setHours(14, 30, 0, 0); // the search may have been made at night for another time
  const others: Journey[] = [];
  for (const departure of [at, daytime.toISOString()]) {
    for (const maxWalkMeters of [1000, 2000, 3000]) {
      const prefs = { priority: "BALANCED" as const, allowedModes: modes, maxWalkMeters, hasOwnBike: modes.includes("BIKE") };
      const { journeys } = await searchJourneys(origin, destination, departure, prefs);
      const same = journeys.find((j) => j.title === wanted);
      if (same) return { journey: same, exact: true };
      others.push(...journeys);
    }
  }
  others.sort((a, b) => Math.abs(a.summary.duration_min - minutes) - Math.abs(b.summary.duration_min - minutes));
  return others[0] ? { journey: others[0], exact: false } : null;
}
