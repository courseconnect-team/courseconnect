/**
 * Resolve once the browser has painted the current frame.
 *
 * Await this after showing a loading indicator and before starting work that
 * keeps the main thread busy. A Firestore write fires the local snapshot
 * listener straight away, and re-rendering the whole table from it runs
 * before the browser paints. Without this the "Saving…" state is committed
 * but not on screen until the heavy work is done.
 *
 * requestAnimationFrame runs just before the paint; the setTimeout inside it
 * runs just after.
 */
export function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}
