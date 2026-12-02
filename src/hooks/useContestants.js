import { useCallback, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const RETRY_DELAYS_MS = [500, 1500];

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function useContestants() {
  const [contestants, setContestants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const requestSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadContestants = useCallback(async () => {
    const seq = ++requestSeqRef.current;

    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
        if (!isMountedRef.current || requestSeqRef.current !== seq) return;

        try {
          const { data, error: queryError } = await supabase
            .from('contestants')
            .select('id, category, contestant_number, name, description, profile_image')
            .order('category', { ascending: true })
            .order('contestant_number', { ascending: true });

          if (queryError) throw queryError;
          if (!isMountedRef.current || requestSeqRef.current !== seq) return;

          setContestants(data ?? []);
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
        setError('Unable to load contestants right now.');
      }
    } finally {
      if (isMountedRef.current && requestSeqRef.current === seq) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadContestants();
  }, [loadContestants]);

  return {
    contestants,
    loading,
    error,
    reload: loadContestants,
  };
}
