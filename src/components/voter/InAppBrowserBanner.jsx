import { useState } from 'react';
import Button from '../ui/Button';
import { useToast } from '../ui/Toast';

async function copyCurrentUrlToClipboard() {
  const text = window.location.href;

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!ok) {
    throw new Error('Clipboard copy failed');
  }
}

export default function InAppBrowserBanner({ onDismiss }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  const handleCopy = async () => {
    try {
      await copyCurrentUrlToClipboard();
      setCopied(true);
      toast.success('Link copied. Paste it in Chrome or Safari.');
      setTimeout(() => setCopied(false), 3000);
    } catch {
      toast.error('Could not copy link automatically. Copy the address from your menu.');
    }
  };

  return (
    <div
      role="region"
      aria-label="Browser notice"
      className="rounded-xl border border-warning-200 bg-warning-50 p-3.5 text-ink-900 sm:p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm leading-relaxed text-ink-900">
          Google sign-in does not work inside this app. Tap the menu (&#8942; or &hellip;) and
          choose &lsquo;Open in browser&rsquo; or &lsquo;Open in Chrome/Safari&rsquo;, or copy the
          link below.
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="flex h-11 w-11 -mt-1.5 -mr-1.5 shrink-0 items-center justify-center rounded-xl text-ink-700 transition-colors hover:bg-warning-200/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-500"
        >
          <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
          </svg>
        </button>
      </div>

      <div className="mt-3">
        <Button type="button" variant="outline" size="sm" onClick={handleCopy} className="min-h-[44px]">
          {copied ? 'Link copied' : 'Copy link'}
        </Button>
      </div>
    </div>
  );
}
