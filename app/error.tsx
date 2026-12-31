"use client";

import { useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { autoReload, canAutoReload, errorSummary, isLoadFailure, reportClientError } from "@/lib/error-recovery";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [reloading, setReloading] = useState(() => typeof window !== "undefined" && isLoadFailure(error) && canAutoReload());

  useEffect(() => {
    console.error(error);
    reportClientError(error, "page");
    if (reloading) autoReload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const retry = () => {
    setReloading(true);
    window.location.reload();
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div className="w-full max-w-sm text-center bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
        <div className="mx-auto w-12 h-12 rounded-full bg-amber-50 flex items-center justify-center mb-4">
          {reloading ? <RefreshCw className="w-6 h-6 text-amber-600 animate-spin" /> : <WifiOff className="w-6 h-6 text-amber-600" />}
        </div>
        <h2 className="text-base font-bold text-slate-900">
          {reloading ? "Reloading..." : "Page couldn't load"}
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          {reloading
            ? "Please wait a moment."
            : "Something went wrong while loading this page. Please try again. Your data is safe."}
        </p>
        {!reloading && (
          <p className="mt-3 text-[10px] leading-snug text-slate-400 break-words font-mono">{errorSummary(error)}</p>
        )}
        {!reloading && (
          <div className="mt-5 flex gap-2 justify-center">
            <button
              onClick={retry}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" /> Reload
            </button>
            <button
              onClick={() => reset()}
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold"
            >
              Try again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
