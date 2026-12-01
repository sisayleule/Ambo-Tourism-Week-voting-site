import { useCallback, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const VISIBILITY_REFETCH_COOLDOWN_MS = 30_000;
const RETRY_DELAYS_MS = [500, 1500];

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function useVotingSettings() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const lastFetchedAtRef = useRef(0);
  const requestSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadSettings = useCallback(async () => {
    const seq = ++requestSeqRef.current;

    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    setError(null);

    try {
      for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
        if (!isMountedRef.current || requestSeqRef.current !== seq) return;

        try {
          const { data, error: queryError } = await supabase
            .from('voting_settings')
            .select('voting_enabled, results_visible, voting_start_time, voting_end_time')
            .eq('id', 1)
            .single();

          if (queryError) throw queryError;
          if (!isMountedRef.current || requestSeqRef.current !== seq) return;

          lastFetchedAtRef.current = Date.now();
          setSettings(data ?? null);
          setError(null);
          return;
        } catch (err) {
          if (attempt < RETRY_DELAYS_MS.length) {
            await wait(RETRY_DELAYS_MS[attempt]);
          } else {
            throw err;
          }
        }
      }
    } catch {
      if (isMountedRef.current && requestSeqRef.current === seq) {
        setError('Unable to check voting status.');
      }
    } finally {
      if (isMountedRef.current && requestSeqRef.current === seq) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastFetchedAtRef.current >= VISIBILITY_REFETCH_COOLDOWN_MS) {
        loadSettings();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadSettings]);

  return {
    settings,
    loading,
    error,
    reload: loadSettings,
  };
}
