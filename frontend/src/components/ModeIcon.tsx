// Hand-drawn pictograms for each mode (simple strokes, like transit signage).
import type { JSX } from "react";
import type { Mode, Segment } from "../types";
import { MODE_META } from "../format";

const PATHS: Record<Mode, JSX.Element> = {
  WALK: (
    <>
      <circle cx="12.5" cy="4.2" r="1.9" />
      <path d="M12 7.8 10.8 13l-2.6 7.2M10.8 13l3.6 3 1.2 4.2M11.6 9.6 8.4 11.8M12.2 9.2l3.6 2.4" />
    </>
  ),
  BIKE: (
    <>
      <circle cx="6" cy="16" r="3.6" />
      <circle cx="18" cy="16" r="3.6" />
      <path d="M6 16 9.8 9h5.4L18 16M9.8 9l3 7H6M15.2 9 14.4 6.5h-2" />
    </>
  ),
  BICLOO: (
    <>
      <circle cx="6" cy="15" r="3.3" />
      <circle cx="18" cy="15" r="3.3" />
      <path d="M6 15 9.6 8.6h5.2L18 15M9.6 8.6l2.8 6.4H6M14.8 8.6 14 6h-1.8M3 21.5h18" />
    </>
  ),
  BUS: (
    <>
      <rect x="5" y="3" width="14" height="15.5" rx="2.6" />
      <path d="M5 10.5h14M8 15h.01M16 15h.01M8.5 18.5V21M15.5 18.5V21" />
    </>
  ),
  TRAM: (
    <>
      <path d="M8.5 2.2h7M12 2.2v3" />
      <rect x="6" y="5.2" width="12" height="13" rx="3" />
      <rect x="8.2" y="7.6" width="7.6" height="4.2" rx="1" />
      <path d="M9 15.4h.01M15 15.4h.01M8.6 21.6l1.6-3.4M15.4 21.6l-1.6-3.4" />
    </>
  ),
  BOAT: (
    <>
      <path d="M3 13.6h18l-2.6 5H5.6z" />
      <path d="M7.6 13.6V9.2h7l2.2 4.4M12 9.2V6.4" />
      <path d="M2.5 21.6c1.6-1.4 3.4-1.4 5 0s3.4 1.4 5 0 3.4-1.4 5 0 3 1.2 4 .4" />
    </>
  ),
  TRAIN: (
    <>
      <rect x="6" y="2.8" width="12" height="14.6" rx="4" />
      <path d="M6 9.6h12M9 13.6h.01M15 13.6h.01M8.4 21.6l2-4.2M15.6 21.6l-2-4.2" />
    </>
  ),
  CARPOOL: (
    <>
      <path d="M4 15.5 5.6 10.6c.3-1 1.1-1.6 2.1-1.6h8.6c1 0 1.8.6 2.1 1.6L20 15.5v3H4z" />
      <circle cx="7.6" cy="18.6" r="1.6" />
      <circle cx="16.4" cy="18.6" r="1.6" />
      <circle cx="10" cy="4.6" r="1.4" />
      <circle cx="14" cy="4.6" r="1.4" />
    </>
  ),
};

export function ModeGlyph({ mode, size = 20, color = "currentColor" }: { mode: Mode; size?: number; color?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label={MODE_META[mode].label}
      role="img"
    >
      {PATHS[mode]}
    </svg>
  );
}

/** Roundel for a segment: the line number in its Naolib colours, or the mode glyph. */
export function LineBadge({ segment }: { segment: Segment }) {
  const line = segment.line;
  if (line && (segment.source === "gtfs" || segment.mode === "TRAIN")) {
    const shape = segment.mode === "TRAM" ? "roundel roundel--tram" : "roundel";
    return (
      <span className={shape} style={{ background: line.color, color: line.text_color }} title={line.headsign ?? ""}>
        {line.name.length > 6 ? line.name.split(" ").pop() : line.name}
      </span>
    );
  }
  return (
    <span className="roundel roundel--glyph" style={{ color: MODE_META[segment.mode].color }}>
      <ModeGlyph mode={segment.mode} size={16} />
    </span>
  );
}
