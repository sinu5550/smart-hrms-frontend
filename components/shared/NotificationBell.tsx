"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing, CalendarX, CheckCheck, Clock, X } from "lucide-react";
import { NotificationService, type InboxItem } from "@/services/notification.service";
import { useLivePoll } from "@/lib/liveStatus";
import { devicePushState, enablePush, type DevicePushState } from "@/lib/push";
import { toast } from "@/lib/toast";

function timeAgo(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function KindIcon({ kind }: { kind: string }) {
  if (kind.startsWith("LATE_WARNING")) return <Clock className="w-4 h-4 text-amber-600" />;
  if (kind === "LEAVE_SAME_DAY") return <CalendarX className="w-4 h-4 text-rose-600" />;
  return <BellRing className="w-4 h-4 text-emerald-600" />;
}

/** Header bell: unread count + list of the user's notifications (same ones that are pushed to the phone). */
export function NotificationBell({ className = "" }: { className?: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [device, setDevice] = useState<DevicePushState | null>(null);
  const [enabling, setEnabling] = useState(false);

  const turnOn = async () => {
    setEnabling(true);
    try {
      const r = await enablePush();
      if (r === "granted") toast.success("Notifications turned on for this device.");
      else if (r === "denied") toast.warning("Notifications are blocked. Allow them in the phone / browser settings for this app.");
    } catch (err) {
      toast.error(`Could not turn on notifications: ${(err as Error)?.message || "unknown error"}`);
    } finally {
      setEnabling(false);
      setDevice(await devicePushState());
    }
  };
  const boxRef = useRef<HTMLDivElement>(null);
  const { data } = useQuery({
    queryKey: ["notifications", "inbox"],
    queryFn: () => NotificationService.inbox(30),
    refetchInterval: useLivePoll(60000),
    staleTime: 30000,
  });
  const items: InboxItem[] = data?.items ?? [];
  const unread = data?.unread ?? 0;

  const markRead = useMutation({
    mutationFn: (id?: string) => NotificationService.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications", "inbox"] }),
  });

  // Close when tapping outside
  useEffect(() => {
    if (!open) return;
    devicePushState().then(setDevice);
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [open]);

  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors"
        aria-label="Notifications"
        title="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold leading-4 text-center">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed left-3 right-3 top-14 sm:absolute sm:left-auto sm:right-0 sm:top-10 sm:w-[360px] z-[60] rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <p className="text-sm font-semibold text-slate-900">Notifications</p>
            <div className="flex items-center gap-1">
              {unread > 0 && (
                <button
                  type="button"
                  onClick={() => markRead.mutate(undefined)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                </button>
              )}
              <button type="button" onClick={() => setOpen(false)} className="p-1 rounded-md text-slate-400 hover:text-slate-700" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                <p className="text-sm text-slate-500">No notifications yet</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => !n.readAt && markRead.mutate(n.id)}
                      className={`w-full text-left flex gap-3 px-4 py-3 hover:bg-slate-50 ${n.readAt ? "" : "bg-emerald-50/40"}`}
                    >
                      <span className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                        <KindIcon kind={n.kind} />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="flex items-start justify-between gap-2">
                          <span className={`text-[13px] leading-snug ${n.readAt ? "text-slate-700" : "font-semibold text-slate-900"}`}>{n.title}</span>
                          {!n.readAt && <span className="mt-1.5 w-2 h-2 rounded-full bg-emerald-500 shrink-0" />}
                        </span>
                        {n.body && <span className="block text-[12px] text-slate-500 leading-snug mt-0.5">{n.body}</span>}
                        <span className="block text-[10px] text-slate-400 mt-1">{timeAgo(n.createdAt)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {device && device !== "on" && (
            <div className="border-t border-slate-100 px-4 py-3 bg-slate-50/60">
              {device === "off" && (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[11px] text-slate-600 leading-snug">Phone notifications are off on this device.</p>
                  <button
                    type="button"
                    onClick={turnOn}
                    disabled={enabling}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-semibold"
                  >
                    {enabling ? "Turning on..." : "Turn on"}
                  </button>
                </div>
              )}
              {device === "denied" && (
                <p className="text-[11px] text-slate-600 leading-snug">
                  Notifications are blocked for this app. Allow them in the phone settings (App info → Notifications), then reopen the app.
                </p>
              )}
              {device === "unsupported" && (
                <p className="text-[11px] text-slate-600 leading-snug">
                  This browser can&apos;t receive push notifications. Install the app (Add to Home Screen) and open it from there.
                </p>
              )}
            </div>
          )}
          {device === "on" && (
            <p className="border-t border-slate-100 px-4 py-2 text-[10px] text-emerald-700 bg-emerald-50/50">Phone notifications are on for this device.</p>
          )}
        </div>
      )}
    </div>
  );
}
