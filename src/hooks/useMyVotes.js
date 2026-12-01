import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../components/ui/Toast';
import { isAuthOrJwtError, SESSION_EXPIRED_MESSAGE } from '../lib/authErrors';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export function useMyVotes(user) {
  const [votedIds, setVotedIds] = useState(() => new Set());
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  const toastRef = useRef(toast);
  const isMountedRef = useRef(true);
  const handlingExpiryRef = useRef(false);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const userId = user?.id ?? null;

  const loadMyVotes = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !userId) {
      setVotedIds(new Set());
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      let { data, error } = await supabase.rpc('get_my_votes');

      if (error && isAuthOrJwtError(error)) {
        const { data: refreshData, error: refreshError } =
          await supabase.auth.refreshSession();

        if (!refreshError && refreshData?.session) {
          const retryRes = await supabase.rpc('get_my_votes');
          data = retryRes.data;
          error = retryRes.error;
        }

        if (error && isAuthOrJwtError(error)) {
          if (!handlingExpiryRef.current) {
            handlingExpiryRef.current = true;
            toastRef.current.error(SESSION_EXPIRED_MESSAGE);
            await supabase.auth.signOut().catch(() => {});
            handlingExpiryRef.current = false;
          }
          if (isMountedRef.current) {
            setVotedIds(new Set());
          }
          return;
        }
      }

      if (error) throw error;
      if (isMountedRef.current) {
        setVotedIds(new Set(Array.isArray(data) ? data : []));
      }
    } catch {
      // Keep existing state if reconciliation fails for non-auth reasons
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [userId]);

  useEffect(() => {
    loadMyVotes();
  }, [loadMyVotes]);

  const markVoted = useCallback((contestantId) => {
    if (!contestantId) return;
    setVotedIds((prev) => {
      if (prev.has(contestantId)) return prev;
      const next = new Set(prev);
      next.add(contestantId);
      return next;
    });
  }, []);

  return {
    votedIds,
    loading,
    markVoted,
    reload: loadMyVotes,
  };
}
