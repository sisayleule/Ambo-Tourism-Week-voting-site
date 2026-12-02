/**
 * Traffic-light color scale for result bars.
 *
 * Usage: pass a contestant's vote_count and the leader's vote_count in the
 * SAME CATEGORY to get back a hex color for the bar fill.
 *
 * ratio = contestant_votes / leader_votes (within category)
 *   >= HIGH_THRESHOLD  → GREEN  (strong performer)
 *   >= MID_THRESHOLD   → YELLOW (mid-range)
 *   otherwise          → RED    (low performer)
 *
 * Edge cases:
 *   - Leader has 0 votes, or contestant has 0 votes → returns null (no fill).
 *   - Ties with the leader (ratio === 1) always get GREEN.
 *   - Never returns NaN or causes a divide-by-zero.
 */

export const HIGH_THRESHOLD = 0.66;
export const MID_THRESHOLD = 0.33;

export const COLOR_HIGH = '#16A34A'; // green-600  — sufficient contrast on cream/white
export const COLOR_MID = '#EAB308';  // yellow-500 — sufficient contrast on cream/white
export const COLOR_LOW = '#DC2626';  // red-600    — sufficient contrast on cream/white

/**
 * Returns the bar fill color for a contestant, or null if the bar should be
 * empty (no votes in the category yet, or this contestant has 0 votes).
 *
 * @param {number} votes       - This contestant's vote count.
 * @param {number} leaderVotes - Highest vote count in the same category.
 * @returns {string | null}    - Hex color string, or null for no fill.
 */
export function getBarColor(votes, leaderVotes) {
  const v = Number(votes) || 0;
  const l = Number(leaderVotes) || 0;

  // No fill when category has no votes or this contestant has none
  if (l <= 0 || v <= 0) return null;

  const ratio = v / l; // l > 0 and v > 0, so no divide-by-zero or NaN

  if (ratio >= HIGH_THRESHOLD) return COLOR_HIGH;
  if (ratio >= MID_THRESHOLD) return COLOR_MID;
  return COLOR_LOW;
}
