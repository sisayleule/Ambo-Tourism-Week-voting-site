import { useCallback, useEffect, useState } from 'react';
import { mapAdminDbError } from '../lib/adminErrors';
import { supabase } from '../lib/supabase';

const SETTINGS_COLUMNS =
  'id, voting_enabled, results_visible, voting_start_time, voting_end_time, updated_at';

export function useAdminSettings() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSettings = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { data, error: queryError } = await supabase
        .from('voting_settings')
        .select(SETTINGS_COLUMNS)
        .eq('id', 1)
        .single();

      if (queryError) throw queryError;
      setSettings(data ?? null);
    } catch (err) {
      setError(mapAdminDbError(err, 'Could not load voting settings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const update = useCallback(async (partial) => {
    if (!supabase) {
      return { ok: false, error: 'Supabase is not configured.' };
    }

    try {
      const { data, error: updateError } = await supabase
        .from('voting_settings')
        .update(partial)
        .eq('id', 1)
        .select(SETTINGS_COLUMNS)
        .single();

      if (updateError) throw updateError;
      setSettings(data ?? null);
      return { ok: true, error: null, data };
    } catch (err) {
      return {
        ok: false,
        error: mapAdminDbError(err, 'Could not update voting settings.'),
      };
    }
  }, []);

  return {
    settings,
    loading,
    error,
    reload: loadSettings,
    update,
  };
}
