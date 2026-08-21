/**
 * Tiny pub/sub bridge so the Accelerate dial/button (outside the Fusion
 * Chamber) can ask it to speed up one element's atoms. Mirrors
 * atomSpawner.ts's pattern — deliberately not part of the game state store,
 * since this is a transient physics event, not persisted progress, and the
 * Fusion Chamber owns the atom array.
 */

export type AccelerateListener = (element: string) => void;

const listeners = new Set<AccelerateListener>();

/** Subscribe to accelerate requests. Returns an unsubscribe function. */
export function onAccelerateElement(fn: AccelerateListener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Ask the Fusion Chamber to boost every atom of `element`. No-op if it isn't mounted. */
export function requestAccelerateElement(element: string): void {
  for (const fn of listeners) fn(element);
}
