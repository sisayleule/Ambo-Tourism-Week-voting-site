import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminThumb from '../../components/admin/AdminThumb';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Skeleton from '../../components/ui/Skeleton';
import { useAdminSettings } from '../../hooks/useAdminSettings';
import { usePolling } from '../../hooks/usePolling';
import { mapAdminDbError } from '../../lib/adminErrors';
import { CATEGORIES, categoryLabel, groupByCategory } from '../../lib/categories';
import { formatNumber, formatPercent, formatTimeAgo } from '../../lib/format';
import { getBarColor } from '../../lib/resultColors';
import { supabase } from '../../lib/supabase';
import { getVotingStatus } from '../../lib/votingStatus';

function getShortStatusLabel(status) {
  switch (status.state) {
    case 'open':      return 'Open';
    case 'scheduled': return 'Scheduled';
    case 'ended':     return 'Ended';
    case 'closed':    return 'Closed';
    default:          return 'Unavailable';
  }
}

/**
 * Top-3 mini list for a single category.
 */
function CategoryTop3({ catLabel, rows }) {
  if (rows.length === 0) return null;

  const top3 = rows.slice(0, 3);
  const catTotal = rows.reduce((s, r) => s + (Number(r.vote_count) || 0), 0);
  const leaderVotes = top3.reduce(
    (max, r) => Math.max(max, Number(r.vote_count) || 0),
    0
  );

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-500">
        {catLabel}
      </h3>
      {top3.map((row) => {
        const rank = Number(row.rank) || 0;
        const votes = Number(row.vote_count) || 0;
        const isFirst = rank === 1 && votes > 0;
        const barWidth = leaderVotes > 0 ? Math.max(0, (votes / leaderVotes) * 100) : 0;
        const barColor = getBarColor(votes, leaderVotes);

        return (
          <div
            key={row.contestant_id}
            className="space-y-2 rounded-xl border border-gold-200/70 bg-cream-50/40 p-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                    isFirst
                      ? 'border border-gold-300 bg-gold-100 text-gold-700'
                      : 'bg-cream-200 text-royal-800'
                  }`}
                >
                  #{rank}
                </span>
                <AdminThumb name={row.name} profileImage={row.profile_image} size="sm" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">
                    No. {String(row.contestant_number).padStart(2, '0')}
                  </p>
                  <p className="truncate font-semibold text-royal-900">{row.name}</p>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-bold tabular-nums text-royal-900">
                  {formatNumber(votes)}
                </p>
                <p className="text-xs font-medium tabular-nums text-ink-500">
                  {formatPercent(votes, catTotal)}
                </p>
              </div>
            </div>

            <div
              aria-hidden="true"
              className="h-2 w-full overflow-hidden rounded-full bg-cream-200"
            >
              <div
                aria-label={`${row.name}: ${votes} ${votes === 1 ? 'vote' : 'votes'}, ${formatPercent(votes, catTotal)}`}
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${barWidth}%`, backgroundColor: barColor ?? 'transparent' }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function AdminDashboardPage() {
  const { settings, loading: settingsLoading } = useAdminSettings();

  const [stats, setStats] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [, setTimeTick] = useState(0);

  const inFlightRef = useRef(false);
  const hasLoadedRef = useRef(false);

  const fetchOverview = useCallback(async ({ manual = false } = {}) => {
    if (!supabase || inFlightRef.current) return;

    inFlightRef.current = true;
    if (hasLoadedRef.current) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    if (manual) setError('');

    try {
      const [statsRes, resultsRes] = await Promise.all([
        supabase.rpc('get_admin_stats'),
        supabase.rpc('get_results'),
      ]);

      if (statsRes.error) throw statsRes.error;
      if (resultsRes.error) throw resultsRes.error;

      setStats(statsRes.data ?? { total_votes: 0, unique_voters: 0, contestants: 0 });
      setResults(Array.isArray(resultsRes.data) ? resultsRes.data : []);
      setLastUpdated(new Date());
      setError('');
      hasLoadedRef.current = true;
    } catch (err) {
      setError(mapAdminDbError(err, 'Could not load dashboard overview.'));
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  usePolling(() => {
    fetchOverview();
  }, 30_000, true);

  useEffect(() => {
    if (!lastUpdated) return undefined;
    const timer = setInterval(() => {
      setTimeTick((tick) => tick + 1);
    }, 10_000);
    return () => clearInterval(timer);
  }, [lastUpdated]);

  const votingStatus = useMemo(() => getVotingStatus(settings), [settings]);
  const totalVotes = Number(stats?.total_votes) || 0;
  const uniqueVoters = Number(stats?.unique_voters) || 0;
  const contestantCount = Number(stats?.contestants) || results.length;

  // Group results by category, keep display order
  const grouped = useMemo(() => groupByCategory(results), [results]);
  const populatedCategories = CATEGORIES.filter(({ value }) => grouped.has(value));

  if (loading && !hasLoadedRef.current) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-10 w-24" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <Card key={item} padding="md" className="space-y-3">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3 w-32" />
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card padding="lg" className="space-y-3 lg:col-span-2">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </Card>
          <Card padding="lg" className="space-y-3">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </Card>
        </div>
      </div>
    );
  }

  if (error && !hasLoadedRef.current) {
    return (
      <Card padding="lg" className="border-error-200 bg-error-50/40">
        <h2 className="font-display text-xl font-bold text-error-700">
          Could not load dashboard
        </h2>
        <p className="mt-2 text-sm text-ink-700">{error}</p>
        <div className="mt-4">
          <Button variant="outline" onClick={() => fetchOverview({ manual: true })}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Status & Manual Refresh Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium text-ink-500">
          Last updated: {formatTimeAgo(lastUpdated)} · Auto-refreshes every 30s
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={refreshing}
          onClick={() => fetchOverview({ manual: true })}
          className="min-h-[44px]"
        >
          Refresh
        </Button>
      </div>

      {error && hasLoadedRef.current && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700"
        >
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fetchOverview({ manual: true })}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Four Overview Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card padding="md">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Total votes</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-royal-800">
            {formatNumber(totalVotes)}
          </p>
          <p className="mt-1 text-xs text-ink-500">Votes recorded across all contestants</p>
        </Card>
        <Card padding="md">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Unique voters</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-royal-800">
            {formatNumber(uniqueVoters)}
          </p>
          <p className="mt-1 text-xs text-ink-500">Signed-in voters who cast at least 1 vote</p>
        </Card>
        <Card padding="md">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Contestants</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-royal-800">
            {formatNumber(contestantCount)}
          </p>
          <p className="mt-1 text-xs text-ink-500">Active pageant entries</p>
        </Card>
        <Card padding="md">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Voting status</p>
          {settingsLoading ? (
            <Skeleton className="mt-3 h-7 w-24" />
          ) : (
            <div className="mt-2.5 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={votingStatus.badgeVariant}>
                  {getShortStatusLabel(votingStatus)}
                </Badge>
                <Badge variant={settings?.results_visible ? 'success' : 'neutral'}>
                  Results: {settings?.results_visible ? 'Public' : 'Hidden'}
                </Badge>
              </div>
              <p className="text-xs leading-snug text-ink-600">{votingStatus.label}</p>
            </div>
          )}
        </Card>
      </div>

      {/* Top 3 per category + Quick Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card padding="lg" className="lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-royal-800">Top 3 standings</h2>
              <p className="text-xs text-ink-500">Live snapshot — per category</p>
            </div>
            <Link
              to="/admin/results"
              className="text-sm font-medium text-royal-600 underline-offset-2 hover:text-royal-800 hover:underline focus-visible:outline-2 focus-visible:outline-royal-500"
            >
              View full results
            </Link>
          </div>

          {results.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gold-300 bg-cream-50/60 px-4 py-8 text-center">
              <p className="text-sm font-medium text-ink-700">No contestants added yet.</p>
              <Link
                to="/admin/contestants"
                className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-royal-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-royal-700"
              >
                Manage contestants
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              {totalVotes === 0 && (
                <p className="rounded-xl border border-gold-200 bg-cream-100/80 px-3.5 py-2 text-xs font-medium text-ink-700">
                  No votes have been cast yet.
                </p>
              )}
              {populatedCategories.map(({ value }) => (
                <CategoryTop3
                  key={value}
                  catLabel={categoryLabel(value)}
                  rows={grouped.get(value) ?? []}
                />
              ))}
            </div>
          )}
        </Card>

        <Card padding="lg" className="flex flex-col justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-royal-800">Quick actions</h2>
            <p className="mt-1 text-sm text-ink-600">
              Jump directly to contestants, voting controls, or live standings.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <Link
              to="/admin/contestants"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-royal-500 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-royal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-500"
            >
              Manage contestants
            </Link>
            <Link
              to="/admin/voting"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-royal-200 bg-white px-4 py-2.5 text-sm font-medium text-royal-700 transition-colors hover:border-royal-300 hover:bg-royal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-500"
            >
              Voting controls
            </Link>
            <Link
              to="/admin/results"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-gold-500 px-4 py-2.5 text-sm font-medium text-royal-900 shadow-sm transition-colors hover:bg-gold-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-500"
            >
              View results
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
