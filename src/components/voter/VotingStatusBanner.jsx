import { getVotingStatus } from '../../lib/votingStatus';
import Badge from '../ui/Badge';
import Skeleton from '../ui/Skeleton';

export default function VotingStatusBanner({ settings, loading, error }) {
  if (loading && !settings) {
    return (
      <section
        aria-label="Voting status"
        className="flex items-center gap-3 rounded-2xl border border-gold-200/80 bg-white px-4 py-3.5 shadow-xs sm:px-5"
      >
        <Skeleton className="h-6 w-32 rounded-lg" />
        <Skeleton className="h-4 w-48" />
      </section>
    );
  }

  if (error && !settings) {
    return (
      <section
        aria-label="Voting status"
        className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700 sm:px-5"
      >
        <Badge variant="warning">Status unavailable</Badge>
        <span>{error}</span>
      </section>
    );
  }

  const status = getVotingStatus(settings);

  return (
    <section
      aria-label="Voting status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gold-200/80 bg-white px-4 py-3 shadow-xs sm:px-5"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <Badge variant={status.badgeVariant} className="whitespace-normal text-left">
          {status.label}
        </Badge>
        {status.detail && (
          <span className="text-sm text-ink-700">{status.detail}</span>
        )}
      </div>
    </section>
  );
}
