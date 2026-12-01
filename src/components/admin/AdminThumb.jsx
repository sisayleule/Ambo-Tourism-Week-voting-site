import { useState } from 'react';

function isSafeImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  );
}

const SIZE_CLASSES = {
  sm: 'h-10 w-10 text-base',
  md: 'h-12 w-12 text-lg',
  lg: 'h-16 w-16 text-2xl',
};

export default function AdminThumb({ name, profileImage, size = 'md' }) {
  const [imgError, setImgError] = useState(false);
  const showImage = isSafeImageUrl(profileImage) && !imgError;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const pxSize = size === 'lg' ? 64 : size === 'sm' ? 40 : 48;

  if (showImage) {
    return (
      <img
        src={profileImage}
        alt={name}
        width={pxSize}
        height={pxSize}
        loading="lazy"
        decoding="async"
        onError={() => setImgError(true)}
        className={`${sizeClass} shrink-0 rounded-xl object-cover object-top`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-royal-100 via-cream-200 to-gold-100 font-display font-bold text-royal-800`}
    >
      {name?.charAt(0)?.toUpperCase() || '?'}
    </div>
  );
}
