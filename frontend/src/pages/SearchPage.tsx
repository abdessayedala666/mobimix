import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { rememberSearch, searchJourneys } from "../api/journeys";
import { useAuth } from "../auth/AuthContext";
import { HistoryTable } from "../components/HistoryTable";
import { LocationInput } from "../components/LocationInput";
import { ModeGlyph } from "../components/ModeIcon";
import { MODE_META, PRIORITY_META } from "../format";
import { addToHistory, loadHistory, recentRoutes } from "../history";
import { ALL_MODES, PRIORITIES, type Mode, type Point, type Preferences, type SearchEntry } from "../types";

const EXAMPLES: { hint: string; from: Point; to: Point }[] = [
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
      setError("Pick a start and a destination from the suggestions.");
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
      <h1>Where do you want to go?</h1>
      <p className="lede">Tram, bus, Navibus, bike, train and carpool across Nantes, compared on time, price and CO₂.</p>

      <form className="searchbar" onSubmit={submit}>
        <LocationInput label="From" value={origin} onChange={setOrigin} placeholder="Address, stop or place" />
        <button
          type="button"
          className="swap"
          aria-label="Swap start and destination"
          title="Swap"
          onClick={() => {
            setOrigin(destination);
            setDestination(origin);
          }}
        >
          ⇄
        </button>
        <LocationInput label="To" value={destination} onChange={setDestination} placeholder="Address, stop or place" />
        <button className="searchbar__go" disabled={busy}>
          {busy ? "Searching…" : "Search"}
        </button>
      </form>

      <div className="controls">
        <div className="segmented" role="radiogroup" aria-label="Departure">
          <button type="button" className={leave === "now" ? "is-on" : ""} onClick={() => setLeave("now")}>
            Leave now
          </button>
          <button type="button" className={leave === "at" ? "is-on" : ""} onClick={() => setLeave("at")}>
            Leave at
          </button>
        </div>
        {leave === "at" && (
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} aria-label="Departure time" />
        )}
        <div className="pills" role="radiogroup" aria-label="Prefer">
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
            <span className="options-label">Max walk</span>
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
            <span className="options-label">Own bike</span>
            <input type="checkbox" checked={draft.hasOwnBike} onChange={(e) => setDraft({ ...draft, hasOwnBike: e.target.checked })} />
            <span className="toggle__track" aria-hidden />
            <span className="muted">{draft.hasOwnBike ? "I have my bike with me" : "No bike: Bicloo only"}</span>
          </label>
          <p className="hint">{user ? "Saved to your account when you search." : "Remembered on this device."}</p>
        </div>
      )}

      {error && <p className="form-error center">{error}</p>}

      <div className="examples">
        <span>Try</span>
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
            <h2>Recent searches</h2>
            <Link to="/history" className="link-button">
              See all
            </Link>
          </div>
          <HistoryTable entries={recent} onRepeat={(e) => repeat(e.origin, e.destination)} busy={busy} />
        </section>
      )}
    </div>
  );
}
