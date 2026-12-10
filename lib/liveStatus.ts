"use client";

import { useSyncExternalStore } from "react";

// Is the live (Server-Sent Events) connection up?
// While it is, screens do NOT poll: they refetch only when the server says data changed.
// If it drops (network / proxy problem), the old interval comes back as a safety net until it reconnects.

let connected = false;
const listeners = new Set<() => void>();

export function setLiveConnected(value: boolean) {
  if (connected === value) return;
  connected = value;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLiveConnected() {
  return useSyncExternalStore(subscribe, () => connected, () => false);
}

/** Use as `refetchInterval: useLivePoll(10000)` — false while live updates are working. */
export function useLivePoll(fallbackMs: number): number | false {
  return useLiveConnected() ? false : fallbackMs;
}
