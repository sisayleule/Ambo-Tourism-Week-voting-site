const PADDING_CLASSES = {
  none: '',
  sm: 'p-3.5 sm:p-4',
  md: 'p-4 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export default function Card({
  padding = 'md',
  hoverable = false,
  className = '',
  children,
  ...props
}) {
  const paddingClass = PADDING_CLASSES[padding] ?? PADDING_CLASSES.md;

  return (
    <div
      className={`rounded-2xl bg-white border border-gold-200/80 shadow-[var(--shadow-card)] ${
        hoverable
          ? 'transition-shadow duration-200 hover:shadow-[var(--shadow-card-hover)]'
          : ''
      } ${paddingClass} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
