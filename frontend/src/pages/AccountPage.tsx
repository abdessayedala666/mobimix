// Login / register / profile (User Service, GraphQL).
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function AccountPage() {
  const { user, login, register, logout } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) {
    return (
      <div className="small">
        <header className="page-head">
          <h1>Mon compte</h1>
        </header>
        <dl className="profile">
          <dt>Nom</dt>
          <dd>{user.displayName}</dd>
          <dt>E-mail</dt>
          <dd>{user.email}</dd>
          <dt>Membre depuis</dt>
          <dd>{new Date(user.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</dd>
        </dl>
        <div className="actions">
          <Link to="/saved" className="primary-button">
            Trajets enregistrés
          </Link>
          <button className="ghost-button" onClick={logout}>
            Se déconnecter
          </button>
        </div>
      </div>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") await login(email, password);
      else await register(email, password, name || undefined);
      navigate("/");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="small">
      <header className="page-head">
        <h1>{mode === "login" ? "Se connecter" : "Créer un compte"}</h1>
        <p>Retrouvez vos préférences et vos trajets sur tous vos appareils.</p>
      </header>
      <form className="form" onSubmit={submit}>
        <div className="segmented segmented--full" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "is-on" : ""} onClick={() => setMode("login")}>
            Se connecter
          </button>
          <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "is-on" : ""} onClick={() => setMode("register")}>
            Créer un compte
          </button>
        </div>
        {mode === "register" && (
          <label>
            Nom <span className="muted">(facultatif)</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
          </label>
        )}
        <label>
          E-mail
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <label>
          Mot de passe
          <input
            type="password"
            required
            minLength={mode === "register" ? 8 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="primary-button" disabled={busy}>
          {busy ? "Un instant…" : mode === "login" ? "Se connecter" : "Créer mon compte"}
        </button>
      </form>
    </div>
  );
}
