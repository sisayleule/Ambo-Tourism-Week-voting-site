import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import ContestantCard from '../../components/voter/ContestantCard';
import OfflineBanner from '../../components/voter/OfflineBanner';
import VoterAuthBar from '../../components/voter/VoterAuthBar';
import VotingStatusBanner from '../../components/voter/VotingStatusBanner';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import Skeleton from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import { useContestants } from '../../hooks/useContestants';
import { useMyVotes } from '../../hooks/useMyVotes';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useVotingSettings } from '../../hooks/useVotingSettings';
import { isAuthOrJwtError, SESSION_EXPIRED_MESSAGE } from '../../lib/authErrors';
import { CATEGORIES, categoryLabel, groupByCategory } from '../../lib/categories';
import {
  CAMPUS_NAME,
  EVENT_NAME,
  EVENT_TAGLINE,
  HOW_VOTING_WORKS,
  UNIVERSITY_NAME,
} from '../../lib/config';
import { supabase } from '../../lib/supabase';
import {
  getVoteMessage,
  OFFLINE_VOTE_MESSAGE,
  VOTE_TIMEOUT_ERROR_MESSAGE,
} from '../../lib/voteMessages';
import { isVotingCurrentlyOpen } from '../../lib/votingStatus';

const ResultsSection = lazy(() => import('../../components/voter/ResultsSection'));

const VOTE_TIMEOUT_MS = 15_000;

function withTimeout(promise, ms) {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error('VOTE_REQUEST_TIMEOUT'));
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timerId);
  });
}

function ContestantSkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
      {/* 3 cards shown on mobile (single column); all 6 shown from sm up */}
      {[1, 2, 3, 4, 5, 6].map((item) => (
        <Card
          key={item}
          padding="sm"
          className={`flex flex-col justify-between${item > 3 ? ' hidden sm:flex' : ''}`}
        >
          <div>
            {/* Portrait ratio on mobile, square on sm+ — matches ContestantCard */}
            <Skeleton className="aspect-[4/5] sm:aspect-square w-full rounded-xl" />
            <div className="mt-3 space-y-2">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-full" />
            </div>
          </div>
          <div className="mt-4">
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
        </Card>
      ))}
    </div>
  );
}

function ResultsSectionFallback() {
  return (
    <section aria-label="Loading public results" className="pt-2">
      <Card padding="md" className="space-y-3">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
      </Card>
    </section>
  );
}

/**
 * Segmented tab switch for Men / Women.
 * Shows nothing (just a heading) when only one category has contestants.
 */
