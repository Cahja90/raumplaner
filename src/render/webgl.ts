export function isWebGLAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    const opts = { failIfMajorPerformanceCaveat: false };
    const gl =
      c.getContext('webgl2', opts) ||
      c.getContext('webgl', opts) ||
      c.getContext('experimental-webgl', opts);
    return !!gl;
  } catch {
    return false;
  }
}
