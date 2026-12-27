// Errors caused by a new deploy (old page asking for JS files that no longer exist)
// or a dropped connection while loading page code/data. A single reload fixes these.
const RELOAD_KEY = "hrms_error_reload_at";
const RELOAD_WINDOW_MS = 15_000;

export function isLoadFailure(error: unknown): boolean {
  const e = error as { name?: string; message?: string } | null;
  const text = `${e?.name ?? ""} ${e?.message ?? ""}`.toLowerCase();
  return (
    text.includes("chunkloaderror") ||
    text.includes("loading chunk") ||
    text.includes("loading css chunk") ||
    text.includes("failed to fetch dynamically imported module") ||
    text.includes("importing a module script failed") ||
    text.includes("failed to fetch") ||
    text.includes("load failed") ||
    text.includes("networkerror") ||
    text.includes("network error")
  );
}

// True if we have not already auto-reloaded a moment ago (avoids a reload loop).
export function canAutoReload(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    return Date.now() - last >= RELOAD_WINDOW_MS;
  } catch {
    return true;
  }
}

export function autoReload(): void {
  try {
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // storage blocked: reload anyway
  }
  window.location.reload();
}
