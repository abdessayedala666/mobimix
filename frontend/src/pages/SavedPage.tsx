// Journeys the user saved (User Service, GraphQL).
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { deleteSavedJourney, savedJourneys } from "../api/users";
import { useAuth } from "../auth/AuthContext";
import { ModeGlyph } from "../components/ModeIcon";
import { StoredJourney } from "../components/StoredJourney";
import { MODE_META, co2, duration, euros } from "../format";
import { frTitle } from "../fr";
import { parseDetails } from "../history";
import { locate, rebuild } from "../rebuild";
import type { Point, SavedJourney } from "../types";

export function SavedPage() {
  const { token, user, ready } = useAuth();
  const [items, setItems] = useState<SavedJourney[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<SavedJourney | null>(null);
  const close = useCallback(() => setOpened(null), []);
  const navigate = useNavigate();

  /** Start and end of a saved journey, with their positions. */
  async function places(j: SavedJourney): Promise<[Point, Point]> {
    const segments = parseDetails(j.details)?.segments;
    if (!segments) return Promise.all([locate(j.originLabel, token), locate(j.destinationLabel, token)]);
    const { start } = segments[0];
    const { end } = segments[segments.length - 1];
    return [
      { label: j.originLabel, lat: start.lat, lon: start.lon },
      { label: j.destinationLabel, lat: end.lat, lon: end.lon },
    ];
  }

  // A new search for the same places, leaving now. The saved journey stays as it is.
  async function searchAgain(j: SavedJourney) {
    const [origin, destination] = await places(j);
    navigate("/", { state: { rerun: { origin, destination } } });
  }

  useEffect(() => {
    if (token && user) savedJourneys(token).then(setItems).catch((e: Error) => setError(e.message));
  }, [token, user]);

  async function remove(id: string) {
    if (!token) return;
    try {
      await deleteSavedJourney(token, id);
      setItems((list) => list?.filter((j) => j.id !== id) ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (ready && !user) {
    return (
      <div className="narrow">
        <header className="page-head">
          <h1>Trajets enregistrés</h1>
          <p>Connectez-vous pour garder les trajets qui vous plaisent.</p>
        </header>
        <Link to="/account" className="primary-button">
          Se connecter
        </Link>
      </div>
    );
  }

  return (
    <div className="narrow">
      <header className="page-head">
        <h1>Trajets enregistrés</h1>
      </header>
      {error && <p className="form-error">{error}</p>}
      {items === null ? (
        <p className="loading">Chargement…</p>
      ) : items.length === 0 ? (
        <p className="empty">
          Aucun trajet enregistré. <Link to="/">Cherchez un itinéraire</Link>, puis appuyez sur « Enregistrer ce trajet ».
        </p>
      ) : (
        <ul className="saved-list">
          {items.map((j) => (
            <li key={j.id} className="saved-item is-clickable" onClick={() => setOpened(j)}>
              <div className="saved-item__modes">
                {j.modes.map((m, i) => (
                  <ModeGlyph key={i} mode={m} size={18} color={MODE_META[m].color} />
                ))}
              </div>
              <div className="saved-item__main">
                <button className="saved-item__open" title="Voir les étapes">
                  {j.originLabel} → {j.destinationLabel}
                </button>
                <span>
                  {frTitle(j.title)} · {duration(j.durationMin)} · {euros(j.costEur)} · {co2(j.co2Grams)} CO₂
                </span>
              </div>
              <span className="saved-item__date">
                {new Date(j.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
              </span>
              <button
                className="link-button"
                onClick={(event) => {
                  event.stopPropagation();
                  remove(j.id);
                }}
              >
                Supprimer
              </button>
            </li>
          ))}
        </ul>
      )}
      {opened && (
        <StoredJourney
          details={opened.details}
          from={opened.originLabel}
          to={opened.destinationLabel}
          title={opened.title}
          facts={[
            ["Durée", duration(opened.durationMin)],
            ["Prix", euros(opened.costEur)],
            ["CO₂", co2(opened.co2Grams)],
            ["Changements", String(opened.transfers)],
            ["Enregistré", new Date(opened.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })],
          ]}
          onRebuild={async () => rebuild(...(await places(opened)), opened.title, opened.durationMin, opened.createdAt)}
          onSearchAgain={() => searchAgain(opened)}
          onClose={close}
        />
      )}
    </div>
  );
}
