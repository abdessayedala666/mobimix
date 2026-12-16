// Search history: kept in the user's account (User Service, GraphQL) when logged in,
// otherwise on this device (localStorage), the same way as the search options.
import * as users from "./api/users";
import type { Journey, SearchEntry, SearchResponse } from "./types";

const DEVICE_KEY = "mobimix.history";
const MAX = 50;

function readDevice(): SearchEntry[] {
  try {
    return JSON.parse(localStorage.getItem(DEVICE_KEY) ?? "[]") as SearchEntry[];
  } catch {
    return [];
  }
}

function writeDevice(list: SearchEntry[]): void {
  localStorage.setItem(DEVICE_KEY, JSON.stringify(list.slice(0, MAX)));
}

function summarize(result: SearchResponse): Omit<SearchEntry, "id" | "searchedAt"> {
  const best = result.journeys[0]; // journeys come sorted by score
  return {
    origin: { label: result.origin.label ?? "Start", lat: result.origin.lat, lon: result.origin.lon },
    destination: { label: result.destination.label ?? "Destination", lat: result.destination.lat, lon: result.destination.lon },
    priority: result.preferences.priority,
    resultCount: result.journeys.length,
    bestTitle: best?.title ?? null,
    bestDurationMin: best ? Math.round(best.summary.duration_min) : null,
    details: best ? JSON.stringify(best) : null,
  };
}

export async function addToHistory(token: string | null, result: SearchResponse): Promise<void> {
  const entry = summarize(result);
  if (token) {
    await users.recordSearch(token, entry);
    return;
  }
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  writeDevice([{ ...entry, id, searchedAt: new Date().toISOString() }, ...readDevice()]);
}

export async function loadHistory(token: string | null, limit?: number): Promise<SearchEntry[]> {
  if (token) return users.searchHistory(token, limit);
  const list = readDevice();
  return limit ? list.slice(0, limit) : list;
}

export async function removeFromHistory(token: string | null, id: string): Promise<void> {
  if (token) await users.deleteSearch(token, id);
  else writeDevice(readDevice().filter((e) => e.id !== id));
}

export async function clearHistory(token: string | null): Promise<void> {
  if (token) await users.clearSearchHistory(token);
  else localStorage.removeItem(DEVICE_KEY);
}

/** The stored journey with all its steps, or null when the entry is too old to have them. */
export function parseDetails(details?: string | null): Journey | null {
  if (!details) return null;
  try {
    const journey = JSON.parse(details) as Journey;
    return Array.isArray(journey.segments) && journey.segments.length ? journey : null;
  } catch {
    return null;
  }
}

/** The newest searches, one per route (same start and destination shown once). */
export function recentRoutes(list: SearchEntry[], count: number): SearchEntry[] {
  const seen = new Set<string>();
  return list
    .filter((e) => {
      const key = `${e.origin.label}→${e.destination.label}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, count);
}
