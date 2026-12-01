import Spinner from './Spinner';

const VARIANT_CLASSES = {
  primary:
    'bg-royal-500 text-white hover:bg-royal-700 active:bg-royal-800 border border-transparent shadow-sm',
  accent:
    'bg-gold-500 text-royal-900 hover:bg-gold-600 hover:text-white active:bg-gold-700 border border-transparent shadow-sm',
  outline:
    'bg-white text-royal-700 border border-royal-200 hover:bg-royal-50 hover:border-royal-300 active:bg-royal-100',
  danger:
    'bg-error-600 text-white hover:bg-error-700 active:bg-error-700 border border-transparent shadow-sm',
  success:
    'bg-success-50 text-success-700 border border-success-200 shadow-xs disabled:opacity-95',
  ghost:
    'bg-transparent text-ink-700 hover:bg-cream-200/70 hover:text-royal-800 active:bg-cream-200 border border-transparent',
};

const SIZE_CLASSES = {
  sm: 'min-h-[38px] px-3.5 py-1.5 text-sm',
  md: 'min-h-[44px] px-5 py-2.5 text-base',
  lg: 'min-h-[48px] px-6 py-3 text-base',
};

export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled = false,
  type = 'button',
  className = '',
  children,
  ...props
}) {
  const isDisabled = disabled || loading;
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 ${variantClass} ${sizeClass} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
      {...props}
    >
      {loading && <Spinner size="sm" />}
      <span>{children}</span>
    </button>
  );
}
