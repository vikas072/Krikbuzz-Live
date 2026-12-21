import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, logOutFirebase, signInWithGoogle } from '../lib/firebase.ts';
import type { AuthUser } from '../types/match.ts';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  hasAdmin: boolean;
  envAdminConfigured: boolean;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name: string) => Promise<void>;
  claimAdmin: (email: string, password: string, name: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshAdminStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Keep bearer tokens strictly in React memory (never persisted in localStorage/sessionStorage)
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasAdmin, setHasAdmin] = useState(true);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);

  const refreshAdminStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/admin-status');
      if (res.ok) {
        const data = (await res.json()) as { hasAdmin: boolean; envConfigured: boolean };
        setHasAdmin(data.hasAdmin);
        setEnvAdminConfigured(data.envConfigured);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    void refreshAdminStatus();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          const res = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (res.ok) {
            const data = (await res.json()) as { user: AuthUser };
            setToken(idToken);
            setUser(data.user);
          }
        } catch {
          // Stay logged out if backend sync fails
        }
      }
      setLoading(false);
    });

    return () => unsub();
  }, [refreshAdminStatus]);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      let activeToken = token;

      // Refresh Firebase ID token automatically if signed in via Google
      if (!activeToken && auth.currentUser) {
        activeToken = await auth.currentUser.getIdToken();
      } else if (auth.currentUser && user && !activeToken) {
        activeToken = await auth.currentUser.getIdToken();
      }

      if (activeToken) {
        headers.set('Authorization', `Bearer ${activeToken}`);
      }
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(input, { ...init, headers });
    },
    [token, user],
  );

  const login = useCallback(async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
    if (!res.ok || !data.token || !data.user) {
      throw new Error(data.error ?? 'Sign in failed.');
    }
    setToken(data.token);
    setUser(data.user);
  }, []);

  const signup = useCallback(async (email: string, password: string, name: string) => {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name }),
    });
    const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
    if (!res.ok || !data.token || !data.user) {
      throw new Error(data.error ?? 'Sign up failed.');
    }
    setToken(data.token);
    setUser(data.user);
  }, []);

  const claimAdmin = useCallback(
    async (email: string, password: string, name: string) => {
      const res = await fetch('/api/auth/claim-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      });
      const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error ?? 'Admin setup failed.');
      }
      setToken(data.token);
      setUser(data.user);
      setHasAdmin(true);
    },
    [],
  );

  const loginWithGoogle = useCallback(async () => {
    const cred = await signInWithGoogle();
    const idToken = await cred.user.getIdToken();
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    const data = (await res.json()) as { user?: AuthUser; error?: string };
    if (!res.ok || !data.user) {
      throw new Error(data.error ?? 'Failed to sync Google account.');
    }
    setToken(idToken);
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    setToken(null);
    setUser(null);
    if (auth.currentUser) {
      await logOutFirebase();
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        hasAdmin,
        envAdminConfigured,
        authFetch,
        login,
        signup,
        claimAdmin,
        loginWithGoogle,
        logout,
        refreshAdminStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
