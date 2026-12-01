import { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { detectInAppBrowser } from '../../lib/inAppBrowser';
import { OFFLINE_VOTE_MESSAGE } from '../../lib/voteMessages';
import Button from '../ui/Button';
import Skeleton from '../ui/Skeleton';
import { useToast } from '../ui/Toast';
import InAppBrowserBanner from './InAppBrowserBanner';

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

function getDisplayName(user) {
  const fullName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    '';

  if (typeof fullName === 'string' && fullName.trim()) {
    return fullName.trim().split(/\s+/)[0];
  }

  if (user?.email) {
    return user.email.split('@')[0];
  }

  return 'Voter';
}

export default function VoterAuthBar({ isOnline }) {
  const { user, loading, signInWithGoogle, signOut } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [dismissedInAppBanner, setDismissedInAppBanner] = useState(false);
  const toast = useToast();

  const inAppInfo = useMemo(() => detectInAppBrowser(), []);

  const handleSignIn = async () => {
    if (!isOnline) {
      toast.error(OFFLINE_VOTE_MESSAGE);
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await signInWithGoogle();
      if (error) {
        toast.error('Could not start Google sign-in. Please try again.');
        setSubmitting(false);
      }
    } catch {
      toast.error('Could not start Google sign-in. Please try again.');
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setSubmitting(true);
    try {
      const { error } = await signOut();
      if (error) {
        toast.error('Could not sign out right now. Please try again.');
      } else {
        toast.info('Signed out.');
      }
    } catch {
      toast.error('Could not sign out right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <section
        aria-label="Account"
        className="flex items-center justify-between gap-3 rounded-2xl border border-gold-200/80 bg-white px-4 py-3 shadow-xs sm:px-5"
      >
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-11 w-32 rounded-xl" />
      </section>
    );
  }

  if (!user) {
    return (
      <section aria-label="Voter sign in" className="space-y-3">
        {inAppInfo.isInAppBrowser && !dismissedInAppBanner && (
          <InAppBrowserBanner onDismiss={() => setDismissedInAppBanner(true)} />
        )}

        <div className="flex flex-col gap-3 rounded-2xl border border-gold-200/80 bg-white px-4 py-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-sm text-ink-700">
            Sign in with your Google account to cast your votes.
          </p>
          <button
            type="button"
            onClick={handleSignIn}
            disabled={submitting}
            className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2.5 rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-900 shadow-xs transition-colors duration-150 hover:bg-cream-50 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-500 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            <GoogleIcon />
            <span className="whitespace-nowrap">
              {submitting ? 'Redirecting...' : 'Sign in with Google'}
            </span>
          </button>
        </div>
      </section>
    );
  }

  const firstName = getDisplayName(user);
  const initial = firstName.charAt(0).toUpperCase() || 'V';

  return (
    <section
      aria-label="Signed in voter"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-200/80 bg-white px-4 py-3 shadow-xs sm:px-5"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-royal-100 font-display text-sm font-bold text-royal-800"
        >
          {initial}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-royal-800">
            Signed in as {firstName}
          </p>
        </div>
      </div>

      <Button
        variant="outline"
        size="sm"
        onClick={handleSignOut}
        loading={submitting}
        className="min-h-[44px]"
      >
        Sign out
      </Button>
    </section>
  );
}
