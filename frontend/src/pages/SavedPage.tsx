// Journeys the user saved (User Service, GraphQL).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { deleteSavedJourney, savedJourneys } from "../api/users";
import { useAuth } from "../auth/AuthContext";
import { ModeGlyph } from "../components/ModeIcon";
import { MODE_META, co2, duration, euros } from "../format";
import type { SavedJourney } from "../types";

export function SavedPage() {
  const { token, user, ready } = useAuth();
  const [items, setItems] = useState<SavedJourney[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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
          <h1>Saved journeys</h1>
          <p>Log in to keep the journeys you like.</p>
        </header>
        <Link to="/account" className="primary-button">
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="narrow">
      <header className="page-head">
        <h1>Saved journeys</h1>
      </header>
      {error && <p className="form-error">{error}</p>}
      {items === null ? (
        <p className="loading">Loading…</p>
      ) : items.length === 0 ? (
        <p className="empty">
          Nothing saved yet. <Link to="/">Plan a journey</Link> and press “Save”.
        </p>
      ) : (
        <ul className="saved-list">
          {items.map((j) => (
            <li key={j.id} className="saved-item">
              <div className="saved-item__modes">
                {j.modes.map((m, i) => (
                  <ModeGlyph key={i} mode={m} size={18} color={MODE_META[m].color} />
                ))}
              </div>
              <div className="saved-item__main">
                <strong>
                  {j.originLabel} → {j.destinationLabel}
                </strong>
                <span>
                  {j.title} · {duration(j.durationMin)} · {euros(j.costEur)} · {co2(j.co2Grams)} CO₂
                </span>
              </div>
              <span className="saved-item__date">
                {new Date(j.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
              </span>
              <button className="link-button" onClick={() => remove(j.id)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
