/**
 * Single source of truth for pageant categories.
 *
 * DISPLAY ORDER: The order of this array controls the order tabs and sections
 * appear everywhere in the UI. To swap Men/Women order, swap the two objects —
 * that is a one-line change.
 */
export const CATEGORIES = [
  { value: 'male', label: 'Men' },
  { value: 'female', label: 'Women' },
];

/**
 * Returns the display label for a category value, e.g. 'male' → 'Men'.
 * Falls back to the raw value if not found (defensive).
 * @param {string} value
 * @returns {string}
 */
export function categoryLabel(value) {
  return CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

/**
 * Groups a flat array of objects (each with a `category` field) into a Map
 * whose keys are category values in CATEGORIES order and values are arrays of
 * the original objects in their original relative order.
 *
 * Categories that have no matching items are omitted from the result.
 *
 * @template T
 * @param {T[]} list - Array of objects that each have a `category` string field.
 * @returns {Map<string, T[]>}
 */
export function groupByCategory(list) {
  const map = new Map();
  // Seed keys in display order so iteration order matches CATEGORIES
  for (const { value } of CATEGORIES) {
    map.set(value, []);
  }
  for (const item of list) {
    const key = item.category;
    if (map.has(key)) {
      map.get(key).push(item);
    } else {
      // Unknown category: collect under its own key at the end
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
  }
  // Remove empty buckets so callers can iterate without filtering
  for (const [key, arr] of map) {
    if (arr.length === 0) map.delete(key);
  }
  return map;
}