function CategoryTabs({ grouped, activeCategory, onSelect }) {
  const categories = CATEGORIES.filter(({ value }) => grouped.has(value));

  // Single category — render a plain heading, no switch needed
  if (categories.length <= 1) {
    const { label } = categories[0] ?? { label: '' };
    return (
      <h2 className="font-display text-lg font-bold text-royal-800">{label}</h2>
    );
  }

  const handleKeyDown = (e, currentIndex) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      const next = (currentIndex + dir + categories.length) % categories.length;
      onSelect(categories[next].value);
    }
  };

  return (
    <div
      role="tablist"
      aria-label="Contestant categories"
      className="flex gap-1 rounded-2xl border border-gold-200/80 bg-cream-100/70 p-1"
    >
      {categories.map(({ value, label }, idx) => {
        const count = grouped.get(value)?.length ?? 0;
        const isActive = value === activeCategory;
        return (
          <button
            key={value}
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onSelect(value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-royal-500 ${
              isActive
                ? 'bg-white text-royal-800 shadow-sm'
                : 'text-ink-600 hover:bg-white/60 hover:text-royal-700'
            }`}
          >
            {label}
            <span
              className={`inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1 text-xs tabular-nums ${
                isActive
                  ? 'bg-royal-100 text-royal-700'
                  : 'bg-ink-100 text-ink-500'
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default function HomePage() {
  const toast = useToast();
  const { user, signInWithGoogle, signOut } = useAuth();
  const isOnline = useOnlineStatus();

  const {
    contestants,
    loading: contestantsLoading,
    error: contestantsError,
    reload: reloadContestants,
  } = useContestants();

  const {
    settings,
    loading: settingsLoading,
    error: settingsError,
    reload: reloadSettings,
  } = useVotingSettings();

  const { votedIds, markVoted, reload: reloadMyVotes } = useMyVotes(user);

  const [confirmContestant, setConfirmContestant] = useState(null);
  const [inFlightIds, setInFlightIds] = useState(() => new Set());
  const inFlightRef = useRef(new Set());
  const isMountedRef = useRef(true);

  // Active category tab — default to first category that has contestants
  const [activeCategory, setActiveCategory] = useState(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Group contestants by category
  const grouped = groupByCategory(contestants);

  // Pick a valid default tab once contestants load
  useEffect(() => {
    if (contestants.length === 0) return;
    setActiveCategory((prev) => {
      // Keep the current tab if it still has contestants
      if (prev && grouped.has(prev)) return prev;
      // Otherwise default to the first category that has contestants
      return CATEGORIES.find(({ value }) => grouped.has(value))?.value ?? null;
    });
  }, [contestants]); // eslint-disable-line react-hooks/exhaustive-deps

  const visibleContestants = activeCategory ? (grouped.get(activeCategory) ?? []) : [];

  const isVotingOpen = isVotingCurrentlyOpen(settings);

  const handleVoteClick = useCallback(
    async (contestant) => {
      if (!isOnline) {
        toast.error(OFFLINE_VOTE_MESSAGE);
        return;
      }
      if (inFlightRef.current.has(contestant.id) || votedIds.has(contestant.id)) {
        return;
      }
      if (!user) {
        toast.info('Please sign in with Google to vote');
        try {
          const { error } = await signInWithGoogle();
          if (error) {
            toast.error('Could not start Google sign-in. Please try again.');
          }
        } catch {
          toast.error('Could not start Google sign-in. Please try again.');
        }
        return;
      }
      if (!isVotingOpen) {
        toast.error('Voting is closed right now.');
        reloadSettings();
        return;
      }
      setConfirmContestant(contestant);
    },
    [isOnline, votedIds, user, isVotingOpen, toast, signInWithGoogle, reloadSettings]
  );

  const handleCloseModal = useCallback(() => {
    if (confirmContestant && inFlightRef.current.has(confirmContestant.id)) {
      return;
    }
    setConfirmContestant(null);
  }, [confirmContestant]);

  const handleConfirmVote = useCallback(async () => {
    if (!confirmContestant || !supabase) return;

    const target = confirmContestant;
    const contestantId = target.id;

    if (!isOnline) {
      toast.error(OFFLINE_VOTE_MESSAGE);
      setConfirmContestant(null);
      return;
    }
    if (inFlightRef.current.has(contestantId)) {
      return;
    }

    inFlightRef.current.add(contestantId);
    setInFlightIds((prev) => {
      const next = new Set(prev);
      next.add(contestantId);
      return next;
    });

    try {
      let { data, error } = await withTimeout(
        supabase.rpc('cast_vote', { p_contestant_id: contestantId }),
        VOTE_TIMEOUT_MS
      );

      if (
        (error && isAuthOrJwtError(error)) ||
        (!error && data?.status === 'not_authenticated')
      ) {
        const { data: refreshData, error: refreshError } =
          await supabase.auth.refreshSession();

        if (!refreshError && refreshData?.session) {
          const retryRes = await withTimeout(
            supabase.rpc('cast_vote', { p_contestant_id: contestantId }),
            VOTE_TIMEOUT_MS
          );
          data = retryRes.data;
          error = retryRes.error;
        }

        if (
          (error && isAuthOrJwtError(error)) ||
          (!error && data?.status === 'not_authenticated') ||
          refreshError ||
          !refreshData?.session
        ) {
          toast.error(SESSION_EXPIRED_MESSAGE);
          await signOut().catch(() => {});
          return;
        }
      }

      if (error) throw error;

      const status = data?.status;
      const feedback = getVoteMessage(status, target.name);

      if (status === 'voted') {
        toast.success(feedback.text);
        markVoted(contestantId);
      } else if (status === 'already_voted') {
        toast.info(feedback.text);
        markVoted(contestantId);
      } else if (status === 'voting_closed') {
        toast.error(feedback.text);
        reloadSettings();
      } else if (status === 'contestant_not_found') {
        toast.error(feedback.text);
        reloadContestants();
      } else {
        toast.error(feedback.text);
      }
    } catch {
      toast.error(VOTE_TIMEOUT_ERROR_MESSAGE);
      await reloadMyVotes().catch(() => {});
    } finally {
      inFlightRef.current.delete(contestantId);
      if (isMountedRef.current) {
        setInFlightIds((prev) => {
          if (!prev.has(contestantId)) return prev;
          const next = new Set(prev);
          next.delete(contestantId);
          return next;
        });
        setConfirmContestant(null);
      }
    }
  }, [
    confirmContestant,
    isOnline,
    toast,
    markVoted,
    reloadSettings,
    signOut,
    reloadContestants,
    reloadMyVotes,
  ]);

  const isModalSubmitting = Boolean(
    confirmContestant && inFlightIds.has(confirmContestant.id)
  );

  // Category-aware modal title: "Vote for Women No. 03, Name?"
  const confirmNumberLabel = confirmContestant
    ? String(confirmContestant.contestant_number).padStart(2, '0')
    : '';
  const confirmCategoryLabel = confirmContestant
    ? categoryLabel(confirmContestant.category)
    : '';
  const confirmModalTitle = confirmContestant
    ? `Vote for ${confirmCategoryLabel} No. ${confirmNumberLabel}, ${confirmContestant.name}?`
    : '';

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* Hero Section */}
      <section className="rounded-2xl border border-gold-200/90 bg-white px-5 py-6 text-center shadow-[var(--shadow-card)] sm:px-8 sm:py-9">
        <p className="text-xs font-semibold tracking-wider text-gold-700 uppercase sm:text-sm">
          {UNIVERSITY_NAME} &middot; {CAMPUS_NAME}
        </p>
        <h1 className="mx-auto mt-2 max-w-2xl font-display text-3xl font-bold tracking-tight text-royal-800 sm:text-4xl lg:text-5xl">
          {EVENT_NAME}
        </h1>
        <p className="mx-auto mt-2.5 max-w-xl text-base text-ink-700 sm:text-lg">
          {EVENT_TAGLINE}
        </p>
        <p className="mx-auto mt-4 max-w-xl border-t border-gold-200/70 pt-4 text-sm text-ink-500">
          {HOW_VOTING_WORKS}
        </p>
      </section>

      {/* Sign-In Area */}
      <VoterAuthBar isOnline={isOnline} />

      {/* Voting Status Banner */}
      <VotingStatusBanner
        settings={settings}
        loading={settingsLoading}
        error={settingsError}
      />

      {/* Offline Banner */}
      <OfflineBanner isOnline={isOnline} />

      {/* Contestants Grid */}
      <section aria-label="Contestants">
        {contestantsLoading ? (
          <ContestantSkeletonGrid />
        ) : contestantsError ? (
          <Card padding="lg" className="text-center">
            <h2 className="font-display text-xl font-bold text-royal-800">
              Could not load contestants
            </h2>
            <p className="mt-2 text-sm text-ink-500">{contestantsError}</p>
            <div className="mt-5">
              <Button variant="primary" onClick={reloadContestants}>
                Try again
              </Button>
            </div>
          </Card>
        ) : contestants.length === 0 ? (
          <EmptyState
            title="Contestants will be announced soon"
            message="Please check back once the official contestant list is published."
          />
        ) : (
          <div className="space-y-4">
            {/* Category tab switch */}
            <CategoryTabs
              grouped={grouped}
              activeCategory={activeCategory}
              onSelect={setActiveCategory}
            />

            {/* Contestant grid for active category */}
            {visibleContestants.length === 0 ? (
              <EmptyState
                title="No contestants in this category yet"
                message="Check back once contestants have been added."
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
                {visibleContestants.map((contestant, index) => (
                  <ContestantCard
                    key={contestant.id}
                    contestant={contestant}
                    index={index}
                    hasVoted={votedIds.has(contestant.id)}
                    isVotingOpen={isVotingOpen}
                    isInFlight={inFlightIds.has(contestant.id)}
                    onVoteClick={handleVoteClick}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Public Results Section */}
      {settings?.results_visible === true && (
        <Suspense fallback={<ResultsSectionFallback />}>
          <ResultsSection />
        </Suspense>
      )}

      {/* Vote Confirmation Modal */}
      <Modal
        isOpen={Boolean(confirmContestant)}
        onClose={handleCloseModal}
        title={confirmModalTitle}
      >
        <p className="text-base leading-relaxed text-ink-700">
          You can vote for other contestants too, but only once for each.
        </p>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            onClick={handleCloseModal}
            disabled={isModalSubmitting}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleConfirmVote}
            loading={isModalSubmitting}
            className="w-full sm:w-auto"
          >
            Confirm vote
          </Button>
        </div>
      </Modal>
    </div>
  );
}
