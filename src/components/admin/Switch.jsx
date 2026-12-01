export default function Switch({
  id,
  checked = false,
  onChange,
  disabled = false,
  loading = false,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-busy={loading || undefined}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      disabled={isDisabled}
      onClick={() => {
        if (!isDisabled && onChange) {
          onChange(!checked);
        }
      }}
      className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-500 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span
        aria-hidden="true"
        className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors duration-200 ${
          checked
            ? 'border-royal-700 bg-royal-600'
            : 'border-ink-300 bg-ink-200'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}
