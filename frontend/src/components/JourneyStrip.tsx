// The "strip map": one horizontal band per journey, each piece as wide as its duration.
// Waiting time is hatched, walking is dotted, vehicles use their real line colour.
import type { Journey } from "../types";
import { MODE_META, time } from "../format";
import { ModeGlyph } from "./ModeIcon";

export function JourneyStrip({ journey }: { journey: Journey }) {
  const { segments, summary } = journey;
  return (
    <div className="strip">
      <div className="strip__band">
        {segments.map((s, i) => {
          const color = s.line?.color ?? MODE_META[s.mode].color;
          const textColor = s.line?.text_color ?? "#fff";
          return (
            <div key={i} className="strip__group" style={{ flexGrow: Math.max(1, s.duration_min + s.wait_min) }}>
              {s.wait_min > 0 && (
                <div className="strip__wait" style={{ flexGrow: s.wait_min }} title={`Attente ~${s.wait_min} min`} />
              )}
              <div
                className={s.mode === "WALK" ? "strip__piece strip__piece--walk" : "strip__piece"}
                style={{ flexGrow: Math.max(1, s.duration_min), ...(s.mode === "WALK" ? {} : { background: color, color: textColor }) }}
                title={`${MODE_META[s.mode].label}${s.line ? " " + s.line.name : ""} · ${s.duration_min} min`}
              >
                {s.mode !== "WALK" && s.duration_min >= 4 && (
                  <>
                    <ModeGlyph mode={s.mode} size={14} />
                    {s.line && s.source === "gtfs" && <span className="strip__line">{s.line.name}</span>}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="strip__times">
        <span>{time(summary.departure)}</span>
        <span>{time(summary.arrival)}</span>
      </div>
    </div>
  );
}
