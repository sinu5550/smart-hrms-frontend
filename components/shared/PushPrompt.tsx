"use client";

import { useEffect, useState } from "react";
import { BellRing, X } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { enablePush, isStandaloneApp, pushSupported, syncPushSubscription } from "@/lib/push";
import { toast } from "@/lib/toast";

const SNOOZE_KEY = "hrms_push_prompt_snoozed";
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Logged-in users: keeps this device's push subscription up to date, and inside the installed app
 * shows a small card to turn notifications on.
 */
export function PushPrompt() {
  const { user } = useAuth();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user || !pushSupported()) return;
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      if (Notification.permission === "granted") {
        // Already allowed: make sure the server knows this device (also after re-login on a shared phone)
        syncPushSubscription().catch(() => {});
        return;
      }
      if (Notification.permission !== "default") return;
      // Only inside the installed app (the browser shows the install banner instead)
      if (!isStandaloneApp()) return;
      try {
        const at = Number(localStorage.getItem(SNOOZE_KEY) || 0);
        if (Date.now() - at < SNOOZE_MS) return;
      } catch {}
      setShow(true);
    }, 2500);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [user]);

  if (!show) return null;

  const snooze = () => {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now()));
    } catch {}
    setShow(false);
  };

  const enable = async () => {
    setBusy(true);
    try {
      const result = await enablePush();
      if (result === "granted") toast.success("Notifications turned on for this device.");
      else if (result === "denied") toast.warning("Notifications are blocked. You can allow them from the browser or phone settings.");
      setShow(false);
    } catch {
      toast.error("Could not turn on notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="print:hidden fixed bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-96 z-50 rounded-xl border border-slate-200 bg-white shadow-2xl p-3.5">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
          <BellRing className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold text-slate-900">Turn on notifications</p>
          <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
            Get important alerts like late attendance warnings on this phone, with sound.
          </p>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={enable}
              disabled={busy}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold"
            >
              {busy ? "Turning on..." : "Turn on"}
            </button>
            <button type="button" onClick={snooze} className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold">
              Later
            </button>
          </div>
        </div>
        <button type="button" onClick={snooze} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Close">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
