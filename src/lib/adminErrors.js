export function mapAdminDbError(error, fallbackMessage = 'Something went wrong. Please try again.') {
  const code = error?.code || '';
  const message = (error?.message || '').toLowerCase();

  if (
    code === '42501' ||
    message.includes('not_admin') ||
    message.includes('permission denied') ||
    message.includes('row-level security')
  ) {
    return 'You do not have permission. Please sign in again.';
  }

  if (message.includes('confirmation_required')) {
    return 'Please type RESET exactly to confirm.';
  }

  if (message.includes('voting_settings_valid_window')) {
    return 'Closing time must be after opening time.';
  }

  if (
    message.includes('fetch') ||
    message.includes('network') ||
    message.includes('failed to fetch') ||
    message.includes('timeout')
  ) {
    return 'Connection problem. Please try again.';
  }

  return fallbackMessage;
}
