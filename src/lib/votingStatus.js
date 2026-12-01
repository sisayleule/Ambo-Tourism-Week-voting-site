export function getVotingStatus(settings, now = new Date()) {
  if (!settings) {
    return {
      isOpen: false,
      state: 'unknown',
      badgeVariant: 'neutral',
      label: 'Voting status unavailable',
      detail: '',
    };
  }

  if (!settings.voting_enabled) {
    return {
      isOpen: false,
      state: 'closed',
      badgeVariant: 'neutral',
      label: 'Voting is currently closed',
      detail: '',
    };
  }

  const startTime = settings.voting_start_time
    ? new Date(settings.voting_start_time)
    : null;
  const endTime = settings.voting_end_time
    ? new Date(settings.voting_end_time)
    : null;

  if (startTime && !Number.isNaN(startTime.getTime()) && now < startTime) {
    return {
      isOpen: false,
      state: 'scheduled',
      badgeVariant: 'warning',
      label: `Voting opens on ${startTime.toLocaleString()}`,
      detail: '',
    };
  }

  if (endTime && !Number.isNaN(endTime.getTime()) && now >= endTime) {
    return {
      isOpen: false,
      state: 'ended',
      badgeVariant: 'neutral',
      label: 'Voting has ended. Thank you for participating!',
      detail: '',
    };
  }

  return {
    isOpen: true,
    state: 'open',
    badgeVariant: 'success',
    label: 'Voting is open',
    detail:
      endTime && !Number.isNaN(endTime.getTime())
        ? `Closes ${endTime.toLocaleString()}`
        : '',
  };
}

export function isVotingCurrentlyOpen(settings, now = new Date()) {
  return getVotingStatus(settings, now).isOpen;
}
