const SIZE_CLASSES = {
  sm: 'h-9 w-auto',
  md: 'h-11 w-auto',
  lg: 'h-14 w-auto',
};

export default function Logo({ size = 'md', className = '' }) {
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <img
      src="/logo.png"
      alt="Ambo University"
      width={360}
      height={197}
      decoding="async"
      className={`${sizeClass} shrink-0 select-none object-contain ${className}`}
    />
  );
}
