// REST calls to the Journey Service (proxied under /api/journeys by Vite or nginx).
import { frError } from "../fr";
import type { GeocodeResult, Point, Preferences, Scoring, SearchResponse } from "../types";

function errorMessage(body: unknown, status: number): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join(", ");
  if (detail && typeof detail === "object" && "message" in detail) return String(detail.message);
  return `The journey service answered with an error (${status}).`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error("Impossible de joindre le service. Vérifiez que l'application est lancée.");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(frError(errorMessage(body, response.status)));
  return body as T;
}

export async function geocode(query: string): Promise<GeocodeResult[]> {
  const data = await request<{ results: GeocodeResult[] }>(
    `/api/journeys/geocode?q=${encodeURIComponent(query)}&limit=6`,
  );
  return data.results;
}

export function searchJourneys(
  origin: Point,
  destination: Point,
  departureTime: string | null,
  prefs: Preferences,
): Promise<SearchResponse> {
  return request<SearchResponse>("/api/journeys/search", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      origin,
      destination,
      departure_time: departureTime,
      preferences: {
        priority: prefs.priority,
        allowed_modes: prefs.allowedModes,
        max_walk_m: prefs.maxWalkMeters,
        has_own_bike: prefs.hasOwnBike,
      },
    }),
  });
}

// The journey service does not store searches: the result is kept in this browser tab
// (sessionStorage), so the results page survives a refresh or the back button.
const searchKey = (id: string) => `mobimix.search.${id}`;

export function rememberSearch(result: SearchResponse): void {
  try {
    sessionStorage.setItem(searchKey(result.search_id), JSON.stringify(result));
  } catch {
    // storage full or disabled: the results page will simply ask for a new search
  }
}

export function recallSearch(id: string): SearchResponse | null {
  const raw = sessionStorage.getItem(searchKey(id));
  return raw ? (JSON.parse(raw) as SearchResponse) : null;
}

export const getScoring = () => request<Scoring>("/api/journeys/scoring");
