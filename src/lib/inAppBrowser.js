const IN_APP_PATTERNS = [
  { name: 'Telegram', regex: /Telegram/i },
  { name: 'Instagram', regex: /Instagram/i },
  { name: 'Facebook', regex: /FBAN|FBAV|FB_IAB|FBIOS/i },
  { name: 'TikTok', regex: /BytedanceWebview|TikTok|musical_ly/i },
  { name: 'Line', regex: /Line\//i },
  { name: 'Snapchat', regex: /Snapchat/i },
  { name: 'Twitter', regex: /Twitter/i },
  { name: 'LinkedIn', regex: /LinkedInApp/i },
  { name: 'Android WebView', regex: /;\s*wv\)/i },
];

export function detectInAppBrowser(userAgent) {
  const ua =
    typeof userAgent === 'string'
      ? userAgent
      : typeof navigator !== 'undefined'
        ? navigator.userAgent || ''
        : '';

  if (!ua) {
    return { isInAppBrowser: false, appName: null };
  }

  for (const entry of IN_APP_PATTERNS) {
    if (entry.regex.test(ua)) {
      return { isInAppBrowser: true, appName: entry.name };
    }
  }

  return { isInAppBrowser: false, appName: null };
}
