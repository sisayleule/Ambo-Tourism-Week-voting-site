export default function Skeleton({ className = 'h-4 w-full' }) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-shimmer rounded-lg bg-ink-100 ${className}`}
    />
  );
}
