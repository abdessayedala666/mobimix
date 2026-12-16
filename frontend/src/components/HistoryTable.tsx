// Table of past searches, used for "Recent searches" on the home page and on the History page.
import { PRIORITY_META, duration, when } from "../format";
import { frTitle } from "../fr";
import type { SearchEntry } from "../types";

interface Props {
  entries: SearchEntry[];
  onRepeat: (entry: SearchEntry) => void;
  onOpen: (entry: SearchEntry) => void;
  onDelete?: (entry: SearchEntry) => void;
  busy?: boolean;
}

export function HistoryTable({ entries, onRepeat, onOpen, onDelete, busy }: Props) {
  return (
    <table className="history-table">
      <thead>
        <tr>
          <th>Trajet</th>
          <th className="col-best">Meilleur résultat</th>
          <th className="col-prefer">Priorité</th>
          <th>Date</th>
          <th aria-label="Actions" />
        </tr>
      </thead>
      <tbody>
        {entries.map((e) => (
          <tr key={e.id} className="is-clickable" onClick={() => onOpen(e)}>
            <td>
              <button className="history-table__route" title="Voir les étapes">
                {e.origin.label} <span className="muted">→</span> {e.destination.label}
              </button>
            </td>
            <td className="col-best">
              {e.bestTitle ? (
                <>
                  {frTitle(e.bestTitle)}
                  {e.bestDurationMin != null && <span className="muted"> · {duration(e.bestDurationMin)}</span>}
                </>
              ) : (
                <span className="muted">Aucun trajet trouvé</span>
              )}
            </td>
            <td className="col-prefer">{PRIORITY_META[e.priority]?.label ?? e.priority}</td>
            <td className="history-table__when">{when(e.searchedAt)}</td>
            <td className="history-table__actions" onClick={(event) => event.stopPropagation()}>
              <button className="pill" onClick={() => onRepeat(e)} disabled={busy}>
                Rechercher à nouveau
              </button>
              {onDelete && (
                <button className="link-button" onClick={() => onDelete(e)}>
                  Supprimer
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
