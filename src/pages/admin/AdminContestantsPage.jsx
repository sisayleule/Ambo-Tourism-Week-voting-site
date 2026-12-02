import { useCallback, useEffect, useMemo, useState } from 'react';
import ContestantFormModal from '../../components/admin/ContestantFormModal';
import DeleteContestantModal from '../../components/admin/DeleteContestantModal';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Skeleton from '../../components/ui/Skeleton';
import { CATEGORIES, categoryLabel } from '../../lib/categories';
import { supabase } from '../../lib/supabase';

function isSafeImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  );
}

function ContestantThumb({ name, profileImage }) {
  const [imgError, setImgError] = useState(false);
  const showImage = isSafeImageUrl(profileImage) && !imgError;

  if (showImage) {
    return (
      <img
        src={profileImage}
        alt={name}
        width={48}
        height={48}
        loading="lazy"
        decoding="async"
        onError={() => setImgError(true)}
        className="h-12 w-12 shrink-0 rounded-xl object-cover object-top"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-royal-100 via-cream-200 to-gold-100 font-display text-lg font-bold text-royal-800"
    >
      {name?.charAt(0)?.toUpperCase() || '?'}
    </div>
  );
}

/** Returns the next available number for a given category from the contestants list. */
function nextNumberForCategory(contestants, cat) {
  const nums = contestants
    .filter((c) => c.category === cat)
    .map((c) => c.contestant_number);
  if (nums.length === 0) return 1;
  return Math.max(...nums) + 1;
}

export default function AdminContestantsPage() {
  const [contestants, setContestants] = useState([]);
  const [voteCounts, setVoteCounts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filter: 'all' | 'male' | 'female'
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingContestant, setEditingContestant] = useState(null);
  const [deletingContestant, setDeletingContestant] = useState(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');

    try {
      const [contestantsRes, resultsRes] = await Promise.all([
        supabase
          .from('contestants')
          .select('id, category, contestant_number, name, description, profile_image, created_at')
          .order('category', { ascending: true })
          .order('contestant_number', { ascending: true }),
        supabase.rpc('get_results'),
      ]);

      if (contestantsRes.error) throw contestantsRes.error;

      setContestants(contestantsRes.data ?? []);

      if (!resultsRes.error && Array.isArray(resultsRes.data)) {
        const map = new Map();
        for (const row of resultsRes.data) {
          map.set(row.contestant_id, Number(row.vote_count) || 0);
        }
        setVoteCounts(map);
      } else {
        setVoteCounts(null);
      }
    } catch {
      setError('Could not load contestants. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Per-category next-number helper passed to the form modal
  const getNextNumberForCategory = useCallback(
    (cat) => nextNumberForCategory(contestants, cat),
    [contestants]
  );

  // Default category for "Add" button — first in CATEGORIES that has entries, else 'male'
  const defaultAddCategory = useMemo(() => {
    return CATEGORIES.find(({ value }) => contestants.some((c) => c.category === value))?.value ?? 'male';
  }, [contestants]);

  const openAddModal = () => {
    setEditingContestant(null);
    setFormModalOpen(true);
  };

  const openEditModal = (contestant) => {
    setEditingContestant(contestant);
    setFormModalOpen(true);
  };

  // Filtered list for display
  const filteredContestants = useMemo(() => {
    if (categoryFilter === 'all') return contestants;
    return contestants.filter((c) => c.category === categoryFilter);
  }, [contestants, categoryFilter]);

  const showVoteColumn = voteCounts !== null;

  // Filter tabs: All + each category that has at least one contestant
  const filterTabs = useMemo(() => {
    const populated = CATEGORIES.filter(({ value }) =>
      contestants.some((c) => c.category === value)
    );
    return [{ value: 'all', label: 'All' }, ...populated.map(({ value }) => ({ value, label: categoryLabel(value) }))];
  }, [contestants]);

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-ink-700 tabular-nums">
          {loading
            ? 'Loading contestants...'
            : `${contestants.length} ${contestants.length === 1 ? 'contestant' : 'contestants'}`}
        </p>
        <Button variant="primary" size="md" onClick={openAddModal}>
          Add contestant
        </Button>
      </div>

      {/* Category Filter */}
      {!loading && contestants.length > 0 && filterTabs.length > 2 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
          {filterTabs.map(({ value, label }) => (
            <button
              key={value}
              onClick={() => setCategoryFilter(value)}
              className={`min-h-[36px] rounded-xl border px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-royal-500 ${
                categoryFilter === value
                  ? 'border-royal-500 bg-royal-500 text-white'
                  : 'border-ink-200 bg-white text-ink-700 hover:border-royal-300 hover:bg-royal-50'
              }`}
              aria-pressed={categoryFilter === value}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((item) => (
            <Card key={item} padding="sm" className="flex items-center gap-3.5">
              <Skeleton className="h-12 w-12 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3.5 w-60 max-w-full" />
              </div>
              <Skeleton className="hidden h-9 w-24 rounded-xl sm:block" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <Card padding="lg" className="text-center">
          <h2 className="font-display text-xl font-bold text-royal-800">
            Unable to load contestants
          </h2>
          <p className="mt-2 text-sm text-ink-500">{error}</p>
          <div className="mt-5">
            <Button variant="primary" onClick={loadData}>
              Try again
            </Button>
          </div>
        </Card>
      ) : contestants.length === 0 ? (
        <EmptyState
          title="No contestants yet"
          message="Add your first pageant contestant so voters can view profiles and cast votes."
          action={
            <Button variant="primary" onClick={openAddModal}>
              Add contestant
            </Button>
          }
        />
      ) : filteredContestants.length === 0 ? (
        <EmptyState
          title={`No ${categoryLabel(categoryFilter)} contestants yet`}
          message="Switch the filter or add a contestant in this category."
        />
      ) : (
        <>
          {/* Mobile Stacked Cards */}
          <div className="space-y-3 md:hidden">
            {filteredContestants.map((contestant) => {
              const numberLabel = String(contestant.contestant_number).padStart(2, '0');
              const votes = showVoteColumn ? (voteCounts.get(contestant.id) ?? 0) : null;
              const catLabel = categoryLabel(contestant.category);

              return (
                <Card key={contestant.id} padding="sm" className="space-y-3">
                  <div className="flex items-start gap-3">
                    <ContestantThumb
                      name={contestant.name}
                      profileImage={contestant.profile_image}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="info">No. {numberLabel}</Badge>
                        <Badge variant="neutral">{catLabel}</Badge>
                        {showVoteColumn && (
                          <span className="text-xs font-semibold text-ink-500 tabular-nums">
                            {votes} {votes === 1 ? 'vote' : 'votes'}
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1.5 font-display text-base font-bold text-royal-800">
                        {contestant.name}
                      </h2>
                      {contestant.description && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-ink-500">
                          {contestant.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2 border-t border-ink-100 pt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      fullWidth
                      onClick={() => openEditModal(contestant)}
                      className="min-h-[44px]"
                    >
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      fullWidth
                      onClick={() => setDeletingContestant(contestant)}
                      className="min-h-[44px]"
                    >
                      Delete
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Desktop Table */}
          <Card padding="none" className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-gold-200/80 bg-cream-50 text-xs font-semibold tracking-wide text-ink-500 uppercase">
                    <th scope="col" className="px-4 py-3.5">Photo</th>
                    <th scope="col" className="px-4 py-3.5">No.</th>
                    <th scope="col" className="px-4 py-3.5">Category</th>
                    <th scope="col" className="px-4 py-3.5">Name</th>
                    <th scope="col" className="px-4 py-3.5">Description</th>
                    {showVoteColumn && (
                      <th scope="col" className="px-4 py-3.5 text-right">Votes</th>
                    )}
                    <th scope="col" className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100 text-sm">
                  {filteredContestants.map((contestant) => {
                    const numberLabel = String(contestant.contestant_number).padStart(2, '0');
                    const votes = showVoteColumn ? (voteCounts.get(contestant.id) ?? 0) : null;
                    const catLabel = categoryLabel(contestant.category);

                    return (
                      <tr key={contestant.id} className="transition-colors hover:bg-cream-50/70">
                        <td className="px-4 py-3">
                          <ContestantThumb
                            name={contestant.name}
                            profileImage={contestant.profile_image}
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge variant="info">No. {numberLabel}</Badge>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge variant="neutral">{catLabel}</Badge>
                        </td>
                        <td className="px-4 py-3 font-display text-base font-bold text-royal-800">
                          {contestant.name}
                        </td>
                        <td className="max-w-xs px-4 py-3 text-ink-500">
                          <p className="line-clamp-2">{contestant.description || '—'}</p>
                        </td>
                        {showVoteColumn && (
                          <td className="px-4 py-3 text-right font-semibold text-royal-800 tabular-nums whitespace-nowrap">
                            {votes}
                          </td>
                        )}
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEditModal(contestant)}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setDeletingContestant(contestant)}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* Add / Edit Modal */}
      <ContestantFormModal
        isOpen={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        contestant={editingContestant}
        defaultCategory={defaultAddCategory}
        getNextNumberForCategory={getNextNumberForCategory}
        onSaved={loadData}
      />

      {/* Delete Confirmation Modal */}
      <DeleteContestantModal
        isOpen={Boolean(deletingContestant)}
        onClose={() => setDeletingContestant(null)}
        contestant={deletingContestant}
        voteCount={
          deletingContestant && voteCounts !== null
            ? (voteCounts.get(deletingContestant.id) ?? 0)
            : null
        }
        onDeleted={loadData}
      />
    </div>
  );
}
