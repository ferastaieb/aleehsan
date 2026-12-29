import "server-only";

/**
 * Keeps what visitors read in memory for a minute, so a burst of page views
 * costs one database read per server instance instead of one per view.
 * Admin pages read the database directly.
 */
const TTL_MS = 60_000;

const slots = new Map<string, { at: number; value: Promise<unknown> }>();

export function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = slots.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return hit.value as Promise<T>;
  }
  // Storing the promise makes simultaneous requests share one read.
  const slot = { at: Date.now(), value: load() };
  slots.set(key, slot);
  slot.value.catch(() => {
    if (slots.get(key) === slot) slots.delete(key);
  });
  return slot.value;
}

export function clearCache() {
  slots.clear();
}
