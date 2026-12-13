// Holds the logged-in user, the JWT and the journey preferences.
// Logged out, preferences are kept in localStorage; logged in, they live in the User Service.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as users from "../api/users";
import { ALL_MODES, type Preferences, type User } from "../types";

const TOKEN_KEY = "mobimix.token";
const PREFS_KEY = "mobimix.prefs";

export const DEFAULT_PREFS: Preferences = {
  priority: "BALANCED",
  allowedModes: ALL_MODES,
  maxWalkMeters: 1000,
  hasOwnBike: true,
};

function loadLocalPrefs(): Preferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

interface AuthState {
  user: User | null;
  token: string | null;
  ready: boolean;
  prefs: Preferences;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName?: string) => Promise<void>;
  logout: () => void;
  savePrefs: (prefs: Preferences) => Promise<"account" | "device">;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [localPrefs, setLocalPrefs] = useState<Preferences>(loadLocalPrefs);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  // On load, ask the User Service who the token belongs to.
  useEffect(() => {
    if (!token) {
      setReady(true);
      return;
    }
    users
      .me(token)
      .then((u) => (u ? setUser(u) : logout()))
      .catch(() => logout())
      .finally(() => setReady(true));
  }, [token, logout]);

  const startSession = useCallback((payload: { token: string; user: User }) => {
    localStorage.setItem(TOKEN_KEY, payload.token);
    setToken(payload.token);
    setUser(payload.user);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      token,
      ready,
      prefs: user?.preferences ?? localPrefs,
      login: async (email, password) => startSession(await users.login(email, password)),
      register: async (email, password, displayName) =>
        startSession(await users.register(email, password, displayName)),
      logout,
      savePrefs: async (prefs) => {
        localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
        setLocalPrefs(prefs);
        if (token && user) {
          const saved = await users.updatePreferences(token, prefs);
          setUser({ ...user, preferences: saved });
          return "account";
        }
        return "device";
      },
    }),
    [user, token, ready, localPrefs, startSession, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
