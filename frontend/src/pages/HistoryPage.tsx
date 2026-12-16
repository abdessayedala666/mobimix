// Every search the user made: from the account when logged in, otherwise from this device.
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { HistoryTable } from "../components/HistoryTable";
import { StoredJourney } from "../components/StoredJourney";
import { clearHistory, loadHistory, removeFromHistory } from "../history";
import { duration, when } from "../format";
import { rebuild } from "../rebuild";
import type { SearchEntry } from "../types";

export function HistoryPage() {
  const { token, user, ready } = useAuth();
  const navigate = useNavigate();
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<SearchEntry | null>(null);
  const close = useCallback(() => setOpened(null), []);

  useEffect(() => {
    if (!ready) return;
    loadHistory(token)
      .then(setEntries)
      .catch((e: Error) => {
        setError(e.message);
        setEntries([]);
      });
  }, [token, ready]);

  const repeat = (e: SearchEntry) => navigate("/", { state: { rerun: { origin: e.origin, destination: e.destination } } });

  async function remove(entry: SearchEntry) {
    try {
      await removeFromHistory(token, entry.id);
      setEntries((list) => list?.filter((e) => e.id !== entry.id) ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function clear() {
    if (!window.confirm("Supprimer tout votre historique ?")) return;
    try {
      await clearHistory(token);
      setEntries([]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="narrow">
      <header className="page-head page-head--row">
        <div>
          <h1>Historique</h1>
          <p>
            {user
              ? "Vos 50 dernières recherches, enregistrées dans votre compte."
              : "Recherches faites sur cet appareil. Connectez-vous pour les retrouver partout."}
          </p>
        </div>
        {entries && entries.length > 0 && (
          <button className="ghost-button" onClick={clear}>
            Effacer l'historique
          </button>
        )}
      </header>

      {error && <p className="form-error">{error}</p>}
      {entries === null ? (
        <p className="loading">Chargement…</p>
      ) : entries.length === 0 ? (
        <p className="empty">
          Aucune recherche pour le moment. <Link to="/">Chercher un itinéraire</Link>.
        </p>
      ) : (
        <HistoryTable
          entries={entries}
          onRepeat={repeat}
          onOpen={setOpened}
          onDelete={remove}
        />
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
            ["Recherché", when(opened.searchedAt)],
          ]}
          onRebuild={async () =>
            opened.bestTitle ? rebuild(opened.origin, opened.destination, opened.bestTitle, opened.bestDurationMin ?? 0, opened.searchedAt) : null
          }
          onSearchAgain={() => repeat(opened)}
          onClose={close}
        />
      )}
    </div>
  );
}
