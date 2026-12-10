"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/AuthProvider";
import { apiBaseUrl, tabClientId } from "@/services/api";

// One Server-Sent Events connection per logged-in tab (no polling).
// The server pushes {"topic":"payroll"} only when payroll data really changes; we then mark
// every ["payroll", ...] query stale, so only the screens that are open refetch — once.
// Events caused by this same tab are skipped (that tab already refreshed after its own request).

const TOPIC_KEYS: Record<string, string[][]> = {
  payroll: [["payroll"]],
};

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id;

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
        // After a reconnect, changes may have been missed while offline: refresh once
        if (connectedOnce) Object.keys(TOPIC_KEYS).forEach(refresh);
        connectedOnce = true;
        attempt = 0;
      });

      es.addEventListener("change", (e) => {
        try {
          const data = JSON.parse((e as MessageEvent).data || "{}") as { topic?: string; origin?: string };
          if (!data.topic || (data.origin && data.origin === tabClientId)) return;
          refresh(data.topic);
        } catch {
          /* ignore malformed event */
        }
      });

      es.onerror = () => {
        // Browser retries by itself while the connection is just interrupted. If it gave up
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
    };
  }, [userId, queryClient]);

  return <>{children}</>;
}
