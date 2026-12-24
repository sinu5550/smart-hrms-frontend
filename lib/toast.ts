// App-wide toast notifications.
// Call toast.success("Saved") / toast.error("...") from anywhere (components, handlers, helpers).
// <Toaster /> (mounted once in app/layout.tsx) shows them in the corner and hides them automatically.

export type ToastType = "success" | "error" | "info" | "warning";

export interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
  duration: number;
}

type Listener = (items: ToastItem[]) => void;

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<Listener>();
const MAX_VISIBLE = 4;

function emit() {
  listeners.forEach((l) => l(items));
}

function show(type: ToastType, message: unknown, duration?: number) {
  const text = typeof message === "string" ? message : message instanceof Error ? message.message : String(message ?? "");
  if (!text.trim()) return 0;
  // Same message already on screen: don't stack duplicates
  const dup = items.find((t) => t.type === type && t.message === text);
  if (dup) return dup.id;
  const id = nextId++;
  const ms = duration ?? (type === "error" ? 6000 : 3500);
  items = [...items, { id, type, message: text, duration: ms }].slice(-MAX_VISIBLE);
  emit();
  return id;
}

export function dismissToast(id: number) {
  const before = items.length;
  items = items.filter((t) => t.id !== id);
  if (items.length !== before) emit();
}

export function subscribeToasts(listener: Listener) {
  listeners.add(listener);
  listener(items);
  return () => {
    listeners.delete(listener);
  };
}

export const toast = {
  success: (message: unknown, duration?: number) => show("success", message, duration),
  error: (message: unknown, duration?: number) => show("error", message, duration),
  info: (message: unknown, duration?: number) => show("info", message, duration),
  warning: (message: unknown, duration?: number) => show("warning", message, duration),
  dismiss: dismissToast,
};
