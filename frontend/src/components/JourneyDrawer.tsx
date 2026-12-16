// Every detail of one journey, in the side panel.
import type { ReactNode } from "react";
import type { Journey } from "../types";
import { BADGES, co2, distance, duration, euros } from "../format";
import { frMessage, frTitle } from "../fr";
import { Drawer } from "./Drawer";
import { Itinerary } from "./Itinerary";
import { JourneyStrip } from "./JourneyStrip";

interface Props {
  journey: Journey;
  from: string;
  to: string;
  /** Shown for a stored journey: when it was found. */
  note?: string;
  /** Score and badges compare a journey with the others of its search: off when there is no such list. */
  ranking?: boolean;
  /** Buttons at the bottom: save, or search again. */
  footer: ReactNode;
  onClose: () => void;
}

export function JourneyDrawer({ journey, from, to, note, ranking = true, footer, onClose }: Props) {
  const s = journey.summary;
  const active = s.walk_m + s.bike_m;

  return (
    <Drawer title={frTitle(journey.title)} from={from} to={to} note={note} onClose={onClose}>
      {ranking && journey.badges.length > 0 && (
        <div className="badges">
          {journey.badges.map((b) => {
            const meta = BADGES[b] ?? { label: b, color: "#1f2633" };
            return (
              <span key={b} className="badge" style={{ color: meta.color }}>
                {meta.label}
              </span>
            );
          })}
        </div>
      )}

      <dl className="facts">
        <div>
          <dt>Durée</dt>
          <dd>{duration(s.duration_min)}</dd>
        </div>
        <div>
          <dt>Prix</dt>
          <dd>{euros(s.cost_eur)}</dd>
        </div>
        <div>
          <dt>CO₂</dt>
          <dd>{co2(s.co2_g)}</dd>
        </div>
        <div>
          <dt>Changements</dt>
          <dd>{s.transfers}</dd>
        </div>
        <div>
          <dt>{s.bike_m > s.walk_m ? "À vélo" : "À pied"}</dt>
          <dd>{active ? distance(active) : "—"}</dd>
        </div>
        {ranking && (
          <div>
            <dt>Note</dt>
            <dd>{journey.score}/100</dd>
          </div>
        )}
      </dl>

      <JourneyStrip journey={journey} />
      <Itinerary journey={journey} />

      {journey.notes.length > 0 && (
        <ul className="drawer__notes">
          {journey.notes.map((n) => (
            <li key={n}>{frMessage(n)}</li>
          ))}
        </ul>
      )}

      <footer className="drawer__foot">{footer}</footer>
    </Drawer>
  );
}
