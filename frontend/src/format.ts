// Small display helpers shared by the components.
import type { Mode } from "./types";

export const MODE_META: Record<Mode, { label: string; color: string }> = {
  WALK: { label: "Walk", color: "#8a8f98" },
  BIKE: { label: "Bike", color: "#c8553d" },
  BICLOO: { label: "Bicloo", color: "#d98a3a" },
  BUS: { label: "Bus", color: "#4b6584" },
  TRAM: { label: "Tram", color: "#007a45" },
  BOAT: { label: "Navibus", color: "#2aaab6" },
  TRAIN: { label: "Train", color: "#6b4c7a" },
  CARPOOL: { label: "Carpool", color: "#a8862b" },
};

export const BADGES: Record<string, { label: string; color: string }> = {
  BEST_BALANCE: { label: "Best balance", color: "#1d2433" },
  FASTEST: { label: "Fastest", color: "#c8553d" },
  CHEAPEST: { label: "Cheapest", color: "#a8862b" },
  GREENEST: { label: "Greenest", color: "#2f7d4f" },
  MOST_COMFORTABLE: { label: "Most comfortable", color: "#4b6584" },
  FEWEST_TRANSFERS: { label: "Fewest changes", color: "#6b4c7a" },
};

export const PRIORITY_META = {
  BALANCED: { label: "Balanced", hint: "A bit of everything" },
  FASTEST: { label: "Fastest", hint: "Time matters most" },
  CHEAPEST: { label: "Cheapest", hint: "Keep the euros" },
  GREENEST: { label: "Greenest", hint: "Lowest CO₂" },
  COMFORTABLE: { label: "Comfortable", hint: "Fewer changes, less effort" },
} as const;

export const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

export const date = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Paris" });

export function duration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

export const euros = (v: number) => (v === 0 ? "Free" : `${v.toFixed(2).replace(".", ",")} €`);

export function distance(m: number): string {
  return m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`;
}

export function co2(g: number): string {
  return g < 1000 ? `${g} g` : `${(g / 1000).toFixed(1).replace(".", ",")} kg`;
}

export const SOURCE_LABEL: Record<string, string> = {
  gtfs: "Naolib timetable",
  ign: "IGN route",
  sncf: "SNCF live",
  estimate: "estimate",
};

/** "Today, 08:30", "Yesterday, 18:02" or "13 Dec, 08:30". */
export function when(iso: string): string {
  const d = new Date(iso);
  const hour = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  if (days === 0) return `Today, ${hour}`;
  if (days === 1) return `Yesterday, ${hour}`;
  return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${hour}`;
}
