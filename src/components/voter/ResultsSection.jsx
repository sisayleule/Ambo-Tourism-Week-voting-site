import { useCallback, useEffect, useState } from 'react';
import { CATEGORIES, categoryLabel, groupByCategory } from '../../lib/categories';
import { getBarColor } from '../../lib/resultColors';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import Button from '../ui/Button';
import Card from '../ui/Card';
import EmptyState from '../ui/EmptyState';
import Skeleton from '../ui/Skeleton';

function isSafeImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  );
}

function ResultAvatar({ name, profileImage }) {
  const [imgError, setImgError] = useState(false);
  const showImage = isSafeImageUrl(profileImage) && !imgError;

  if (showImage) {
    return (
      <img
        src={profileImage}
        alt={name}
        width={44}
        height={44}
        loading="lazy"
        decoding="async"
        onError={() => setImgError(true)}
        className="h-11 w-11 shrink-0 rounded-xl object-cover object-top"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-royal-100 via-cream-200 to-gold-100 font-display text-lg font-bold text-royal-800"
    >
      {name?.charAt(0)?.toUpperCase() || '?'}
    </div>
  );
}

/**
 * Ranked list for a single category.
 * percentages are computed within the category (share of that category's votes).
 */
function CategoryResultList({ rows, catLabel }) {
  const catTotal = rows.reduce((sum, r) => sum + (Number(r.vote_count) || 0), 0);
  const leaderVotes = rows.reduce(
    (max, r) => Math.max(max, Number(r.vote_count) || 0),
    0
  );

  return (
    <div>
      <h3 className="mb-3 font-display text-base font-bold text-royal-800 sm:text-lg">
        {catLabel}
      </h3>
      <ul className="space-y-3">
        {rows.map((row) => {
          const rank = Number(row.rank) || 0;
          const votes = Number(row.vote_count) || 0;
          const isFirst = rank === 1 && votes > 0;
          const numberLabel = String(row.contestant_number).padStart(2, '0');

          // Bar width: proportion relative to category leader
          const barWidth =
            leaderVotes > 0 ? Math.max(0, (votes / leaderVotes) * 100) : 0;

          // Traffic-light fill color (null = no fill)
          const barColor = getBarColor(votes, leaderVotes);

          // Percentage within this category
          const pct =
            catTotal > 0 && votes > 0
              ? `${((votes / catTotal) * 100).toFixed(1)}%`
              : '0.0%';

          return (
            <li
              key={row.contestant_id}
              className={`rounded-xl border p-3 sm:p-4 ${
                isFirst
                  ? 'border-gold-400 bg-gold-50/70'
                  : 'border-ink-100 bg-cream-50/60'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold tabular-nums ${
                    isFirst
                      ? 'bg-gold-500 text-royal-900'
                      : 'bg-royal-50 text-royal-800'
                  }`}
                >
                  {isFirst ? '🏆' : `#${rank}`}
                </div>

                <ResultAvatar name={row.name} profileImage={row.profile_image} />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <p className="truncate font-display text-base font-bold text-royal-800">
                      <span className="mr-1.5 font-sans text-xs font-semibold text-ink-500">
                        No. {numberLabel}
                      </span>
                      {row.name}
                    </p>
                    <p className="shrink-0 text-sm font-semibold text-royal-800 tabular-nums">
                      {votes} {votes === 1 ? 'vote' : 'votes'}
                    </p>
                  </div>

                  {/* Traffic-light bar */}
                  <div
                    className="mt-2 h-2 w-full overflow-hidden rounded-full bg-ink-100"
                    role="presentation"
                  >
                    <div
                      aria-label={`${row.name}: ${votes} ${votes === 1 ? 'vote' : 'votes'}, ${pct}`}
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${barWidth}%`,
                        backgroundColor: barColor ?? 'transparent',
                      }}
                    />
                  </div>

                  <p className="mt-1 text-right text-xs font-medium tabular-nums text-ink-500">
                    {pct}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function ResultsSection() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [hiddenByServer, setHiddenByServer] = useState(false);

  const loadResults = useCallback(async (isManualRefresh = false) => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const { data, error: rpcError } = await supabase.rpc('get_results');
      if (rpcError) {
        if (rpcError.message?.includes('RESULTS_HIDDEN')) {
          setHiddenByServer(true);
          return;
        }
        throw rpcError;
      }

      setHiddenByServer(false);
      setRows(Array.isArray(data) ? data : []);
    } catch {
      setError('Unable to load results right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadResults(false);
  }, [loadResults]);

  if (hiddenByServer) return null;

  // Group by category in CATEGORIES display order
  const grouped = groupByCategory(rows);
  const populatedCategories = CATEGORIES.filter(({ value }) => grouped.has(value));

  return (
    <section aria-label="Public results" className="pt-2">
      <Card padding="md">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gold-200/80 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-royal-800 sm:text-2xl">
              Live Results
            </h2>
            <p className="mt-0.5 text-sm text-ink-500">Official vote standings</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadResults(true)}
            loading={refreshing}
            className="min-h-[44px]"
          >
            Refresh
          </Button>
        </div>

        {loading ? (
          <div className="mt-4 space-y-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="flex items-center gap-3 rounded-xl border border-ink-100 p-3"
              >
                <Skeleton className="h-8 w-8 rounded-lg" />
                <Skeleton className="h-11 w-11 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-2.5 w-full rounded-full" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="mt-4 rounded-xl border border-error-200 bg-error-50 p-4 text-center">
            <p className="text-sm text-error-700">{error}</p>
            <div className="mt-3">
              <Button variant="outline" size="sm" onClick={() => loadResults(true)}>
                Try again
              </Button>
            </div>
          </div>
        ) : rows.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No results yet"
              message="Contestant standings will appear here once contestants are added."
            />
          </div>
        ) : (
          <div className="mt-4 space-y-8">
            {populatedCategories.map(({ value }) => (
              <CategoryResultList
                key={value}
                rows={grouped.get(value)}
                catLabel={categoryLabel(value)}
              />
            ))}
          </div>
        )}
      </Card>
    </section>
  );
}
