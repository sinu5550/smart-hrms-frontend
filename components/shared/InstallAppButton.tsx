"use client";

import React, { useEffect, useState } from "react";
import { Download, X, Smartphone, CheckCircle2 } from "lucide-react";

// "Install App" button for the sign-in screen.
// Shown only in a normal browser tab; hidden when the page runs inside the installed app (PWA).
// Uses the browser's install prompt when available (captured early in app/layout.tsx),
// otherwise shows step-by-step instructions for the device.

type Platform = "ios" | "android" | "desktop";

function isStandaloneApp() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectPlatform(): Platform {
  const ua = window.navigator.userAgent.toLowerCase();
  const apple = /iphone|ipad|ipod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (apple) return "ios";
  if (/android/.test(ua)) return "android";
  return "desktop";
}

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export default function InstallAppButton() {
  const [ready, setReady] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [platform, setPlatform] = useState<Platform>("desktop");
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const w = window as unknown as { __hrmsInstallPrompt?: InstallPromptEvent | null };
    // Decide after mount (browser-only checks); avoids a server/client mismatch
    const init = requestAnimationFrame(() => {
      setStandalone(isStandaloneApp());
      setPlatform(detectPlatform());
      if (w.__hrmsInstallPrompt) setPromptEvent(w.__hrmsInstallPrompt);
      setReady(true);
    });

    const onReady = () => {
      if (w.__hrmsInstallPrompt) setPromptEvent(w.__hrmsInstallPrompt);
    };
    const onPrompt = (e: Event) => {
      e.preventDefault();
      w.__hrmsInstallPrompt = e as InstallPromptEvent;
      setPromptEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
      setShowGuide(false);
    };
    const mq = window.matchMedia("(display-mode: standalone)");
    const onModeChange = () => setStandalone(isStandaloneApp());

    window.addEventListener("hrms-install-ready", onReady);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    mq.addEventListener?.("change", onModeChange);
    return () => {
      cancelAnimationFrame(init);
      window.removeEventListener("hrms-install-ready", onReady);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      mq.removeEventListener?.("change", onModeChange);
    };
  }, []);

  // Inside the installed app: no button
  if (!ready || standalone) return null;

  const install = async () => {
    const w = window as unknown as { __hrmsInstallPrompt?: InstallPromptEvent | null };
    const ev = promptEvent || w.__hrmsInstallPrompt || null;
    if (!ev) {
      setShowGuide(true);
      return;
    }
    try {
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice?.outcome === "accepted") setInstalled(true);
    } catch {
      setShowGuide(true);
    } finally {
      // A browser install prompt can be used only once
      w.__hrmsInstallPrompt = null;
      setPromptEvent(null);
    }
  };

  return (
    <>
      <div className="w-full max-w-sm">
        {installed ? (
          <div className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4" />
            App installed. Open it from your home screen / desktop.
          </div>
        ) : (
          <button
            type="button"
            onClick={install}
            className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl border border-emerald-200 bg-white/90 backdrop-blur hover:bg-emerald-50 text-emerald-800 text-sm font-semibold shadow-sm transition"
          >
            <Download className="w-4 h-4" />
            Install App
            <span className="text-[11px] font-normal text-slate-500">· one-tap access</span>
          </button>
        )}
      </div>

      {showGuide && (
        <div className="fixed inset-0 z-[90] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowGuide(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Install the app</h3>
                  <p className="text-[11px] text-slate-500">অ্যাপ ইনস্টল করার নিয়ম</p>
                </div>
              </div>
              <button type="button" onClick={() => setShowGuide(false)} className="p-1 rounded hover:bg-slate-100 text-slate-500" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs text-slate-700 list-decimal pl-4">
              {platform === "ios" && (
                <>
                  <li>Open this page in <b>Safari</b>.</li>
                  <li>Tap the <b>Share</b> button (square with an arrow) at the bottom.</li>
                  <li>Choose <b>Add to Home Screen</b>, then tap <b>Add</b>.</li>
                </>
              )}
              {platform === "android" && (
                <>
                  <li>Open this page in <b>Chrome</b>.</li>
                  <li>Tap the <b>⋮</b> menu at the top right.</li>
                  <li>Tap <b>Install app</b> (or <b>Add to Home screen</b>), then <b>Install</b>.</li>
                </>
              )}
              {platform === "desktop" && (
                <>
                  <li>Open this page in <b>Chrome</b> or <b>Edge</b>.</li>
                  <li>Click the <b>install icon</b> at the right end of the address bar.</li>
                  <li>
                    Or open the <b>⋮</b> menu → <b>Cast, save and share</b> → <b>Install page as app</b> (Edge: <b>Apps</b> → <b>Install this site as an app</b>).
                  </li>
                </>
              )}
            </ol>
            <p className="text-[11px] text-slate-500">If the app is already installed, open it from your home screen or desktop.</p>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
