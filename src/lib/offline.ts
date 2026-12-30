/** Only the published app: in the editor's preview a saved copy would hide new changes. */
export function isPublished(): boolean {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return false;
  return window.self === window.top && !/preview/.test(location.hostname);
}

/** Keeps the app on this device so it opens without internet. The work happens in public/sw.js. */
export function keepOffline(): void {
  if (!isPublished()) return;
  const start = async () => {
    await navigator.serviceWorker.register("/sw.js");
    const { active } = await navigator.serviceWorker.ready;
    const files = performance.getEntriesByType("resource").map(({ name }) => name);
    active?.postMessage({ files });
  };
  const run = () => void start().catch(() => undefined);
  if (document.readyState === "complete") run();
  else window.addEventListener("load", run, { once: true });
}
