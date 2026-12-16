// Holds the logged-in user, the JWT and the journey preferences.
// Logged out, preferences are kept in localStorage; logged in, they live in the User Service.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as users from "../api/users";
import { ALL_MODES, type Preferences, type User } from "../types";

const TOKEN_KEY = "mobimix.token";
const PREFS_KEY = "mobimix.prefs";
const ME_RETRY_MS = 3000;

export const DEFAULT_PREFS: Preferences = {
  priority: "BALANCED",
  allowedModes: ALL_MODES,
  maxWalkMeters: 1000,
  hasOwnBike: true,
};

function loadLocalPrefs(): Preferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    // "BICLOO" is the old name of the shared-bike mode; modes that no longer exist are dropped
    const saved = { ...DEFAULT_PREFS, ...JSON.parse(raw.replace('"BICLOO"', '"BIKESHARE"')) } as Preferences;
    const allowedModes = ALL_MODES.filter((m) => saved.allowedModes.includes(m));
    return { ...saved, allowedModes: allowedModes.length ? allowedModes : ALL_MODES };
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
  // Only a refused token logs the user out. If the request simply failed (network, service
  // restarting), the token is kept and we try again.
  useEffect(() => {
    if (!token) {
      setReady(true);
      return;
    }
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const identify = async () => {
      try {
        const u = await users.me(token);
        if (cancelled) return;
        if (u) setUser(u);
        else logout();
      } catch (e) {
        if (cancelled) return;
        if (e instanceof users.SessionExpired) logout();
        else retry = setTimeout(identify, ME_RETRY_MS);
      }
      setReady(true);
    };
    identify();
    return () => {
      cancelled = true;
      clearTimeout(retry);
    };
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
