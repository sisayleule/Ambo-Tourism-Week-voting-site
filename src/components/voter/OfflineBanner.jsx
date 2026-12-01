import Badge from '../ui/Badge';

export default function OfflineBanner({ isOnline }) {
  if (isOnline) return null;

  return (
    <section
      role="alert"
      aria-live="assertive"
      className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm font-medium text-warning-700 shadow-xs sm:px-5"
    >
      <Badge variant="warning">Offline</Badge>
      <span>You are offline. Reconnect to vote.</span>
    </section>
  );
}
