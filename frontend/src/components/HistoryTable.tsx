// Table of past searches, used for "Recent searches" on the home page and on the History page.
import { PRIORITY_META, duration, when } from "../format";
import type { SearchEntry } from "../types";

interface Props {
  entries: SearchEntry[];
  onRepeat: (entry: SearchEntry) => void;
  onDelete?: (entry: SearchEntry) => void;
  busy?: boolean;
}

export function HistoryTable({ entries, onRepeat, onDelete, busy }: Props) {
  return (
    <table className="history-table">
      <thead>
        <tr>
          <th>Route</th>
          <th className="col-best">Best result</th>
          <th className="col-prefer">Prefer</th>
          <th>When</th>
          <th aria-label="Actions" />
        </tr>
      </thead>
      <tbody>
        {entries.map((e) => (
          <tr key={e.id}>
            <td>
              <span className="history-table__route">
                {e.origin.label} <span className="muted">→</span> {e.destination.label}
              </span>
            </td>
            <td className="col-best">
              {e.bestTitle ? (
                <>
                  {e.bestTitle}
                  {e.bestDurationMin != null && <span className="muted"> · {duration(e.bestDurationMin)}</span>}
                </>
              ) : (
                <span className="muted">No journey found</span>
              )}
            </td>
            <td className="col-prefer">{PRIORITY_META[e.priority]?.label ?? e.priority}</td>
            <td className="history-table__when">{when(e.searchedAt)}</td>
            <td className="history-table__actions">
              <button className="pill" onClick={() => onRepeat(e)} disabled={busy}>
                Search again
              </button>
              {onDelete && (
                <button className="link-button" onClick={() => onDelete(e)}>
                  Remove
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
