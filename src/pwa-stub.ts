/** Used by the standalone (single-file) build, which has no service worker. */
export function registerSW(_opts?: { immediate?: boolean }): () => void {
  return () => undefined;
}
