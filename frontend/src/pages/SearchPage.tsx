import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { rememberSearch, searchJourneys } from "../api/journeys";
import { useAuth } from "../auth/AuthContext";
import { HistoryTable } from "../components/HistoryTable";
import { LocationInput } from "../components/LocationInput";
import { ModeGlyph } from "../components/ModeIcon";
import { StoredJourney } from "../components/StoredJourney";
import { EXAMPLES } from "../examples";
import { MODE_META, PRIORITY_META, duration, when as formatWhen } from "../format";
import { addToHistory, loadHistory, recentRoutes } from "../history";
import { rebuild } from "../rebuild";
import { ALL_MODES, PRIORITIES, type Mode, type Point, type Preferences, type SearchEntry } from "../types";

function localNow(): string {
  const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

export function SearchPage() {
  const { prefs, savePrefs, user, token, ready } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [origin, setOrigin] = useState<Point | null>(null);
  const [destination, setDestination] = useState<Point | null>(null);
  const [leave, setLeave] = useState<"now" | "at">("now");
  const [when, setWhen] = useState(localNow);
  // The search options are the user's preferences: remembered on the device, and in the account when logged in.
  const [draft, setDraft] = useState<Preferences>(prefs);
  const [showOptions, setShowOptions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<SearchEntry[]>([]);
  const [opened, setOpened] = useState<SearchEntry | null>(null);
  const closeStored = useCallback(() => setOpened(null), []);
  const rerunDone = useRef(false);

  useEffect(() => setDraft(prefs), [prefs]);

  // last three routes searched (account when logged in, otherwise this device)
  useEffect(() => {
    if (!ready) return;
    loadHistory(token, 15)
      .then((list) => setRecent(recentRoutes(list, 3)))
      .catch(() => setRecent([]));
  }, [token, ready]);

  // "Search again" from the History page arrives here with the two places
  useEffect(() => {
    const rerun = (location.state as { rerun?: { origin: Point; destination: Point } } | null)?.rerun;
    if (!rerun || !ready || rerunDone.current) return;
    rerunDone.current = true;
    repeat(rerun.origin, rerun.destination);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state, ready]);

  function repeat(from: Point, to: Point) {
    setOrigin(from);
    setDestination(to);
    submit(undefined, from, to);
  }

  function toggleMode(mode: Mode) {
    const on = draft.allowedModes.includes(mode);
    const next = on ? draft.allowedModes.filter((m) => m !== mode) : [...draft.allowedModes, mode];
    if (next.length) setDraft({ ...draft, allowedModes: ALL_MODES.filter((m) => next.includes(m)) });
  }

  async function submit(e?: FormEvent, from = origin, to = destination) {
    e?.preventDefault();
    if (!from || !to) {
      setError("Choisissez un départ et une arrivée dans les suggestions.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (JSON.stringify(draft) !== JSON.stringify(prefs)) await savePrefs(draft).catch(() => undefined);
      const departure = leave === "at" ? new Date(when).toISOString() : null;
      const result = await searchJourneys(from, to, departure, draft);
      rememberSearch(result);
      await addToHistory(token, result).catch(() => undefined); // a history failure never blocks the search
      navigate(`/results/${result.search_id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="home">
      <h1>Où voulez-vous aller ?</h1>
      <p className="lede">Tram, bus, Navibus, vélo et covoiturage à Nantes, comparés selon le temps, le prix et le CO₂.</p>

      <form className="searchbar" onSubmit={submit}>
        <LocationInput label="Départ" value={origin} onChange={setOrigin} placeholder="Adresse, arrêt ou lieu" />
        <button
          type="button"
          className="swap"
          aria-label="Inverser le départ et l'arrivée"
          title="Inverser"
          onClick={() => {
            setOrigin(destination);
            setDestination(origin);
          }}
        >
          ⇄
        </button>
        <LocationInput label="Arrivée" value={destination} onChange={setDestination} placeholder="Adresse, arrêt ou lieu" />
        <button className="searchbar__go" disabled={busy}>
          {busy ? "Recherche…" : "Rechercher"}
        </button>
      </form>

      <div className="controls">
        <div className="segmented" role="radiogroup" aria-label="Départ">
          <button type="button" className={leave === "now" ? "is-on" : ""} onClick={() => setLeave("now")}>
            Partir maintenant
          </button>
          <button type="button" className={leave === "at" ? "is-on" : ""} onClick={() => setLeave("at")}>
            Partir à
          </button>
        </div>
        {leave === "at" && (
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} aria-label="Heure de départ" />
        )}
        <div className="pills" role="radiogroup" aria-label="Priorité">
          {PRIORITIES.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={draft.priority === p}
              className={draft.priority === p ? "pill is-on" : "pill"}
              onClick={() => setDraft({ ...draft, priority: p })}
              title={PRIORITY_META[p].hint}
            >
              {PRIORITY_META[p].label}
            </button>
          ))}
        </div>
        <button type="button" className={showOptions ? "pill pill--plain is-open" : "pill pill--plain"} onClick={() => setShowOptions(!showOptions)}>
          Options {showOptions ? "▴" : "▾"}
        </button>
      </div>

      {showOptions && (
        <div className="options-panel">
          <div className="options-row">
            <span className="options-label">Modes</span>
            <div className="pills">
              {ALL_MODES.map((m) => {
                const on = draft.allowedModes.includes(m);
                return (
                  <button key={m} type="button" className={on ? "pill pill--mode is-on" : "pill pill--mode"} onClick={() => toggleMode(m)} aria-pressed={on}>
                    <ModeGlyph mode={m} size={16} color={on ? MODE_META[m].color : "#a3a8b0"} />
                    {MODE_META[m].label}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="options-row">
            <span className="options-label">Marche max.</span>
            <input
              type="range"
              min={200}
              max={3000}
              step={100}
              value={draft.maxWalkMeters}
              onChange={(e) => setDraft({ ...draft, maxWalkMeters: Number(e.target.value) })}
            />
            <span className="options-value">{draft.maxWalkMeters} m</span>
          </label>
          <label className="options-row toggle">
            <span className="options-label">Mon vélo</span>
            <input type="checkbox" checked={draft.hasOwnBike} onChange={(e) => setDraft({ ...draft, hasOwnBike: e.target.checked })} />
            <span className="toggle__track" aria-hidden />
            <span className="muted">{draft.hasOwnBike ? "J'ai mon vélo avec moi" : "Pas de vélo : vélos Voi seulement"}</span>
          </label>
          <p className="hint">{user ? "Enregistré dans votre compte à chaque recherche." : "Gardé sur cet appareil."}</p>
        </div>
      )}

      {error && <p className="form-error center">{error}</p>}

      <div className="examples">
        <span>Essayer</span>
        {EXAMPLES.map((r) => (
          <button
            key={r.hint}
            className="pill pill--plain"
            disabled={busy}
            onClick={() => repeat(r.from, r.to)}
          >
            {r.hint}
          </button>
        ))}
      </div>

      {recent.length > 0 && (
        <section className="recent">
          <div className="recent__head">
            <h2>Recherches récentes</h2>
            <Link to="/history" className="link-button">
              Tout voir
            </Link>
          </div>
          <HistoryTable
            entries={recent}
            onRepeat={(e) => repeat(e.origin, e.destination)}
            onOpen={setOpened}
            busy={busy}
          />
        </section>
      )}
      {opened && (
        <StoredJourney
          details={opened.details}
          from={opened.origin.label}
          to={opened.destination.label}
          title={opened.bestTitle ?? "Aucun trajet trouvé"}
          facts={[
            ["Durée", opened.bestDurationMin != null ? duration(opened.bestDurationMin) : "—"],
            ["Trajets trouvés", String(opened.resultCount)],
            ["Recherché", formatWhen(opened.searchedAt)],
          ]}
          onRebuild={async () =>
            opened.bestTitle ? rebuild(opened.origin, opened.destination, opened.bestTitle, opened.bestDurationMin ?? 0, opened.searchedAt) : null
          }
          onSearchAgain={() => {
            setOpened(null);
            repeat(opened.origin, opened.destination);
          }}
          onClose={closeStored}
        />
      )}
    </div>
  );
}
