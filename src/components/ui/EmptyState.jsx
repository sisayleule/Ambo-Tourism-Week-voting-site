export default function EmptyState({ icon, title, message, action = null, className = '' }) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-gold-300 bg-white/80 px-6 py-10 text-center ${className}`}
    >
      {icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-cream text-2xl text-royal-600">
          {icon}
        </div>
      )}
      <h3 className="font-display text-lg font-bold text-royal-800">{title}</h3>
      {message && <p className="mt-1.5 max-w-md text-sm text-ink-500">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
