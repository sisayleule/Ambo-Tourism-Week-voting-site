import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../components/ui/Toast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const AuthContext = createContext(null);

function hasOAuthErrorInUrl() {
  if (typeof window === 'undefined') return false;
  const url = new URL(window.location.href);
  if (
    url.searchParams.has('error') ||
    url.searchParams.has('error_code') ||
    url.searchParams.has('error_description')
  ) {
    return true;
  }

  const hash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
  if (!hash) return false;
  const hashParams = new URLSearchParams(hash);
  return (
    hashParams.has('error') ||
    hashParams.has('error_code') ||
    hashParams.has('error_description')
  );
}

function cleanAuthCallbackUrl() {
  if (typeof window === 'undefined') return;

  const url = new URL(window.location.href);
  const hasAuthQuery =
    url.searchParams.has('code') ||
    url.searchParams.has('state') ||
    url.searchParams.has('error') ||
    url.searchParams.has('error_code') ||
    url.searchParams.has('error_description');
  const hasAuthHash =
    url.hash.includes('access_token=') ||
    url.hash.includes('refresh_token=') ||
    url.hash.includes('expires_in=') ||
    url.hash.includes('error=') ||
    url.hash.includes('error_description=');

  if (!hasAuthQuery && !hasAuthHash) return;

  url.searchParams.delete('code');
  url.searchParams.delete('state');
  url.searchParams.delete('error');
  url.searchParams.delete('error_code');
  url.searchParams.delete('error_description');

  const remainingSearch = url.searchParams.toString();
  const nextUrl = `${url.pathname}${remainingSearch ? `?${remainingSearch}` : ''}`;
  window.history.replaceState({}, document.title, nextUrl);
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const toast = useToast();
  const toastRef = useRef(toast);
  const oauthErrorNotifiedRef = useRef(false);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    let isMounted = true;

    async function initAuth() {
      const hadOAuthError = hasOAuthErrorInUrl();

      try {
        const {
          data: { session: initialSession },
        } = await supabase.auth.getSession();

        if (!isMounted) return;
        setSession(initialSession ?? null);

        if (hadOAuthError && !oauthErrorNotifiedRef.current) {
          oauthErrorNotifiedRef.current = true;
          toastRef.current.error(
            'Sign-in did not complete. Please try again in Chrome or Safari.'
          );
        }
        cleanAuthCallbackUrl();
      } catch {
        if (isMounted) {
          setSession(null);
          if (hadOAuthError && !oauthErrorNotifiedRef.current) {
            oauthErrorNotifiedRef.current = true;
            toastRef.current.error(
              'Sign-in did not complete. Please try again in Chrome or Safari.'
            );
          }
          cleanAuthCallbackUrl();
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession ?? null);
      setLoading(false);

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        cleanAuthCallbackUrl();
      }
    });

    const handleStorageSync = (event) => {
      if (
        !event.key ||
        !event.key.startsWith('sb-') ||
        !event.key.endsWith('-auth-token')
      ) {
        return;
      }

      supabase.auth
        .getSession()
        .then(({ data }) => {
          if (isMounted) {
            setSession(data?.session ?? null);
            setLoading(false);
          }
        })
        .catch(() => {
          // Ignore transient cross-tab storage read errors
        });
    };

    window.addEventListener('storage', handleStorageSync);

    return () => {
      isMounted = false;
      subscription.unsubscribe();
      window.removeEventListener('storage', handleStorageSync);
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) {
      return { error: new Error('Supabase is not configured.') };
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });

    return { error };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return { error: null };
    const { error } = await supabase.auth.signOut();
    if (!error) {
      setSession(null);
    }
    return { error };
  }, []);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      session,
      loading,
      signInWithGoogle,
      signOut,
    }),
    [session, loading, signInWithGoogle, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
