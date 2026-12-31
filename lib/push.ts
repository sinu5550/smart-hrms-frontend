// Web push on this device: permission, subscription, and sending it to the server.
import { NotificationService } from "@/services/notification.service";

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function isStandaloneApp(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function keyToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function getRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (!existing) await navigator.serviceWorker.register("/sw.js");
  // Subscribing needs an active service worker: wait until it is running
  return navigator.serviceWorker.ready;
}

/** Subscribes this device (permission must already be granted) and saves it on the server. */
export async function syncPushSubscription(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const reg = await getRegistration();
  const publicKey = await NotificationService.getPublicKey();
  let sub = await reg.pushManager.getSubscription();
  // A subscription made with another key cannot receive our pushes: renew it
  if (sub) {
    const current = sub.options?.applicationServerKey;
    if (current) {
      const a = new Uint8Array(current);
      const b = keyToBytes(publicKey);
      if (a.length !== b.length || a.some((v, i) => v !== b[i])) {
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }
    }
  }
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
  }
  await NotificationService.subscribe(sub.toJSON());
  return true;
}

/** Asks for permission (must be called from a tap) and subscribes. */
export async function enablePush(): Promise<NotificationPermission> {
  if (!pushSupported()) return "denied";
  const permission = await Notification.requestPermission();
  if (permission === "granted") await syncPushSubscription();
  return permission;
}

export type DevicePushState = "unsupported" | "denied" | "off" | "on";

/** Push state of this device: on = permission granted AND subscribed. */
export async function devicePushState(): Promise<DevicePushState> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "off";
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return sub ? "on" : "off";
  } catch {
    return "off";
  }
}
