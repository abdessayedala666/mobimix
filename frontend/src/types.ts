export type Mode = "WALK" | "BIKE" | "BIKESHARE" | "BUS" | "TRAM" | "BOAT" | "CARPOOL";
export type Priority = "BALANCED" | "FASTEST" | "CHEAPEST" | "GREENEST" | "COMFORTABLE";

export const ALL_MODES: Mode[] = ["WALK", "BIKE", "BIKESHARE", "BUS", "TRAM", "BOAT", "CARPOOL"];
export const PRIORITIES: Priority[] = ["BALANCED", "FASTEST", "CHEAPEST", "GREENEST", "COMFORTABLE"];

export interface Point {
  label?: string | null;
  lat: number;
  lon: number;
}

export interface Place {
  name: string;
  lat: number;
  lon: number;
}

export interface LineInfo {
  name: string;
  color: string;
  text_color: string;
  headsign?: string | null;
  stops?: number | null;
}

export interface Segment {
  mode: Mode;
  start: Place;
  end: Place;
  departure: string;
  arrival: string;
  duration_min: number;
  wait_min: number;
  distance_m: number;
  line?: LineInfo | null;
  cost_eur: number;
  co2_g: number;
  source: string;
  note?: string | null;
}

export interface Summary {
  duration_min: number;
  cost_eur: number;
  co2_g: number;
  transfers: number;
  walk_m: number;
  bike_m: number;
  wait_min: number;
  comfort: number;
  departure: string;
  arrival: string;
  modes: Mode[];
}

export interface Journey {
  id: string;
  title: string;
  badges: string[];
  score: number;
  summary: Summary;
  segments: Segment[];
  notes: string[];
}

export interface SearchResponse {
  search_id: string;
  created_at: string;
  origin: Point;
  destination: Point;
  departure_time: string;
  preferences: { priority: Priority; allowed_modes: Mode[]; max_walk_m: number; has_own_bike: boolean };
  journeys: Journey[];
  warnings: string[];
}

export interface GeocodeResult {
  label: string;
  lat: number;
  lon: number;
  city: string;
  kind: string;
}

export interface Preferences {
  priority: Priority;
  allowedModes: Mode[];
  maxWalkMeters: number;
  hasOwnBike: boolean;
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
  preferences: Preferences;
}

export interface SavedJourney {
  id: string;
  title: string;
  originLabel: string;
  destinationLabel: string;
  modes: Mode[];
  durationMin: number;
  costEur: number;
  co2Grams: number;
  transfers: number;
  journeyRef?: string | null;
  details?: string | null; // the full Journey as JSON
  createdAt: string;
}

export interface HistoryPlace {
  label: string;
  lat: number;
  lon: number;
}

/** One search in the user's history (User Service, or this device when logged out). */
export interface SearchEntry {
  id: string;
  origin: HistoryPlace;
  destination: HistoryPlace;
  priority: Priority;
  resultCount: number;
  bestTitle: string | null;
  bestDurationMin: number | null;
  details?: string | null; // the best Journey found, as JSON
  searchedAt: string;
}

export interface Scoring {
  priority_weights: Record<Priority, { time: number; cost: number; co2: number; comfort: number }>;
  score_formula: string;
  comfort_formula: string;
  co2_g_per_km: Record<string, number>;
  co2_source: string;
  fares_source: string;
}
