'use client';

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

// Light is always the default; dark only when the user picks it (saved per browser).
const KEY = "hrms-theme";

const subscribe = (cb: () => void) => {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  // Keep other open tabs on the same device in sync when the theme is changed.
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) document.documentElement.classList.toggle("dark", e.newValue === "dark");
  };
  window.addEventListener("storage", onStorage);
  return () => {
    obs.disconnect();
    window.removeEventListener("storage", onStorage);
  };
};
const getSnapshot = () => document.documentElement.classList.contains("dark");
const getServerSnapshot = () => false;

export function useIsDark() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function setTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem(KEY, dark ? "dark" : "light");
  } catch {}
}

/** Inline script for <head>: applies the saved theme before first paint (no flash). */
export const themeInitScript = `try{if(localStorage.getItem("${KEY}")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export function ThemeToggle({ className = "" }: { className?: string }) {
  const dark = useIsDark();
  return (
    <button
      type="button"
      onClick={() => setTheme(!dark)}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors ${className}`}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      aria-label="Toggle dark mode"
    >
      {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
}
