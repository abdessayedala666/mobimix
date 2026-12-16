// Ready-made searches shown on the home page.
import type { Point } from "./types";

export const EXAMPLES: { hint: string; from: Point; to: Point }[] = [
  {
    hint: "Gare de Nantes → Trentemoult",
    from: { label: "Gare de Nantes", lat: 47.2177, lon: -1.5417 },
    to: { label: "Trentemoult, Rezé", lat: 47.1952, lon: -1.5791 },
  },
  {
    hint: "Orvault → Commerce",
    from: { label: "Orvault Bourg", lat: 47.2711, lon: -1.6225 },
    to: { label: "Place du Commerce, Nantes", lat: 47.2133, lon: -1.5583 },
  },
  {
    hint: "Château → Machines de l'île",
    from: { label: "Château des Ducs de Bretagne", lat: 47.216, lon: -1.5497 },
    to: { label: "Les Machines de l'île", lat: 47.2066, lon: -1.5642 },
  },
  {
    hint: "Commerce → Clisson",
    from: { label: "Place du Commerce, Nantes", lat: 47.2133, lon: -1.5583 },
    to: { label: "Clisson", lat: 47.0866, lon: -1.2826 },
  },
];
