"use client";

import { useEffect, useState } from "react";
import { autoReload, canAutoReload, errorSummary, isLoadFailure, reportClientError } from "@/lib/error-recovery";

// Shown only if the root layout itself fails, so it uses inline styles (no app CSS).
export default function GlobalError({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  const [reloading, setReloading] = useState(() => typeof window !== "undefined" && isLoadFailure(error) && canAutoReload());

  useEffect(() => {
    console.error(error);
    reportClientError(error, "root");
    if (reloading) autoReload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif", background: "#f8fafc", color: "#0f172a" }}>
        <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ maxWidth: 360, width: "100%", textAlign: "center", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 16, padding: 24 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>{reloading ? "Reloading..." : "Page couldn't load"}</h2>
            <p style={{ fontSize: 14, color: "#64748b", margin: "6px 0 0" }}>
              {reloading ? "Please wait a moment." : "Something went wrong while loading this page. Please try again. Your data is safe."}
            </p>
            {!reloading && (
              <p style={{ margin: "12px 0 0", fontSize: 10, lineHeight: 1.4, color: "#94a3b8", wordBreak: "break-word", fontFamily: "ui-monospace, monospace" }}>{errorSummary(error)}</p>
            )}
            {!reloading && (
              <button
                onClick={() => { setReloading(true); window.location.reload(); }}
                style={{ marginTop: 20, padding: "8px 18px", borderRadius: 8, border: 0, background: "#059669", color: "#fff", fontSize: 14, fontWeight: 600, cursor: "pointer" }}
              >
                Reload
              </button>
            )}
          </div>
        </div>
      </body>
    </html>
  );
}
