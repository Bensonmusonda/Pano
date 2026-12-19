import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react';
import {
  getCurrentUser,
  logout as apiLogout,
  updateCurrentUser,
} from '../api';
import type { ThemePreference, UserProfile } from '../api/types';

const THEME_STORAGE_KEY = 'pano_theme_preference_v1';

interface AuthContextValue {
  currentUser: UserProfile | null;
  isLoadingUser: boolean;
  returnTo: string | null;
  setReturnTo: (path: string | null) => void;
  setCurrentUser: (user: UserProfile | null) => void;
  refreshUser: () => Promise<void>;
  signOut: () => Promise<void>;
  themePreference: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setThemePreference: (pref: ThemePreference) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function resolveTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') return pref;
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function applyThemeToDocument(pref: ThemePreference, resolved: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (pref === 'system') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', pref);
  }
  root.setAttribute('data-resolved-theme', resolved);
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const [returnTo, setReturnTo] = useState<string | null>(null);

  const [themePreference, setThemePrefState] = useState<ThemePreference>(() => {
    if (typeof window === 'undefined') return 'system';
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
    return 'system';
  });

  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    resolveTheme(themePreference),
  );

  useLayoutEffect(() => {
    const nextResolved = resolveTheme(themePreference);
    applyThemeToDocument(themePreference, nextResolved);
    setResolvedTheme(nextResolved);

    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (themePreference === 'system') {
        const updated = resolveTheme('system');
        applyThemeToDocument('system', updated);
        setResolvedTheme(updated);
      }
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [themePreference]);

  const setThemePreference = useCallback(
    (pref: ThemePreference) => {
      setThemePrefState(pref);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(THEME_STORAGE_KEY, pref);
      }
      if (currentUser) {
        updateCurrentUser({ themePreference: pref }).catch(() => {});
      }
    },
    [currentUser],
  );

  const refreshUser = useCallback(async () => {
    setIsLoadingUser(true);
    try {
      const user = await getCurrentUser();
      setCurrentUser(user);
      const localStored =
        typeof window !== 'undefined' ? window.localStorage.getItem(THEME_STORAGE_KEY) : null;
      if (!localStored && user?.themePreference) {
        setThemePrefState(user.themePreference);
      }
    } catch {
      setCurrentUser(null);
    } finally {
      setIsLoadingUser(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const signOut = useCallback(async () => {
    await apiLogout();
    setCurrentUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isLoadingUser,
        returnTo,
        setReturnTo,
        setCurrentUser,
        refreshUser,
        signOut,
        themePreference,
        resolvedTheme,
        setThemePreference,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
