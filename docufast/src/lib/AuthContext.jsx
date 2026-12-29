import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { backend } from '@/api/backend';
import { supabase } from '@/lib/supabase';

const AuthContext = createContext();

// The signed-in person's profile from the last open (name, photo, role), kept on this phone so the
// app can show it straight away. Only ever used when the phone's own sign-in is for the same person.
const ME_KEY = 'df_me_v1';
const readCachedMe = () => { try { const m = JSON.parse(localStorage.getItem(ME_KEY) || 'null'); return m && m.id ? m : null; } catch { return null; } };
const writeCachedMe = (m) => { try { if (m) localStorage.setItem(ME_KEY, JSON.stringify(m)); else localStorage.removeItem(ME_KEY); } catch { /* private mode */ } };

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const checkUserAuth = useCallback(async () => {
    // Opening the app: if this phone is still signed in, show the last known profile at once and
    // check it with the server behind (the app used to wait for 2-3 network calls on every open).
    let shownFromCache = false;
    try {
      const cached = readCachedMe();
      if (cached) {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.user?.id === cached.id) {
          setUser(cached); setIsAuthenticated(true); setAuthError(null);
          setIsLoadingAuth(false); setAuthChecked(true);
          shownFromCache = true;
        }
      }
    } catch { /* fall through to the full check */ }
    try {
      const currentUser = await backend.auth.me();
      setUser(currentUser);
      setIsAuthenticated(true);
      setAuthError(null);
      writeCachedMe(currentUser);
    } catch (e) {
      // Signed out (or the account is gone): forget the copy. A network error keeps what is shown.
      if (!shownFromCache || e?.status === 401) { setUser(null); setIsAuthenticated(false); writeCachedMe(null); }
    } finally {
      setIsLoadingAuth(false);
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    checkUserAuth();

    // Keep React in sync with Supabase (login, logout, token refresh, other tabs).
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        writeCachedMe(null);
        setUser(null);
        setIsAuthenticated(false);
      } else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        // Defer: calling Supabase inside this callback can deadlock.
        setTimeout(checkUserAuth, 0);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [checkUserAuth]);

  const logout = async (shouldRedirect = true) => {
    writeCachedMe(null);
    setUser(null);
    setIsAuthenticated(false);
    await backend.auth.logout(shouldRedirect ? '/login' : undefined);
  };

  const updateUser = (patch) => setUser((u) => (u ? { ...u, ...patch } : u));

  const navigateToLogin = () => backend.auth.redirectToLogin(window.location.href);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoadingAuth,
        isLoadingPublicSettings: false,
        authError,
        appPublicSettings: null,
        authChecked,
        logout,
        navigateToLogin,
        checkUserAuth,
        updateUser,
        checkAppState: checkUserAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
