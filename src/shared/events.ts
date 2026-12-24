/** Lets modules react to vault changes without depending on each other. */
export interface VaultEvents {
  /** A file or folder was renamed or moved inside the app. */
  renamed: { from: string; to: string };
  /** A file or folder is about to be deleted inside the app. */
  deleting: { path: string };
  /** Files whose size or time changed on disk, and files that disappeared. */
  changed: { changed: string[]; removed: string[] };
}

type Handler<K extends keyof VaultEvents> = (event: VaultEvents[K]) => void;

const handlers: { [K in keyof VaultEvents]: Set<Handler<K>> } = {
  renamed: new Set(),
  deleting: new Set(),
  changed: new Set(),
};

export function on<K extends keyof VaultEvents>(name: K, handler: Handler<K>): () => void {
  (handlers[name] as Set<Handler<K>>).add(handler);
  return () => (handlers[name] as Set<Handler<K>>).delete(handler);
}

export function emit<K extends keyof VaultEvents>(name: K, event: VaultEvents[K]) {
  for (const handler of handlers[name] as Set<Handler<K>>) handler(event);
}

type Flusher = () => Promise<void>;
const flushers = new Set<Flusher>();

/** Registers work that must be saved before renaming, switching vaults or quitting. */
export const onFlush = (flusher: Flusher) => void flushers.add(flusher);

export async function flushAll() {
  await Promise.all([...flushers].map((flush) => flush()));
}
