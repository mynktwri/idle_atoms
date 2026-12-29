/**
 * Tiny pub/sub bridge so the CAPTURE FE / CAPTURE ALL FE buttons (outside the
 * Fusion Chamber) can ask it to remove Fe atoms from its sim. Same pattern as
 * atomSpawner.ts — deliberately not part of the game state store, since the
 * Fusion Chamber owns its own atom array.
 */

/** `all` — capture every Fe atom currently present instead of just one. */
export type CaptureListener = (all: boolean) => void;

const listeners = new Set<CaptureListener>();

/** Subscribe to capture requests. Returns an unsubscribe function. */
export function onCaptureFe(fn: CaptureListener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Ask the Fusion Chamber to capture one Fe atom. No-op if it isn't mounted. */
export function requestCaptureFe(): void {
  for (const fn of listeners) fn(false);
}

/** Fe atoms/sec the auto-capture upgrade pulls out of the Fusion Chamber. */
export const AUTO_CAPTURE_FE_PER_SEC = 5;

/** Ask the Fusion Chamber to capture every Fe atom currently present. No-op if it isn't mounted. */
export function requestCaptureAllFe(): void {
  for (const fn of listeners) fn(true);
}
