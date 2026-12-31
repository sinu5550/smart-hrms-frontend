"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/AuthProvider";
import { apiBaseUrl, tabClientId } from "@/services/api";
import { setLiveConnected } from "@/lib/liveStatus";

// One Server-Sent Events connection per logged-in tab (no polling while it is up).
// The server pushes {"topic": "..."} only when that data really changes; we then mark the matching
// queries stale, so only screens that are open refetch — once. Events caused by this same tab are
// skipped (that tab already refreshed after its own request).

const TOPIC_KEYS: Record<string, string[][]> = {
  payroll: [["payroll"]],
  attendance: [["attendance"], ["devices", "logs"], ["employees", "dashboard-stats"]],
  leave: [["admin", "leaves"], ["portal", "leave"], ["attendance"]],
  requests: [["roster-shift-requests"], ["dayoff-requests"], ["departments"], ["department"], ["attendance"]],
  loans: [["admin", "loans"], ["portal", "loans"], ["payroll"]],
  outwork: [["admin", "outwork"], ["portal", "outwork"], ["attendance"]],
  employees: [["employees"], ["registrations"]],
  registrations: [["registrations"]],
  notifications: [["notifications", "inbox"]],
};

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id;

  // Plain employees only care about their OWN attendance changes; admins / HR / dept heads see everyone
  const seesOthersRef = useRef(false);
  seesOthersRef.current = Boolean(
    user && (user.role !== "EMPLOYEE" || user.isOwner || user.isDeptHead || (user.headedDepartments && user.headedDepartments.length > 0))
  );

  useEffect(() => {
    if (!userId || typeof window === "undefined" || typeof EventSource === "undefined") return;

    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let stopped = false;
    let connectedOnce = false;

    const refresh = (topic: string) => {
      (TOPIC_KEYS[topic] || [[topic]]).forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
    };

    const connect = () => {
      const token = localStorage.getItem("access_token");
      if (!token || stopped) return;
      es = new EventSource(`${apiBaseUrl}/realtime/stream?token=${encodeURIComponent(token)}`);

      es.addEventListener("ready", () => {
        setLiveConnected(true);
        // After a reconnect, changes may have been missed while offline: refresh once
        if (connectedOnce) Object.keys(TOPIC_KEYS).forEach(refresh);
        connectedOnce = true;
        attempt = 0;
      });

      es.addEventListener("change", (e) => {
        try {
          const data = JSON.parse((e as MessageEvent).data || "{}") as { topic?: string; origin?: string; users?: string[] };
          if (!data.topic || (data.origin && data.origin === tabClientId)) return;
          if (data.topic === "attendance" && !seesOthersRef.current && Array.isArray(data.users) && !data.users.includes(userId)) return;
          // Personal notifications: only the receiver refreshes its bell
          if (data.topic === "notifications" && Array.isArray(data.users) && !data.users.includes(userId)) return;
          refresh(data.topic);
        } catch {
          /* ignore malformed event */
        }
      });

      es.onerror = () => {
        // Connection lost: polling comes back as a safety net until "ready" arrives again.
        setLiveConnected(false);
        // The browser retries by itself while the connection is just interrupted. If it gave up
        // (e.g. token expired -> 401), reconnect with the latest token after a short back-off.
        if (es && es.readyState === EventSource.CLOSED && !stopped) {
          es.close();
          es = null;
          attempt += 1;
          retryTimer = setTimeout(connect, Math.min(60000, 3000 * attempt));
        }
      };
    };

    connect();
    return () => {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      es?.close();
      setLiveConnected(false);
    };
  }, [userId, queryClient]);

  return <>{children}</>;
}
