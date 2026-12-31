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

// Sends the crash details to the server log so we can see what broke on a user's phone.
const reported = new Set<string>();
export function reportClientError(error: unknown, where: string): void {
  try {
    const e = error as { name?: string; message?: string; stack?: string; digest?: string } | null;
    const key = `${where}|${e?.message ?? ""}`;
    if (reported.has(key)) return;
    reported.add(key);
    let user = "";
    try {
      const u = JSON.parse(localStorage.getItem("user_profile") || "null");
      if (u) user = [u.employeeId, u.fullName, u.email].filter(Boolean).join(" / ");
    } catch {}
    const payload = JSON.stringify({
      where,
      name: e?.name,
      message: e?.message ?? String(error),
      stack: e?.stack,
      digest: e?.digest,
      url: window.location.href,
      user,
    });
    const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
    if (!base) return;
    const endpoint = `${base}/client-errors`;
    const blob = new Blob([payload], { type: "text/plain" });
    if (!(navigator.sendBeacon && navigator.sendBeacon(endpoint, blob))) {
      fetch(endpoint, { method: "POST", body: payload, headers: { "Content-Type": "text/plain" }, keepalive: true }).catch(() => {});
    }
  } catch {
    // never let reporting break the error page
  }
}

/** Short text shown on the error page so a screenshot tells us what failed. */
export function errorSummary(error: unknown): string {
  const e = error as { name?: string; message?: string; digest?: string } | null;
  const msg = `${e?.name && e.name !== "Error" ? e.name + ": " : ""}${e?.message || "Unknown error"}`;
  return (e?.digest ? `${msg} (ref ${e.digest})` : msg).slice(0, 300);
}
