/**
 * Tiny pub/sub bridge so UI outside the reaction window (the ADD ATOM button)
 * can ask it to spawn an atom. Deliberately not part of the game state store —
 * spawning is a transient visual event, not persisted progress, and the
 * reaction window owns the atom array.
 */

/** `pos` is in reaction-window world coords; omit it for a random position. */
export type SpawnListener = (pos?: { x: number; y: number }) => void;

/** Each chamber that can receive a released atom. */
export type ChamberId = "fusion" | "reaction" | "stellar";

const listeners = new Map<SpawnListener, ChamberId>();

/** Subscribe a chamber to spawn requests. Returns an unsubscribe function. */
export function onSpawnAtom(chamber: ChamberId, fn: SpawnListener): () => void {
  listeners.set(fn, chamber);
  return () => { listeners.delete(fn); };
}

/** Per-chamber auto-release flags. Missing = on. */
const autoRelease = new Map<ChamberId, boolean>();
const toggleListeners = new Set<() => void>();

export function getAutoRelease(chamber: ChamberId): boolean {
  return autoRelease.get(chamber) ?? true;
}

export function setAutoRelease(chamber: ChamberId, on: boolean): void {
  autoRelease.set(chamber, on);
  for (const fn of toggleListeners) fn();
}

/** Subscribe to toggle changes (for useSyncExternalStore). Returns an unsubscribe function. */
export function onAutoReleaseChange(fn: () => void): () => void {
  toggleListeners.add(fn);
  return () => { toggleListeners.delete(fn); };
}

/** Ask every chamber with auto-release on to spawn one atom. No-op for chambers that are off or not mounted. */
export function requestSpawnAtom(pos?: { x: number; y: number }): void {
  for (const [fn, chamber] of listeners) {
    if (getAutoRelease(chamber)) fn(pos);
  }
}
