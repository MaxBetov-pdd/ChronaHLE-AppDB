import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import type { User } from "./types";

type AuthValue = {
  user: User | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signIn: (redirect?: string) => void;
  devSignIn: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    const result = await api<{ user: User | null }>("/auth/me");
    setUser(result.user);
    setLoading(false);
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const value = useMemo<AuthValue>(() => ({
    user,
    loading,
    refresh,
    signIn: (redirect = window.location.pathname) => {
      window.location.href = `/api/auth/github?redirect=${encodeURIComponent(redirect)}`;
    },
    devSignIn: async () => {
      await api("/auth/dev-login", { method: "POST", body: JSON.stringify({}) });
      await refresh();
    },
    signOut: async () => {
      await api("/auth/logout", { method: "POST", body: JSON.stringify({}) });
      setUser(null);
    },
  }), [user, loading, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
