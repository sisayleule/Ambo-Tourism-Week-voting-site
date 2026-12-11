import { useState } from 'react';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import Card from '../ui/Card';

// To switch the mobile photo back to square, change this to 'aspect-square'.
const MOBILE_PHOTO_ASPECT = 'aspect-square';

function isSafeImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  );
}

export default function ContestantCard({
  contestant,
  index = 0,
  hasVoted,
  isVotingOpen,
  isInFlight,
  onVoteClick,
}) {
  const [imgError, setImgError] = useState(false);

  const numberLabel = String(contestant.contestant_number).padStart(2, '0');
  const showImage = isSafeImageUrl(contestant.profile_image) && !imgError;
  const isFirstRow = index < 4;
  const isHighPriority = index < 2;

  let buttonLabel = 'Vote';
  let buttonVariant = 'primary';
  let buttonDisabled = false;

  if (hasVoted) {
    buttonLabel = 'Voted ✓';
    buttonVariant = 'success';
    buttonDisabled = true;
  } else if (!isVotingOpen) {
    buttonLabel = 'Voting closed';
    buttonVariant = 'outline';
    buttonDisabled = true;
  } else if (isInFlight) {
    buttonLabel = 'Voting...';
    buttonVariant = 'primary';
  }

  return (
    <Card padding="sm" hoverable className="flex flex-col justify-between">
      <div>
        {/* Photo — no overlay badge on mobile; overlay badge on sm+ */}
        {/* Mobile: 4:5 portrait via MOBILE_PHOTO_ASPECT; sm+ keeps square */}
        <div className={`relative ${MOBILE_PHOTO_ASPECT} sm:aspect-square w-full overflow-hidden rounded-xl bg-gradient-to-br from-royal-100 via-cream-200 to-gold-100`}>
          {showImage ? (
            <img
              src={contestant.profile_image}
              alt={contestant.name}
              width={400}
              height={400}
              loading={isFirstRow ? 'eager' : 'lazy'}
              fetchPriority={isHighPriority ? 'high' : undefined}
              decoding="async"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <span
                aria-hidden="true"
                className="font-display text-4xl font-bold text-royal-700/80 sm:text-5xl"
              >
                {contestant.name.charAt(0).toUpperCase()}
              </span>
            </div>
          )}

          {/* sm+ only: pill overlaid on photo (original position) */}
          <div className="absolute top-2.5 left-2.5 hidden sm:block" aria-hidden="true">
            <Badge variant="info" className="bg-white/95 backdrop-blur-xs">
              No. {numberLabel}
            </Badge>
          </div>
        </div>

        <div className="mt-3">
          {/*
           * Mobile only (< sm): number pill in normal flow, above the name.
           * This is the accessible label — aria-hidden is on the sm+ duplicate above.
           * The gap-y between pill and name is handled by space-y-1 on the wrapper.
           */}
          <div className="mb-1 sm:hidden">
            <Badge variant="info">No. {numberLabel}</Badge>
          </div>

          <h2 className="font-display text-xl font-bold text-royal-800 sm:text-lg">
            {contestant.name}
          </h2>
          {contestant.description && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-500 sm:text-sm">
              {contestant.description}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4">
        <Button
          variant={buttonVariant}
          size="md"
          fullWidth
          loading={isInFlight}
          disabled={buttonDisabled}
          onClick={() => onVoteClick(contestant)}
          className="min-h-[48px] sm:min-h-0"
        >
          {buttonLabel}
        </Button>
      </div>
    </Card>
  );
}
