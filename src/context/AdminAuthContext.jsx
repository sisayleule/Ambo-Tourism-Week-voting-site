import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const AdminAuthContext = createContext(null);

function mapSignInError(error) {
  const message = (error?.message || '').toLowerCase();
  const status = error?.status;

  if (
    status === 429 ||
    message.includes('too many') ||
    message.includes('rate limit')
  ) {
    return 'Too many attempts. Please wait a few minutes and try again.';
  }

  if (
    message.includes('invalid login') ||
    message.includes('invalid credentials') ||
    status === 400
  ) {
    return 'Invalid email or password.';
  }

  if (
    message.includes('fetch') ||
    message.includes('network') ||
    message.includes('failed to fetch')
  ) {
    return 'Connection problem. Please try again.';
  }

  return 'Invalid email or password.';
}

export function AdminAuthProvider({ children }) {
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [isAdmin, setIsAdmin] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const adminCacheRef = useRef({ userId: null, isAdmin: null });
  const signingInRef = useRef(false);
  const isMountedRef = useRef(true);

  const verifyAdminForSession = useCallback(async (nextSession, forceRefresh = false) => {
    if (!isMountedRef.current) return;

    if (!nextSession?.user) {
      adminCacheRef.current = { userId: null, isAdmin: null };
      setSession(null);
      setIsAdmin(null);
      setError(null);
      setLoading(false);
      return;
    }

    const userId = nextSession.user.id;
    setSession(nextSession);

    if (
      !forceRefresh &&
      adminCacheRef.current.userId === userId &&
      adminCacheRef.current.isAdmin !== null
    ) {
      setIsAdmin(adminCacheRef.current.isAdmin);
      setError(null);
      setLoading(false);
      return;
    }

    setIsAdmin(null);
    setError(null);

    try {
      const { data, error: rpcError } = await supabase.rpc('is_admin');
      if (rpcError) throw rpcError;

      const verified = Boolean(data);
      adminCacheRef.current = { userId, isAdmin: verified };

      if (isMountedRef.current) {
        setIsAdmin(verified);
        setError(null);
      }
    } catch {
      if (isMountedRef.current) {
        setIsAdmin(null);
        setError('Could not verify admin access. Please check your connection and try again.');
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;

    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    async function initAdminAuth() {
      try {
        const {
          data: { session: initialSession },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;
        await verifyAdminForSession(initialSession ?? null);
      } catch {
        if (isMountedRef.current) {
          setError('Could not verify admin session. Please check your connection and try again.');
          setLoading(false);
        }
      }
    }

    initAdminAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (signingInRef.current) return;
      verifyAdminForSession(nextSession ?? null);
    });

    return () => {
      isMountedRef.current = false;
      subscription.unsubscribe();
    };
  }, [verifyAdminForSession]);

  const signInWithPassword = useCallback(async (email, password) => {
    if (!supabase) {
      return { ok: false, error: 'Supabase is not configured.' };
    }

    signingInRef.current = true;
    setError(null);

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        return { ok: false, error: mapSignInError(authError) };
      }

      const nextSession = data?.session ?? null;
      if (!nextSession?.user) {
        return { ok: false, error: 'Invalid email or password.' };
      }

      let verified = false;
      try {
        const { data: adminFlag, error: rpcError } = await supabase.rpc('is_admin');
        if (rpcError) throw rpcError;
        verified = Boolean(adminFlag);
      } catch {
        await supabase.auth.signOut();
        adminCacheRef.current = { userId: null, isAdmin: null };
        if (isMountedRef.current) {
          setSession(null);
          setIsAdmin(null);
        }
        return { ok: false, error: 'Connection problem. Please try again.' };
      }

      if (!verified) {
        await supabase.auth.signOut();
        adminCacheRef.current = { userId: null, isAdmin: null };
        if (isMountedRef.current) {
          setSession(null);
          setIsAdmin(false);
        }
        return { ok: false, error: 'This account is not authorized for admin access.' };
      }

      adminCacheRef.current = { userId: nextSession.user.id, isAdmin: true };
      if (isMountedRef.current) {
        setSession(nextSession);
        setIsAdmin(true);
        setError(null);
        setLoading(false);
      }

      return { ok: true, error: null };
    } catch {
      return { ok: false, error: 'Connection problem. Please try again.' };
    } finally {
      signingInRef.current = false;
    }
  }, []);

  const signOut = useCallback(async () => {
    adminCacheRef.current = { userId: null, isAdmin: null };
    if (supabase) {
      await supabase.auth.signOut();
    }
    if (isMountedRef.current) {
      setSession(null);
      setIsAdmin(null);
      setError(null);
      setLoading(false);
    }
    navigate('/admin/login', { replace: true });
  }, [navigate]);

  const retryAdminCheck = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    try {
      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession();
      await verifyAdminForSession(currentSession ?? null, true);
    } catch {
      if (isMountedRef.current) {
        setError('Could not verify admin access. Please check your connection and try again.');
        setLoading(false);
      }
    }
  }, [verifyAdminForSession]);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      isAdmin,
      loading,
      error,
      signInWithPassword,
      signOut,
      retryAdminCheck,
    }),
    [session, isAdmin, loading, error, signInWithPassword, signOut, retryAdminCheck]
  );

  return (
    <AdminAuthContext.Provider value={value}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return ctx;
}
