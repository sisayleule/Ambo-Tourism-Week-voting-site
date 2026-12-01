export const VOTE_TIMEOUT_ERROR_MESSAGE =
  'Connection problem. Your vote may not have been sent. Please check your internet and try again.';

export const OFFLINE_VOTE_MESSAGE = 'You are offline. Reconnect to vote.';

export function getVoteMessage(status, contestantName = 'this contestant') {
  switch (status) {
    case 'voted':
      return {
        type: 'success',
        text: `Thank you! Your vote for ${contestantName} has been recorded.`,
      };
    case 'already_voted':
      return {
        type: 'info',
        text: `You have already voted for ${contestantName}. Thank you!`,
      };
    case 'voting_closed':
      return {
        type: 'error',
        text: 'Voting is closed right now.',
      };
    case 'not_allowed':
      return {
        type: 'error',
        text: 'Please sign in with a Google account to vote.',
      };
    case 'not_authenticated':
      return {
        type: 'error',
        text: 'Your session expired. Please sign in again.',
      };
    case 'contestant_not_found':
      return {
        type: 'error',
        text: 'This contestant is no longer available.',
      };
    default:
      return {
        type: 'error',
        text: 'Something went wrong while recording your vote. Please try again.',
      };
  }
}
