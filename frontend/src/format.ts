// Small display helpers shared by the components.
import type { Mode } from "./types";

export const MODE_META: Record<Mode, { label: string; color: string }> = {
  WALK: { label: "Marche", color: "#8a8f98" },
  BIKE: { label: "Vélo", color: "#c8553d" },
  BIKESHARE: { label: "Voi", color: "#d98a3a" },
  BUS: { label: "Bus", color: "#4b6584" },
  TRAM: { label: "Tram", color: "#007a45" },
  BOAT: { label: "Navibus", color: "#2aaab6" },
  CARPOOL: { label: "Covoiturage", color: "#a8862b" },
};

export const BADGES: Record<string, { label: string; color: string }> = {
  BEST_BALANCE: { label: "Meilleur équilibre", color: "#1d2433" },
  FASTEST: { label: "Le plus rapide", color: "#c8553d" },
  CHEAPEST: { label: "Le moins cher", color: "#a8862b" },
  GREENEST: { label: "Le plus écologique", color: "#2f7d4f" },
  MOST_COMFORTABLE: { label: "Le plus confortable", color: "#4b6584" },
  FEWEST_TRANSFERS: { label: "Le moins de changements", color: "#6b4c7a" },
};

export const PRIORITY_META = {
  BALANCED: { label: "Équilibré", hint: "Un peu de tout" },
  FASTEST: { label: "Rapide", hint: "Le temps avant tout" },
  CHEAPEST: { label: "Économique", hint: "Le prix avant tout" },
  GREENEST: { label: "Écologique", hint: "Le moins de CO₂" },
  COMFORTABLE: { label: "Confortable", hint: "Moins de changements, moins d'effort" },
} as const;

export const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

export const date = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Paris" });

export function duration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

export const euros = (v: number) => (v === 0 ? "Gratuit" : `${v.toFixed(2).replace(".", ",")} €`);

export function distance(m: number): string {
  return m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`;
}

export function co2(g: number): string {
  return g < 1000 ? `${g} g` : `${(g / 1000).toFixed(1).replace(".", ",")} kg`;
}

export const SOURCE_LABEL: Record<string, string> = {
  gtfs: "Horaires Naolib",
  ign: "Chemin IGN",
  estimate: "estimation",
};

/** "Aujourd'hui, 08:30", "Hier, 18:02" ou "13 déc., 08:30". */
export function when(iso: string): string {
  const d = new Date(iso);
  const hour = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  if (days === 0) return `Aujourd'hui, ${hour}`;
  if (days === 1) return `Hier, ${hour}`;
  return `${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}, ${hour}`;
}
