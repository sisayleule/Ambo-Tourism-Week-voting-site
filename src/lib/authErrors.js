export const SESSION_EXPIRED_MESSAGE = 'Your session expired. Please sign in again.';

export function isAuthOrJwtError(error) {
  if (!error) return false;
  const status = Number(error?.status);
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();

  if (status === 401 || code === 'PGRST301' || code === 'PGRST303') {
    return true;
  }

  return (
    message.includes('jwt') ||
    message.includes('token') ||
    message.includes('expired') ||
    message.includes('not authenticated') ||
    message.includes('invalid claim') ||
    message.includes('bad_jwt')
  );
}
