import { useEffect, useMemo, useRef, useState } from 'react';
import Switch from '../../components/admin/Switch';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Modal from '../../components/ui/Modal';
import Skeleton from '../../components/ui/Skeleton';
import Spinner from '../../components/ui/Spinner';
import { useToast } from '../../components/ui/Toast';
import { useAdminSettings } from '../../hooks/useAdminSettings';
import { mapAdminDbError } from '../../lib/adminErrors';
import {
  formatDateTime,
  formatNumber,
  fromLocalDateTimeInput,
  toLocalDateTimeInput,
} from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { getVotingStatus } from '../../lib/votingStatus';

function getBannerStatusBadge(status) {
  switch (status.state) {
    case 'open':
      return { variant: 'success', text: 'Open' };
    case 'scheduled':
      return { variant: 'warning', text: 'Scheduled' };
    case 'ended':
      return { variant: 'neutral', text: 'Ended' };
    case 'closed':
      return { variant: 'neutral', text: 'Closed' };
    default:
      return { variant: 'neutral', text: 'Unavailable' };
  }
}

export default function AdminVotingPage() {
  const { settings, loading, error, reload, update } = useAdminSettings();
  const toast = useToast();

  const [now, setNow] = useState(() => new Date());
  const [startInput, setStartInput] = useState('');
  const [endInput, setEndInput] = useState('');
  const [savingSchedule, setSavingSchedule] = useState(false);

  const [pendingVotingToggle, setPendingVotingToggle] = useState(null);
  const [savingVotingToggle, setSavingVotingToggle] = useState(false);
  const votingToggleLockRef = useRef(false);

  const [pendingResultsToggle, setPendingResultsToggle] = useState(null);
  const [savingResultsToggle, setSavingResultsToggle] = useState(false);
  const resultsToggleLockRef = useRef(false);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetStats, setResetStats] = useState(null);
  const [loadingResetStats, setLoadingResetStats] = useState(false);
  const [resetStatsError, setResetStatsError] = useState('');
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetting, setResetting] = useState(false);
  const resetLockRef = useRef(false);

  const deviceTimeZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local time';
    } catch {
      return 'Local time';
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const savedStartInput = useMemo(
    () => toLocalDateTimeInput(settings?.voting_start_time),
    [settings?.voting_start_time]
  );
  const savedEndInput = useMemo(
    () => toLocalDateTimeInput(settings?.voting_end_time),
    [settings?.voting_end_time]
  );

  useEffect(() => {
    if (!settings) return;
    setStartInput(savedStartInput);
    setEndInput(savedEndInput);
  }, [settings, savedStartInput, savedEndInput]);

  const status = useMemo(() => getVotingStatus(settings, now), [settings, now]);
  const statusBadge = useMemo(() => getBannerStatusBadge(status), [status]);

  const startIso = useMemo(() => fromLocalDateTimeInput(startInput), [startInput]);
  const endIso = useMemo(() => fromLocalDateTimeInput(endInput), [endInput]);

  const scheduleError = useMemo(() => {
    if (startInput && !startIso) {
      return 'Please enter a valid opening date and time.';
    }
    if (endInput && !endIso) {
      return 'Please enter a valid closing date and time.';
    }
    if (startIso && endIso && new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      return 'Closing time must be after opening time.';
    }
    return '';
  }, [startInput, endInput, startIso, endIso]);

  const pastCloseWarning = useMemo(() => {
    if (scheduleError || !endIso) return '';
    if (new Date(endIso).getTime() <= Date.now()) {
      return 'This time has already passed; voting will be closed.';
    }
    return '';
  }, [scheduleError, endIso]);

  const isScheduleDirty = startInput !== savedStartInput || endInput !== savedEndInput;

  const loadResetStats = async () => {
    if (!supabase) return;
    setLoadingResetStats(true);
    setResetStatsError('');

    try {
      const { data, error: statsError } = await supabase.rpc('get_admin_stats');
      if (statsError) throw statsError;
      setResetStats(data ?? { total_votes: 0, unique_voters: 0, contestants: 0 });
    } catch (err) {
      setResetStatsError(mapAdminDbError(err, 'Could not load current vote count.'));
    } finally {
      setLoadingResetStats(false);
    }
  };

  const handleConfirmVotingToggle = async () => {
    if (pendingVotingToggle === null || votingToggleLockRef.current) return;
    votingToggleLockRef.current = true;
    setSavingVotingToggle(true);

    try {
      const result = await update({ voting_enabled: pendingVotingToggle });
      if (result.ok) {
        setNow(new Date());
        toast.success(
          pendingVotingToggle ? 'Voting switch turned ON.' : 'Voting switch turned OFF.'
        );
        setPendingVotingToggle(null);
      } else {
        toast.error(result.error);
      }
    } finally {
      votingToggleLockRef.current = false;
      setSavingVotingToggle(false);
    }
  };

  const handleSaveSchedule = async (event) => {
    event.preventDefault();
    if (!isScheduleDirty || scheduleError || savingSchedule) return;

    setSavingSchedule(true);
    try {
      const result = await update({
        voting_start_time: startIso,
        voting_end_time: endIso,
      });

      if (result.ok) {
        setNow(new Date());
        toast.success('Voting schedule updated.');
      } else {
        toast.error(result.error);
      }
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleConfirmResultsToggle = async () => {
    if (pendingResultsToggle === null || resultsToggleLockRef.current) return;
    resultsToggleLockRef.current = true;
    setSavingResultsToggle(true);

    try {
      const result = await update({ results_visible: pendingResultsToggle });
      if (result.ok) {
        toast.success(
          pendingResultsToggle
            ? 'Results are now public on the voting page.'
            : 'Results are now hidden from the public.'
        );
        setPendingResultsToggle(null);
      } else {
        toast.error(result.error);
      }
    } finally {
      resultsToggleLockRef.current = false;
      setSavingResultsToggle(false);
    }
  };

  const openResetModal = () => {
    if (status.isOpen) return;
    setResetConfirmText('');
    setResetError('');
    setResetStats(null);
    setResetModalOpen(true);
    loadResetStats();
  };

  const closeResetModal = () => {
    if (resetting) return;
    setResetModalOpen(false);
    setResetConfirmText('');
    setResetError('');
  };

  const handleConfirmReset = async (event) => {
    event.preventDefault();
    if (resetConfirmText !== 'RESET' || resetting || resetLockRef.current || !supabase) {
      return;
    }

    resetLockRef.current = true;
    setResetting(true);
    setResetError('');

    try {
      const { data, error: rpcError } = await supabase.rpc('reset_votes', {
        p_confirmation: 'RESET',
      });

      if (rpcError) throw rpcError;

      const deletedCount = Number(data) || 0;
      toast.success(`${formatNumber(deletedCount)} votes deleted.`);
      setResetModalOpen(false);
      setResetConfirmText('');
      await reload();
    } catch (err) {
      const message = mapAdminDbError(err, 'Could not reset votes. Please try again.');
      setResetError(message);
      toast.error(message);
    } finally {
      resetLockRef.current = false;
      setResetting(false);
    }
  };

  if (loading && !settings) {
    return (
      <div className="space-y-6">
        <Card padding="lg" className="space-y-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-6 w-48" />
          </div>
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </Card>
        {[1, 2, 3].map((item) => (
          <Card key={item} padding="lg" className="space-y-3">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-4 w-full max-w-lg" />
            <Skeleton className="h-10 w-36" />
          </Card>
        ))}
      </div>
    );
  }

  if (error && !settings) {
    return (
      <Card padding="lg" className="border-error-200 bg-error-50/40">
        <h2 className="font-display text-xl font-bold text-error-700">
          Could not load voting controls
        </h2>
        <p className="mt-2 text-sm text-ink-700">{error}</p>
        <div className="mt-4">
          <Button variant="outline" onClick={reload}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* A) Voting Status Banner */}
      <Card padding="lg">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge variant={statusBadge.variant}>{statusBadge.text}</Badge>
              <h2 className="font-display text-xl font-bold text-royal-800 sm:text-2xl">
                {status.label}
              </h2>
            </div>

            {status.state === 'ended' && settings?.voting_end_time && (
              <p className="text-sm font-medium text-ink-700">
                Closed at {formatDateTime(settings.voting_end_time)}
              </p>
            )}

            {status.detail && (
              <p className="text-sm font-medium text-ink-700">{status.detail}</p>
            )}

            <p className="text-sm text-ink-500">
              Last changed: <span className="font-medium text-ink-700">{formatDateTime(settings?.updated_at)}</span>
            </p>
          </div>
        </div>

        <p className="mt-4 rounded-xl border border-gold-200 bg-cream-100/80 px-4 py-3 text-sm text-ink-700">
          Voting is accepted only when the switch is ON and the current time is inside the
          schedule (if any). The server decides, not this page.
        </p>
      </Card>

      {/* B) Master Voting Switch */}
      <Card padding="lg">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="voting-enabled-switch"
              id="voting-enabled-label"
              className="block cursor-pointer font-display text-lg font-bold text-royal-800"
            >
              Voting enabled
            </label>
            <p id="voting-enabled-desc" className="mt-1 text-sm text-ink-600">
              Turn voting ON to accept votes immediately, or turn it OFF to pause or stop all
              voting.
            </p>
            <div className="mt-2.5">
              <Badge variant={settings?.voting_enabled ? 'success' : 'neutral'}>
                Switch is {settings?.voting_enabled ? 'ON' : 'OFF'}
              </Badge>
            </div>
          </div>

          <Switch
            id="voting-enabled-switch"
            checked={Boolean(settings?.voting_enabled)}
            loading={savingVotingToggle}
            ariaLabelledBy="voting-enabled-label"
            ariaDescribedBy="voting-enabled-desc"
            onChange={(nextValue) => setPendingVotingToggle(nextValue)}
          />
        </div>
      </Card>

      {/* C) Voting Schedule (Optional) */}
      <Card padding="lg">
        <form onSubmit={handleSaveSchedule} noValidate className="space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-royal-800">
              Schedule (optional)
            </h2>
            <p className="mt-1 text-sm text-ink-600">
              Optionally set automatic opening and closing times. Leave either field blank for no
              limit on that side.
            </p>
            <p className="mt-1.5 text-xs font-medium text-ink-500">
              Times are in your device&apos;s time zone: {deviceTimeZone}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="voting-start-time"
                className="mb-1.5 block text-sm font-medium text-ink-800"
              >
                Opens at
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="voting-start-time"
                  type="datetime-local"
                  value={startInput}
                  onChange={(e) => setStartInput(e.target.value)}
                  aria-invalid={Boolean(scheduleError) || undefined}
                  aria-describedby={scheduleError ? 'schedule-error' : undefined}
                  className="min-h-[44px] w-full min-w-0 flex-1 rounded-xl border border-gold-300 bg-white px-3.5 py-2 text-sm text-ink-900 transition-colors focus:border-royal-500 focus:outline-none focus:ring-2 focus:ring-royal-500/20"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!startInput || savingSchedule}
                  onClick={() => setStartInput('')}
                  className="min-h-[44px]"
                >
                  Clear
                </Button>
              </div>
            </div>

            <div>
              <label
                htmlFor="voting-end-time"
                className="mb-1.5 block text-sm font-medium text-ink-800"
              >
                Closes at
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="voting-end-time"
                  type="datetime-local"
                  value={endInput}
                  onChange={(e) => setEndInput(e.target.value)}
                  aria-invalid={Boolean(scheduleError) || undefined}
                  aria-describedby={scheduleError ? 'schedule-error' : undefined}
                  className="min-h-[44px] w-full min-w-0 flex-1 rounded-xl border border-gold-300 bg-white px-3.5 py-2 text-sm text-ink-900 transition-colors focus:border-royal-500 focus:outline-none focus:ring-2 focus:ring-royal-500/20"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!endInput || savingSchedule}
                  onClick={() => setEndInput('')}
                  className="min-h-[44px]"
                >
                  Clear
                </Button>
              </div>
            </div>
          </div>

          {scheduleError && (
            <p
              id="schedule-error"
              role="alert"
              className="rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-sm font-medium text-error-700"
            >
              {scheduleError}
            </p>
          )}

          {pastCloseWarning && (
            <p className="rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-sm font-medium text-warning-700">
              {pastCloseWarning}
            </p>
          )}

          <div className="flex flex-col gap-3 border-t border-gold-200/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-ink-500">
              The server clock is used to enforce times. Make sure these times are correct before
              the event.
            </p>
            <Button
              type="submit"
              variant="primary"
              loading={savingSchedule}
              disabled={!isScheduleDirty || Boolean(scheduleError) || savingSchedule}
              className="w-full sm:w-auto"
            >
              Save schedule
            </Button>
          </div>
        </form>
      </Card>

      {/* D) Results Visibility */}
      <Card padding="lg">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="results-visible-switch"
                id="results-visible-label"
                className="cursor-pointer font-display text-lg font-bold text-royal-800"
              >
                Show results to the public
              </label>
              <Badge variant={settings?.results_visible ? 'success' : 'neutral'}>
                {settings?.results_visible ? 'Public' : 'Hidden'}
              </Badge>
            </div>
            <p id="results-visible-desc" className="mt-1 text-sm text-ink-600">
              Control whether voters on the public voting page can see live standings and vote
              counts.
            </p>
          </div>

          <Switch
            id="results-visible-switch"
            checked={Boolean(settings?.results_visible)}
            loading={savingResultsToggle}
            ariaLabelledBy="results-visible-label"
            ariaDescribedBy="results-visible-desc"
            onChange={(nextValue) => setPendingResultsToggle(nextValue)}
          />
        </div>
      </Card>

      {/* E) Danger Zone */}
      <Card padding="lg" className="border-error-200 bg-error-50/40">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-error-700">Danger zone</h2>
            <p className="text-sm text-ink-700">
              Resetting votes permanently deletes all cast votes while keeping every contestant
              and voting setting intact.
            </p>
            {status.isOpen && (
              <p className="text-sm font-medium text-error-700">Close voting first.</p>
            )}
          </div>

          <Button
            type="button"
            variant="danger"
            disabled={status.isOpen}
            onClick={openResetModal}
            className="w-full shrink-0 sm:w-auto"
          >
            Reset votes
          </Button>
        </div>
      </Card>

      {/* Voting Toggle Confirmation Modal */}
      <Modal
        isOpen={pendingVotingToggle !== null}
        onClose={() => {
          if (!savingVotingToggle) setPendingVotingToggle(null);
        }}
        title={pendingVotingToggle ? 'Open voting now?' : 'Close voting?'}
      >
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-ink-700">
            {pendingVotingToggle
              ? 'Open voting now? Voters will be able to vote immediately (unless a schedule restricts it).'
              : 'Close voting? No new votes will be accepted.'}
          </p>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={savingVotingToggle}
              onClick={() => setPendingVotingToggle(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={pendingVotingToggle ? 'primary' : 'danger'}
              loading={savingVotingToggle}
              onClick={handleConfirmVotingToggle}
            >
              {pendingVotingToggle ? 'Open voting' : 'Close voting'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Results Visibility Confirmation Modal */}
      <Modal
        isOpen={pendingResultsToggle !== null}
        onClose={() => {
          if (!savingResultsToggle) setPendingResultsToggle(null);
        }}
        title={
          pendingResultsToggle ? 'Show results to the public?' : 'Hide results from the public?'
        }
      >
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-ink-700">
            {pendingResultsToggle
              ? 'Results will be visible to everyone on the voting page.'
              : 'Public voters will no longer see standings or vote counts on the voting page.'}
          </p>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={savingResultsToggle}
              onClick={() => setPendingResultsToggle(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={savingResultsToggle}
              onClick={handleConfirmResultsToggle}
            >
              {pendingResultsToggle ? 'Show results' : 'Hide results'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Reset Votes Confirmation Modal */}
      <Modal isOpen={resetModalOpen} onClose={closeResetModal} title="Reset all votes">
        <form onSubmit={handleConfirmReset} className="space-y-4">
          {loadingResetStats ? (
            <div className="flex items-center gap-3 rounded-xl border border-gold-200 bg-cream-100 px-4 py-3 text-sm text-ink-700">
              <Spinner size="sm" />
              <span>Checking current vote count...</span>
            </div>
          ) : resetStatsError ? (
            <div className="space-y-2 rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-sm text-error-700">
              <p>{resetStatsError}</p>
              <Button type="button" variant="outline" size="sm" onClick={loadResetStats}>
                Retry
              </Button>
            </div>
          ) : (
            <div className="rounded-xl border border-error-200 bg-error-50 px-4 py-3">
              <p className="text-sm font-semibold text-error-700">
                This will delete {formatNumber(resetStats?.total_votes)} votes
              </p>
              <p className="mt-1 text-xs text-ink-700">
                Across {formatNumber(resetStats?.unique_voters)} unique voters. This action cannot
                be undone.
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="reset-confirm-input"
              className="mb-1.5 block text-sm font-medium text-ink-800"
            >
              Type <span className="font-mono font-bold text-error-700">RESET</span> to confirm
            </label>
            <input
              id="reset-confirm-input"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="RESET"
              aria-invalid={Boolean(resetError) || undefined}
              aria-describedby={resetError ? 'reset-error-msg' : undefined}
              className="min-h-[44px] w-full rounded-xl border border-gold-300 bg-white px-3.5 py-2 font-mono text-sm text-ink-900 placeholder:text-ink-400 focus:border-error-600 focus:outline-none focus:ring-2 focus:ring-error-600/20"
            />
          </div>

          {resetError && (
            <p id="reset-error-msg" role="alert" className="text-sm font-medium text-error-700">
              {resetError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={resetting}
              onClick={closeResetModal}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={resetting}
              disabled={
                resetConfirmText !== 'RESET' ||
                loadingResetStats ||
                Boolean(resetStatsError) ||
                resetting
              }
            >
              Delete all votes
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
