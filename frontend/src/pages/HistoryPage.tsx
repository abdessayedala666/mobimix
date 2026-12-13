// Every search the user made: from the account when logged in, otherwise from this device.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { HistoryTable } from "../components/HistoryTable";
import { clearHistory, loadHistory, removeFromHistory } from "../history";
import type { SearchEntry } from "../types";

export function HistoryPage() {
  const { token, user, ready } = useAuth();
  const navigate = useNavigate();
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    loadHistory(token)
      .then(setEntries)
      .catch((e: Error) => {
        setError(e.message);
        setEntries([]);
      });
  }, [token, ready]);

  async function remove(entry: SearchEntry) {
    try {
      await removeFromHistory(token, entry.id);
      setEntries((list) => list?.filter((e) => e.id !== entry.id) ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function clear() {
    if (!window.confirm("Delete your whole search history?")) return;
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
          <h1>History</h1>
          <p>
            {user
              ? "Your last searches (up to 50), saved to your account."
              : "Searches made on this device. Log in to keep your history on every device."}
          </p>
        </div>
        {entries && entries.length > 0 && (
          <button className="ghost-button" onClick={clear}>
            Clear history
          </button>
        )}
      </header>

      {error && <p className="form-error">{error}</p>}
      {entries === null ? (
        <p className="loading">Loading…</p>
      ) : entries.length === 0 ? (
        <p className="empty">
          No searches yet. <Link to="/">Plan a journey</Link>.
        </p>
      ) : (
        <HistoryTable
          entries={entries}
          onRepeat={(e) => navigate("/", { state: { rerun: { origin: e.origin, destination: e.destination } } })}
          onDelete={remove}
        />
      )}
    </div>
  );
}
