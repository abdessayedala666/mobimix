import { useCallback, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { recallSearch } from "../api/journeys";
import { saveJourney } from "../api/users";
import { useAuth } from "../auth/AuthContext";
import { JourneyDrawer } from "../components/JourneyDrawer";
import { LineBadge } from "../components/ModeIcon";
import { BADGES, MODE_META, PRIORITY_META, co2, date, distance, duration, euros, time } from "../format";
import { frMessage, frPlace, frTitle } from "../fr";
import type { Journey, SearchResponse } from "../types";

type Sort = "score" | "duration" | "cost" | "co2";
const SORTS: { key: Sort; label: string }[] = [
  { key: "score", label: "Pour vous" },
  { key: "duration", label: "Rapide" },
  { key: "cost", label: "Moins cher" },
  { key: "co2", label: "Écologique" },
];
const PUBLIC = new Set(["BUS", "TRAM", "BOAT"]);

function sortJourneys(journeys: Journey[], sort: Sort): Journey[] {
  const value = (j: Journey) =>
    sort === "score" ? -j.score : sort === "duration" ? j.summary.duration_min : sort === "cost" ? j.summary.cost_eur : j.summary.co2_g;
  return [...journeys].sort((a, b) => value(a) - value(b) || a.summary.duration_min - b.summary.duration_min);
}

/** One line telling where the journey really starts: "6 min à pied, puis Tram 1 à l'arrêt Gare Sud, 14:05". */
function boarding(j: Journey): string {
  const i = j.segments.findIndex((s) => s.mode !== "WALK");
  if (i < 0) return `${distance(j.summary.walk_m)} à pied`;
  const s = j.segments[i];
  const walk = j.segments.slice(0, i).reduce((t, w) => t + w.duration_min, 0);
  const what = `${MODE_META[s.mode].label}${s.line && PUBLIC.has(s.mode) ? " " + s.line.name : ""}`;
  const lead = walk > 0 ? `${walk} min à pied, puis ` : "";
  const text = PUBLIC.has(s.mode) ? `${lead}${what} à l'arrêt ${s.start.name}, ${time(s.departure)}` : `${lead}${what} · ${frPlace(s.start.name)}`;
  const changes = j.summary.transfers;
  return changes > 0 ? `${text} · ${changes} changement${changes > 1 ? "s" : ""}` : text;
}

export function ResultsPage() {
  const { searchId } = useParams();
  const { token, user } = useAuth();
  const search = useMemo<SearchResponse | null>(() => (searchId ? recallSearch(searchId) : null), [searchId]);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("score");
  const [openId, setOpenId] = useState<string | null>(null);
  const [saved, setSaved] = useState<Record<string, "saving" | "saved" | "login">>({});
  const close = useCallback(() => setOpenId(null), []);

  const journeys = useMemo(() => (search ? sortJourneys(search.journeys, sort) : []), [search, sort]);
  const open = journeys.find((j) => j.id === openId);

  async function save(j: Journey) {
    if (!token || !user || !search) {
      setSaved((s) => ({ ...s, [j.id]: "login" }));
      return;
    }
    setSaved((s) => ({ ...s, [j.id]: "saving" }));
    try {
      await saveJourney(token, {
        title: j.title,
        originLabel: search.origin.label ?? "Start",
        destinationLabel: search.destination.label ?? "Destination",
        modes: j.summary.modes,
        durationMin: j.summary.duration_min,
        costEur: j.summary.cost_eur,
        co2Grams: j.summary.co2_g,
        transfers: j.summary.transfers,
        journeyRef: j.id,
        details: JSON.stringify(j),
      });
      setSaved((s) => ({ ...s, [j.id]: "saved" }));
    } catch (e) {
      setError((e as Error).message);
      setSaved(({ [j.id]: _, ...rest }) => rest);
    }
  }

  if (!search) {
    return (
      <div className="narrow empty">
        <p>Cette recherche n'est plus disponible. Les résultats sont gardés seulement dans l'onglet de la recherche.</p>
        <Link to="/" className="primary-button">
          Nouvelle recherche
        </Link>
      </div>
    );
  }

  return (
    <div className="narrow">
      <header className="results-head">
        <Link to="/" className="pill pill--plain">
          ← Modifier
        </Link>
        <div>
          <h1>
            {search.origin.label} → {search.destination.label}
          </h1>
          <p className="muted">
            {date(search.departure_time)}, à partir de {time(search.departure_time)} · {PRIORITY_META[search.preferences.priority].label}
          </p>
        </div>
      </header>

      {search.warnings.length > 0 && (
        <ul className="notice">
          {search.warnings.map((w) => (
            <li key={w}>{frMessage(w)}</li>
          ))}
        </ul>
      )}
      {error && <p className="form-error">{error}</p>}

      <div className="pills sortbar" role="tablist">
        {SORTS.map((s) => (
          <button key={s.key} role="tab" aria-selected={sort === s.key} className={sort === s.key ? "pill is-on" : "pill"} onClick={() => setSort(s.key)}>
            {s.label}
          </button>
        ))}
        <span className="muted sortbar__count">{journeys.length} trajet{journeys.length > 1 ? "s" : ""}</span>
      </div>

      {journeys.length === 0 ? (
        <p className="empty">Aucun trajet trouvé. Autorisez plus de modes dans les options de recherche.</p>
      ) : (
        <ul className="result-list">
          {journeys.map((j) => {
            const legs = j.segments.filter((s) => s.mode !== "WALK");
            const shown = legs.length ? legs : j.segments.slice(0, 1);
            const badge = j.badges[0] ? BADGES[j.badges[0]] : null;
            return (
              <li key={j.id}>
                <button className="result" onClick={() => setOpenId(j.id)}>
                  <span className="result__chain">
                    {shown.map((s, i) => (
                      <span key={i} className="result__leg">
                        {i > 0 && <span className="result__sep">›</span>}
                        <LineBadge segment={s} />
                      </span>
                    ))}
                  </span>
                  <span className="result__main">
                    <span className="result__title">
                      {frTitle(j.title)}
                      {badge && (
                        <span className="badge" style={{ color: badge.color }}>
                          {badge.label}
                        </span>
                      )}
                    </span>
                    <span className="result__from">{boarding(j)}</span>
                  </span>
                  <span className="result__num">
                    <strong>{duration(j.summary.duration_min)}</strong>
                    <span>
                      {time(j.summary.departure)}–{time(j.summary.arrival)}
                    </span>
                  </span>
                  <span className="result__num">
                    <strong>{euros(j.summary.cost_eur)}</strong>
                    <span>{co2(j.summary.co2_g)} CO₂</span>
                  </span>
                  <span className="result__chev" aria-hidden>
                    ›
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {open && (
        <JourneyDrawer
          journey={open}
          from={search.origin.label ?? "Départ"}
          to={search.destination.label ?? "Arrivée"}
          footer={
            <>
              <button className="primary-button" onClick={() => save(open)} disabled={saved[open.id] === "saving" || saved[open.id] === "saved"}>
                {saved[open.id] === "saved" ? "✓ Enregistré" : saved[open.id] === "saving" ? "Enregistrement…" : "Enregistrer ce trajet"}
              </button>
              {saved[open.id] === "login" && <span className="hint">Connectez-vous pour enregistrer un trajet.</span>}
            </>
          }
          onClose={close}
        />
      )}
    </div>
  );
}
