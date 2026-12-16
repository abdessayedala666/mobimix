// A journey from the history or from the saved list, in the same panel as the results.
// "Search again" starts a new search: the stored journey is never changed.
import { useEffect, useRef, useState } from "react";
import { date, time } from "../format";
import { frTitle } from "../fr";
import { parseDetails } from "../history";
import type { Rebuilt } from "../rebuild";
import { Drawer } from "./Drawer";
import { JourneyDrawer } from "./JourneyDrawer";

interface Props {
  details?: string | null;
  from: string;
  to: string;
  /** Calculates the steps of a journey stored by an older version, which only kept the summary. */
  onRebuild: () => Promise<Rebuilt | null>;
  /** Shown while the steps are calculated, or if that is impossible. */
  title: string;
  facts: [label: string, value: string][];
  onSearchAgain: () => void | Promise<void>;
  onClose: () => void;
}

export function StoredJourney({ details, from, to, title, facts, onRebuild, onSearchAgain, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stored = parseDetails(details);
  const [rebuilt, setRebuilt] = useState<Rebuilt | null>(null);
  const [loading, setLoading] = useState(!stored);
  const rebuildOnce = useRef(onRebuild); // the parent passes a new function at each render

  useEffect(() => {
    if (stored) return;
    let cancelled = false;
    rebuildOnce
      .current()
      .then((r) => !cancelled && setRebuilt(r))
      .catch(() => undefined) // the summary stays visible
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function again() {
    setBusy(true);
    setError(null);
    try {
      await onSearchAgain();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const footer = (
    <>
      <button className="primary-button" onClick={again} disabled={busy}>
        {busy ? "Recherche…" : "Rechercher à nouveau"}
      </button>
      {error ? <span className="form-error">{error}</span> : <span className="hint">Pour les horaires et les prix actuels.</span>}
    </>
  );

  const journey = stored ?? rebuilt?.journey;
  if (journey) {
    const departure = `${date(journey.summary.departure)}, ${time(journey.summary.departure)}`;
    const note = stored
      ? `Trouvé pour le ${departure}.`
      : rebuilt?.exact
        ? `Étapes recalculées pour le ${departure}.`
        : `« ${frTitle(title)} » n'a pas été retrouvé. Voici le trajet le plus proche pour le ${departure}.`;
    return <JourneyDrawer journey={journey} from={from} to={to} note={note} ranking={!!stored} footer={footer} onClose={onClose} />;
  }
  return (
    <Drawer title={frTitle(title)} from={from} to={to} note={loading ? "Recherche des étapes…" : "Les étapes de ce trajet n'ont pas pu être retrouvées."} onClose={onClose}>
      <dl className="facts">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <footer className="drawer__foot">{footer}</footer>
    </Drawer>
  );
}
