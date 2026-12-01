import { useCallback, useEffect, useMemo, useState } from 'react';
import ContestantFormModal from '../../components/admin/ContestantFormModal';
import DeleteContestantModal from '../../components/admin/DeleteContestantModal';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Skeleton from '../../components/ui/Skeleton';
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

export default function AdminContestantsPage() {
  const [contestants, setContestants] = useState([]);
  const [voteCounts, setVoteCounts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
          .select('id, contestant_number, name, description, profile_image, created_at')
          .order('contestant_number', { ascending: true }),
        supabase.rpc('get_results'),
      ]);

      if (contestantsRes.error) {
        throw contestantsRes.error;
      }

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

  const nextAvailableNumber = useMemo(() => {
    if (contestants.length === 0) return 1;
    const maxNum = contestants.reduce(
      (max, item) => (item.contestant_number > max ? item.contestant_number : max),
      0
    );
    return maxNum + 1;
  }, [contestants]);

  const openAddModal = () => {
    setEditingContestant(null);
    setFormModalOpen(true);
  };

  const openEditModal = (contestant) => {
    setEditingContestant(contestant);
    setFormModalOpen(true);
  };

  const showVoteColumn = voteCounts !== null;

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
      ) : (
        <>
          {/* Mobile Stacked Cards */}
          <div className="space-y-3 md:hidden">
            {contestants.map((contestant) => {
              const numberLabel = String(contestant.contestant_number).padStart(2, '0');
              const votes = showVoteColumn ? (voteCounts.get(contestant.id) ?? 0) : null;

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
                    <th scope="col" className="px-4 py-3.5">
                      Photo
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      No.
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Name
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Description
                    </th>
                    {showVoteColumn && (
                      <th scope="col" className="px-4 py-3.5 text-right">
                        Votes
                      </th>
                    )}
                    <th scope="col" className="px-4 py-3.5 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100 text-sm">
                  {contestants.map((contestant) => {
                    const numberLabel = String(contestant.contestant_number).padStart(2, '0');
                    const votes = showVoteColumn ? (voteCounts.get(contestant.id) ?? 0) : null;

                    return (
                      <tr
                        key={contestant.id}
                        className="transition-colors hover:bg-cream-50/70"
                      >
                        <td className="px-4 py-3">
                          <ContestantThumb
                            name={contestant.name}
                            profileImage={contestant.profile_image}
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge variant="info">No. {numberLabel}</Badge>
                        </td>
                        <td className="px-4 py-3 font-display text-base font-bold text-royal-800">
                          {contestant.name}
                        </td>
                        <td className="max-w-xs px-4 py-3 text-ink-500">
                          <p className="line-clamp-2">
                            {contestant.description || '—'}
                          </p>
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
        defaultNumber={nextAvailableNumber}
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
