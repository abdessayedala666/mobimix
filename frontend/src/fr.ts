// The app is in French, the APIs are in English (documentation, Insomnia, stored journeys).
// Everything the services send is translated here, just before it is displayed.

const WORDS: Record<string, string> = { Walk: "Marche", Bike: "Vélo", Bicloo: "Bicloo", Carpool: "Covoiturage" };

/** "Bike + Tram 3" -> "Vélo + Tram 3" */
export const frTitle = (title: string) =>
  title
    .split(" + ")
    .map((part) => part.replace(/^\S+/, (word) => WORDS[word] ?? word))
    .join(" + ");

/** Names built by the planner: "Station near Commerce" -> "Station près de Commerce" */
export const frPlace = (name: string) =>
  name
    .replace(/^(?:Station|Voi ·) near /, "Station près de ")
    .replace(/^Bike park · /, "Parking à vélos · ")
    .replace(/^Carpool area · /, "Aire de covoiturage · ")
    .replace(/^Start$/, "Départ")
    .replace(/^Destination$/, "Arrivée");

/** Kind of place returned by the IGN address search (the others are already in French). */
const KINDS: Record<string, string> = { street: "rue", housenumber: "adresse", locality: "lieu-dit", municipality: "commune" };
export const frKind = (kind: string) => KINDS[kind] ?? kind;

type Rule = [RegExp, string | ((...found: string[]) => string)];

const RULES: Rule[] = [
  // notes on a journey
  [/^Waiting time estimated from the timetable frequency$/, "Attente moyenne, calculée d'après la fréquence des passages"],
  [/^(\d+) bikes? at this station right now$/, (_, n) => `${n} vélo${Number(n) > 1 ? "s" : ""} dans cette station en ce moment`],
  [/^Availability not guaranteed for a later departure$/, "Disponibilité non garantie pour un départ plus tard"],
  [/^Pickup at your start point/, "Prise en charge au point de départ (pas d'aire de covoiturage à proximité)"],
  [/^Estimate: no public real-time carpool offers.*Cost = ([\d.]+)/, (_, eur) => `Estimation : il n'existe pas d'offres de covoiturage publiques en temps réel. Prix compté : ${eur.replace(".", ",")} €/km.`],
  [/^Estimated walk/, "Marche estimée (les pontons sont mal reliés aux chemins piétons de l'IGN)"],
  // warnings of a search
  [/^Public transport data is not available yet/, "Les horaires de bus et de tram ne sont pas encore prêts. Réessayez dans une minute."],
  [/^Live fare data unavailable/, "Tarifs en ligne indisponibles : nous utilisons les derniers tarifs connus."],
  [/^ADEME CO2 factors unavailable/, "Données CO₂ de l'ADEME indisponibles : nous utilisons les dernières valeurs connues."],
  [/^No bus\/tram\/boat stop within walking distance/, "Aucun bus, tram ou Navibus accessible à pied à cette heure."],
  [/^No journey found with these preferences/, "Aucun trajet trouvé. Autorisez plus de modes ou une marche plus longue."],
  [/^Voi: no station is renting/, "Voi : aucune station ne loue de vélo en ce moment."],
  [/^Voi: no bike or parking spot/, "Voi : pas de vélo ou d'emplacement libre près du départ ou de l'arrivée."],
  [/^Voi data unavailable/, "Voi : données indisponibles pour le moment."],
  [/^Street routing \(IGN\) partly unavailable/, "Calcul des chemins (IGN) en partie indisponible : certains temps sont des estimations."],
  // errors
  [/^Origin and destination are the same place$/, "Le départ et l'arrivée sont au même endroit."],
  [/greater than or equal to|less than or equal to/, "Ce lieu est en dehors de la zone couverte (Loire-Atlantique)."],
  [/^Invalid email or password$/, "E-mail ou mot de passe incorrect."],
  [/^Invalid email address$/, "Cette adresse e-mail n'est pas valide."],
  [/^Password must be at least (\d+)/, (_, n) => `Le mot de passe doit contenir au moins ${n} caractères.`],
  [/^An account already exists/, "Un compte existe déjà avec cet e-mail."],
  [/^Login required$/, "Connectez-vous pour continuer."],
  [/^Account not found$/, "Compte introuvable."],
  [/^You can save at most (\d+)/, (_, n) => `Vous pouvez enregistrer ${n} trajets au maximum.`],
  [/^Saved journey not found$/, "Ce trajet enregistré n'existe plus."],
  [/^Search not found$/, "Cette recherche n'existe plus."],
  [/unavailable/, "Ce service est indisponible pour le moment. Réessayez dans un instant."],
];

/** A note or a warning. Unknown sentences are returned unchanged. */
export function frMessage(text: string): string {
  for (const [pattern, fr] of RULES) {
    const found = text.match(pattern);
    if (found) return typeof fr === "string" ? fr : fr(...found);
  }
  return text;
}

/** An error: an unknown technical message is replaced by a general one. */
export function frError(text: string): string {
  const fr = frMessage(text);
  return fr === text ? "Une erreur est survenue. Réessayez dans un instant." : fr;
}
