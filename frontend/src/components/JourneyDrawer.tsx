// Details of one journey in a panel that slides in from the left, over a dimmed page.
import { useEffect } from "react";
import type { Journey } from "../types";
import { BADGES, co2, distance, duration, euros } from "../format";
import { Itinerary } from "./Itinerary";
import { JourneyStrip } from "./JourneyStrip";

interface Props {
  journey: Journey;
  from: string;
  to: string;
  saveState: "idle" | "saving" | "saved" | "login";
  onSave: () => void;
  onClose: () => void;
}

export function JourneyDrawer({ journey, from, to, saveState, onSave, onClose }: Props) {
  const s = journey.summary;
  const active = s.walk_m + s.bike_m;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={journey.title}>
        <header className="drawer__head">
          <div>
            <p className="muted">
              {from} → {to}
            </p>
            <h2>{journey.title}</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        {journey.badges.length > 0 && (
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
            <dt>Duration</dt>
            <dd>{duration(s.duration_min)}</dd>
          </div>
          <div>
            <dt>Cost</dt>
            <dd>{euros(s.cost_eur)}</dd>
          </div>
          <div>
            <dt>CO₂</dt>
            <dd>{co2(s.co2_g)}</dd>
          </div>
          <div>
            <dt>Changes</dt>
            <dd>{s.transfers}</dd>
          </div>
          <div>
            <dt>{s.bike_m > s.walk_m ? "Cycling" : "Walking"}</dt>
            <dd>{active ? distance(active) : "—"}</dd>
          </div>
          <div>
            <dt>Score</dt>
            <dd>{journey.score}/100</dd>
          </div>
        </dl>

        <JourneyStrip journey={journey} />
        <Itinerary journey={journey} />

        {journey.notes.length > 0 && (
          <ul className="drawer__notes">
            {journey.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}

        <footer className="drawer__foot">
          <button className="primary-button" onClick={onSave} disabled={saveState === "saving" || saveState === "saved"}>
            {saveState === "saved" ? "✓ Saved" : saveState === "saving" ? "Saving…" : "Save this journey"}
          </button>
          {saveState === "login" && <span className="hint">Log in to save journeys.</span>}
        </footer>
      </aside>
    </>
  );
}
