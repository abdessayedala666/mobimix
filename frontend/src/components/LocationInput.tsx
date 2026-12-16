// Address field with suggestions from the IGN geocoder (through the Journey Service).
import { useEffect, useRef, useState } from "react";
import { geocode } from "../api/journeys";
import { frKind } from "../fr";
import type { GeocodeResult, Point } from "../types";

interface Props {
  label: string;
  value: Point | null;
  onChange: (p: Point | null) => void;
  placeholder: string;
}

export function LocationInput({ label, value, onChange, placeholder }: Props) {
  const [text, setText] = useState(value?.label ?? "");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const typed = useRef(false);

  // keep the text in sync when the value is set from outside (demo routes, swap)
  useEffect(() => {
    if (!typed.current) setText(value?.label ?? "");
  }, [value]);

  useEffect(() => {
    if (!typed.current || text.trim().length < 3) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      geocode(text)
        .then((r) => {
          setResults(r);
          setActive(0);
          setOpen(true);
          setError(null);
        })
        .catch((e: Error) => setError(e.message));
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);

  function choose(r: GeocodeResult) {
    typed.current = false;
    setText(r.label);
    setOpen(false);
    onChange({ label: r.label, lat: r.lat, lon: r.lon });
  }

  return (
    <div className="place-field">
      <label className="place-field__label">
        {label}
        <input
          value={text}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(e) => {
            typed.current = true;
            setText(e.target.value);
            onChange(null);
          }}
          onFocus={() => results.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (!open || !results.length) return;
            if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, results.length - 1));
            else if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
            else if (e.key === "Enter") {
              e.preventDefault();
              choose(results[active]);
            } else return;
            e.preventDefault();
          }}
        />
      </label>
      {open && results.length > 0 && (
        <ul className="suggestions" role="listbox">
          {results.map((r, i) => (
            <li
              key={r.label}
              role="option"
              aria-selected={i === active}
              className={i === active ? "is-active" : ""}
              onMouseDown={() => choose(r)}
            >
              <span>{r.label}</span>
              <small>{frKind(r.kind)}</small>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
