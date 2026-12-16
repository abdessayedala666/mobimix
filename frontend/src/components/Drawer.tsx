// The side panel: slides in from the left over a dimmed page. Closes with ×, Esc or a click outside.
import { useEffect, type ReactNode } from "react";

interface Props {
  title: string;
  from: string;
  to: string;
  note?: string;
  onClose: () => void;
  children: ReactNode;
}

export function Drawer({ title, from, to, note, onClose, children }: Props) {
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
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <header className="drawer__head">
          <div>
            <p className="muted">
              {from} → {to}
            </p>
            <h2>{title}</h2>
            {note && <p className="drawer__note">{note}</p>}
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Fermer">
            ×
          </button>
        </header>
        {children}
      </aside>
    </>
  );
}
