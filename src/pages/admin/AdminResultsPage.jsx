import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminThumb from '../../components/admin/AdminThumb';
import Switch from '../../components/admin/Switch';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Skeleton from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { useAdminSettings } from '../../hooks/useAdminSettings';
import { usePolling } from '../../hooks/usePolling';
import { mapAdminDbError } from '../../lib/adminErrors';
import { CATEGORIES, categoryLabel, groupByCategory } from '../../lib/categories';
import { formatNumber, formatPercent, formatTimeAgo } from '../../lib/format';
import { getBarColor } from '../../lib/resultColors';
import { supabase } from '../../lib/supabase';
import { getVotingStatus } from '../../lib/votingStatus';

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getLocalDateStamp() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Leader/winner highlight card for a single category.
 * topRows = all rows from that category whose rank === 1 and vote_count > 0.
 */
function CategoryHighlightCard({ catLabel, topRows, totalVotesInCategory, isFinalResultState }) {
  if (topRows.length === 0) return null;

  if (topRows.length === 1) {
    const leader = topRows[0];
    return (
      <Card
        padding="lg"
        className="border-gold-400 bg-gradient-to-br from-gold-50/80 via-white to-cream-100"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <AdminThumb name={leader.name} profileImage={leader.profile_image} size="lg" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span aria-hidden="true" className="text-xl leading-none">🏆</span>
                <Badge variant="warning">
                  {isFinalResultState ? `${catLabel}: Winner` : `${catLabel}: Current leader`}
                </Badge>
                <span className="text-xs font-semibold uppercase tracking-wider text-royal-700">
                  No. {String(leader.contestant_number).padStart(2, '0')}
                </span>
              </div>
              <h2 className="truncate font-display text-2xl font-bold text-royal-900">
                {leader.name}
              </h2>
            </div>
          </div>
          <div className="flex items-baseline gap-3 sm:flex-col sm:items-end sm:gap-0.5">
            <p className="font-display text-3xl font-bold tabular-nums text-royal-900">
              {formatNumber(leader.vote_count)}{' '}
              <span className="text-sm font-sans font-medium text-ink-600">votes</span>
            </p>
            <p className="text-sm font-semibold tabular-nums text-gold-700">
              {formatPercent(leader.vote_count, totalVotesInCategory)} of {catLabel.toLowerCase()} votes
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card
      padding="lg"
      className="border-gold-400 bg-gradient-to-br from-gold-50/80 via-white to-cream-100"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span aria-hidden="true" className="text-xl leading-none">🏆</span>
          <Badge variant="warning">Tie</Badge>
          <h2 className="font-display text-xl font-bold text-royal-900">
            {catLabel}: Tied for 1st ({topRows.length} contestants)
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {topRows.map((leader) => (
            <div
              key={leader.contestant_id}
              className="flex items-center justify-between gap-3 rounded-xl border border-gold-300 bg-white/90 p-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <AdminThumb name={leader.name} profileImage={leader.profile_image} size="md" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-royal-700">
                    No. {String(leader.contestant_number).padStart(2, '0')}
                  </p>
                  <p className="truncate font-display text-base font-bold text-royal-900">
                    {leader.name}
                  </p>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-bold tabular-nums text-royal-900">
                  {formatNumber(leader.vote_count)}
                </p>
                <p className="text-xs font-medium tabular-nums text-gold-700">
                  {formatPercent(leader.vote_count, totalVotesInCategory)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

/**
 * Ranked standings table/list for a single category.
 */
function CategoryStandingsSection({ catLabel, rows, isFinalResultState }) {
  const catTotal = rows.reduce((sum, r) => sum + (Number(r.vote_count) || 0), 0);
  const leaderVotes = rows.reduce(
    (max, r) => Math.max(max, Number(r.vote_count) || 0),
    0
  );

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="border-b border-gold-200/80 px-4 py-4 sm:px-6">
        <h2 className="font-display text-lg font-bold text-royal-800">
          {catLabel} Standings ({rows.length})
        </h2>
      </div>

      {/* Mobile list */}
      <div className="divide-y divide-gold-100 md:hidden">
        {rows.map((row) => {
          const rank = Number(row.rank) || 0;
          const votes = Number(row.vote_count) || 0;
          const isFirst = rank === 1 && votes > 0;
          const barWidth = leaderVotes > 0 ? Math.max(0, (votes / leaderVotes) * 100) : 0;
          const barColor = getBarColor(votes, leaderVotes);

          return (
            <div key={row.contestant_id} className="space-y-2.5 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                      isFirst
                        ? 'bg-gold-100 text-gold-700 border border-gold-300'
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
                  <p className="text-base font-bold tabular-nums text-royal-900">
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

      {/* Desktop table */}
      <div className="hidden md:block">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-gold-200/80 bg-cream-100/70 text-xs font-semibold uppercase tracking-wider text-ink-600">
              <th className="py-3 pl-6 pr-3 w-20">Rank</th>
              <th className="py-3 px-3">Contestant</th>
              <th className="py-3 px-3 w-48">Distribution</th>
              <th className="py-3 px-3 text-right w-28">Votes</th>
              <th className="py-3 pl-3 pr-6 text-right w-24">Share</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gold-100">
            {rows.map((row) => {
              const rank = Number(row.rank) || 0;
              const votes = Number(row.vote_count) || 0;
              const isFirst = rank === 1 && votes > 0;
              const barWidth = leaderVotes > 0 ? Math.max(0, (votes / leaderVotes) * 100) : 0;
              const barColor = getBarColor(votes, leaderVotes);

              return (
                <tr key={row.contestant_id} className="hover:bg-cream-50/60">
                  <td className="py-3.5 pl-6 pr-3">
                    <span
                      className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg px-2 text-xs font-bold tabular-nums ${
                        isFirst
                          ? 'border border-gold-300 bg-gold-100 text-gold-700'
                          : 'bg-cream-200 text-royal-800'
                      }`}
                    >
                      #{rank}
                    </span>
                  </td>
                  <td className="py-3.5 px-3">
                    <div className="flex items-center gap-3">
                      <AdminThumb name={row.name} profileImage={row.profile_image} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">
                          No. {String(row.contestant_number).padStart(2, '0')}
                        </p>
                        <p className="truncate font-semibold text-royal-900">{row.name}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-3">
                    <div
                      aria-hidden="true"
                      className="h-2.5 w-full overflow-hidden rounded-full bg-cream-200"
                    >
                      <div
                        aria-label={`${row.name}: ${votes} ${votes === 1 ? 'vote' : 'votes'}, ${formatPercent(votes, catTotal)}`}
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${barWidth}%`, backgroundColor: barColor ?? 'transparent' }}
                      />
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-right font-semibold tabular-nums text-royal-900">
                    {formatNumber(votes)}
                  </td>
                  <td className="py-3.5 pl-3 pr-6 text-right text-sm font-medium tabular-nums text-ink-600">
                    {formatPercent(votes, catTotal)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function AdminResultsPage() {
  const { settings, loading: settingsLoading } = useAdminSettings();
  const toast = useToast();

  const [stats, setStats] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [, setTimeTick] = useState(0);

  const inFlightRef = useRef(false);
  const hasLoadedRef = useRef(false);

  const fetchResultsAndStats = useCallback(async ({ manual = false } = {}) => {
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
      setError(mapAdminDbError(err, 'Could not load results. Please try again.'));
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchResultsAndStats();
  }, [fetchResultsAndStats]);

  usePolling(() => {
    fetchResultsAndStats();
  }, 15_000, autoRefresh);

  useEffect(() => {
    if (!lastUpdated) return undefined;
    const timer = setInterval(() => {
      setTimeTick((tick) => tick + 1);
    }, 10_000);
    return () => clearInterval(timer);
  }, [lastUpdated]);

  const totalVotes = Number(stats?.total_votes) || 0;
  const uniqueVoters = Number(stats?.unique_voters) || 0;
  const contestantCount = Number(stats?.contestants) || results.length;

  const votingStatus = useMemo(() => getVotingStatus(settings), [settings]);
  const isFinalResultState =
    votingStatus.state === 'ended' || votingStatus.state === 'closed';

  // Group results by category in display order
  const grouped = useMemo(() => groupByCategory(results), [results]);
  const populatedCategories = CATEGORIES.filter(({ value }) => grouped.has(value));

  const handleDownloadCsv = () => {
    if (results.length === 0) return;

    const header = ['Category', 'Rank', 'Contestant Number', 'Name', 'Votes', 'Percentage']
      .map(escapeCsvCell)
      .join(',');

    const lines = results.map((row) => {
      const catRows = grouped.get(row.category) ?? [];
      const catTotal = catRows.reduce((s, r) => s + (Number(r.vote_count) || 0), 0);
      const votes = Number(row.vote_count) || 0;
      return [
        categoryLabel(row.category),
        Number(row.rank) || 0,
        Number(row.contestant_number) || 0,
        row.name ?? '',
        votes,
        formatPercent(votes, catTotal),
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csvContent = `\uFEFF${[header, ...lines].join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pageant-results-${getLocalDateStamp()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('CSV exported.');
  };

  if (loading && !hasLoadedRef.current) {
    return (
      <div className="space-y-6">
        <Card padding="md" className="flex flex-wrap items-center justify-between gap-4">
          <Skeleton className="h-6 w-44" />
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-9 w-28" />
          </div>
        </Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <Card key={item} padding="md" className="space-y-2.5">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-8 w-20" />
            </Card>
          ))}
        </div>
        <Card padding="lg" className="space-y-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-16 w-full" />
        </Card>
        <Card padding="lg" className="space-y-3">
          {[1, 2, 3, 4].map((row) => (
            <Skeleton key={row} className="h-14 w-full" />
          ))}
        </Card>
      </div>
    );
  }

  if (error && !hasLoadedRef.current) {
    return (
      <Card padding="lg" className="border-error-200 bg-error-50/40">
        <h2 className="font-display text-xl font-bold text-error-700">Could not load results</h2>
        <p className="mt-2 text-sm text-ink-700">{error}</p>
        <div className="mt-4">
          <Button variant="outline" onClick={() => fetchResultsAndStats({ manual: true })}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Controls */}
      <Card padding="md">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            {!settingsLoading && (
              <Badge variant={settings?.results_visible ? 'success' : 'neutral'}>
                {settings?.results_visible ? 'Public to voters' : 'Hidden from voters'}
              </Badge>
            )}
            <Link
              to="/admin/voting"
              className="text-sm font-medium text-royal-600 underline-offset-2 hover:text-royal-800 hover:underline focus-visible:outline-2 focus-visible:outline-royal-500"
            >
              Change visibility
            </Link>
            <span className="text-ink-300" aria-hidden="true">•</span>
            <span className="text-xs font-medium text-ink-500">
              Last updated: {formatTimeAgo(lastUpdated)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="auto-refresh-switch"
                className="cursor-pointer text-sm font-medium text-ink-700"
              >
                Auto-refresh (15s)
              </label>
              <Switch
                id="auto-refresh-switch"
                checked={autoRefresh}
                onChange={setAutoRefresh}
                ariaLabel="Toggle 15 second auto-refresh"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={refreshing}
              onClick={() => fetchResultsAndStats({ manual: true })}
              className="min-h-[44px]"
            >
              Refresh
            </Button>
            <Button
              type="button"
              variant="accent"
              size="sm"
              disabled={results.length === 0}
              onClick={handleDownloadCsv}
              className="min-h-[44px]"
            >
              Download CSV
            </Button>
          </div>
        </div>
      </Card>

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
            onClick={() => fetchResultsAndStats({ manual: true })}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Overall Summary Cards (unchanged) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card padding="md">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Total votes</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-royal-800">
            {formatNumber(totalVotes)}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Unique voters</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-royal-800">
            {formatNumber(uniqueVoters)}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Contestants</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-royal-800">
            {formatNumber(contestantCount)}
          </p>
        </Card>
      </div>

      {results.length === 0 ? (
        <EmptyState
          icon="👑"
          title="No contestants yet"
          message="Add contestants first to track standings and export pageant results."
          action={
            <Link
              to="/admin/contestants"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-royal-500 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-royal-700"
            >
              Add contestants first
            </Link>
          }
        />
      ) : (
        <div className="space-y-8">
          {populatedCategories.map(({ value }) => {
            const catRows = grouped.get(value);
            const catTotal = catRows.reduce((s, r) => s + (Number(r.vote_count) || 0), 0);
            const topRows = catRows.filter(
              (r) => Number(r.rank) === 1 && Number(r.vote_count) > 0
            );
            const catLabel = categoryLabel(value);

            return (
              <div key={value} className="space-y-4">
                {/* Per-category highlight card */}
                {catTotal === 0 ? (
                  <Card padding="lg">
                    <h2 className="font-display text-xl font-bold text-royal-800">
                      {catLabel}: No votes yet
                    </h2>
                    <p className="mt-1.5 text-sm text-ink-600">
                      Standings will appear here once voters cast their first votes.
                    </p>
                  </Card>
                ) : (
                  <CategoryHighlightCard
                    catLabel={catLabel}
                    topRows={topRows}
                    totalVotesInCategory={catTotal}
                    isFinalResultState={isFinalResultState}
                  />
                )}

                {/* Per-category ranked standings */}
                <CategoryStandingsSection
                  catLabel={catLabel}
                  rows={catRows}
                  isFinalResultState={isFinalResultState}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
