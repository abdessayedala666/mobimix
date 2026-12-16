import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function Header() {
  const { user } = useAuth();
  return (
    <header className="header">
      <Link to="/" className="logo" aria-label="Accueil MobiMix">
        <svg viewBox="0 0 40 24" width="30" height="18" aria-hidden>
          <path d="M3 17c5-11 10-11 14 0s9 11 14 0" fill="none" stroke="#1f8f9a" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="3" cy="17" r="2.8" fill="#1f2633" />
          <circle cx="31" cy="17" r="2.8" fill="#1f2633" />
        </svg>
        MobiMix
      </Link>
      <nav className="nav">
        <NavLink to="/" end>
          Itinéraire
        </NavLink>
        <NavLink to="/history">Historique</NavLink>
        <NavLink to="/saved">Enregistrés</NavLink>
        <NavLink to="/account" className="nav__account">
          {user ? user.displayName : "Se connecter"}
        </NavLink>
      </nav>
    </header>
  );
}
