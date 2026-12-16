// Detailed step list drawn like a vertical line diagram.
import type { Journey } from "../types";
import { MODE_META, SOURCE_LABEL, distance, euros, time } from "../format";
import { frMessage, frPlace } from "../fr";
import { LineBadge } from "./ModeIcon";

export function Itinerary({ journey }: { journey: Journey }) {
  const last = journey.segments[journey.segments.length - 1];
  return (
    <ol className="itinerary">
      {journey.segments.map((s, i) => {
        const color = s.line?.color ?? MODE_META[s.mode].color;
        const what =
          s.mode === "WALK"
            ? `Marche ${distance(s.distance_m)}`
            : `${MODE_META[s.mode].label}${s.line ? ` ${s.line.name}` : ""}${s.line?.headsign ? ` → ${s.line.headsign}` : ""}`;
        return (
          <li key={i} className="itinerary__step">
            <span className="itinerary__time">{time(s.departure)}</span>
            <span className={`itinerary__track ${s.mode === "WALK" ? "is-walk" : ""}`} style={{ color }}>
              <span className="itinerary__dot" />
            </span>
            <div className="itinerary__body">
              <strong className="itinerary__place">{frPlace(s.start.name)}</strong>
              <div className="itinerary__ride">
                <LineBadge segment={s} />
                <span>{what}</span>
              </div>
              <div className="itinerary__facts">
                {s.wait_min > 0 && <span>attente ~{s.wait_min} min</span>}
                <span>{s.duration_min} min</span>
                {s.mode !== "WALK" && <span>{distance(s.distance_m)}</span>}
                {s.line?.stops ? <span>{s.line.stops} arrêt{s.line.stops > 1 ? "s" : ""}</span> : null}
                {s.cost_eur > 0 && <span>{euros(s.cost_eur)}</span>}
                <span className={`source source--${s.source}`}>{SOURCE_LABEL[s.source] ?? s.source}</span>
              </div>
              {s.note && <p className="itinerary__note">{frMessage(s.note)}</p>}
            </div>
          </li>
        );
      })}
      <li className="itinerary__step itinerary__step--end">
        <span className="itinerary__time">{time(last.arrival)}</span>
        <span className="itinerary__track is-end">
          <span className="itinerary__dot" />
        </span>
        <div className="itinerary__body">
          <strong className="itinerary__place">{frPlace(last.end.name)}</strong>
        </div>
      </li>
    </ol>
  );
}
