import { Toaster } from "@/components/shared/Toaster";
import type { Metadata } from "next";
import "./theme.css";
import "./globals.css";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { ConfirmProvider } from "@/components/providers/ConfirmProvider";
import { RealtimeProvider } from "@/components/providers/RealtimeProvider";
import { PwaRegister } from "@/components/shared/PwaRegister";
import { PushPrompt } from "@/components/shared/PushPrompt";
import { ThemeSync } from "@/components/shared/ThemeToggle";

export const metadata: Metadata = {
  title: "HRMS Pro",
  description: "Next.js Mobile Attendance & HR Administration Suite",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "HRMS Pro",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" translate="no" className="notranslate" suppressHydrationWarning>
      <head>
        {/* Browser auto-translate rewrites page text and crashes React ("page couldn't load"), so it is turned off */}
        <meta name="google" content="notranslate" />
        {/* Light is the default; apply a saved dark preference before first paint */}
        <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("hrms-theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}` }} />
        {/* Catch the install prompt even if it fires before React mounts */}
        <script dangerouslySetInnerHTML={{ __html: `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__hrmsInstallPrompt=e;window.dispatchEvent(new Event("hrms-install-ready"))});` }} />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="theme-color" content="#047857" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="HRMS Pro" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Geist:wght@300..700&family=Geist+Mono:wght@400..600&display=swap" rel="stylesheet" />
        {/* Only the Taka sign (U+09F3) from a Bengali font, so ৳ renders at full size; all other text is unchanged */}
        <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;500;600;700;800&text=%E0%A7%B3&display=swap" rel="stylesheet" />
      </head>
      <body className="antialiased min-h-screen bg-page text-slate-800 font-sans">
        <QueryProvider>
          <AuthProvider>
            <RealtimeProvider>
              <ConfirmProvider>
                {children}
                <PwaRegister />
                <PushPrompt />
                <Toaster />
                <ThemeSync />
              </ConfirmProvider>
            </RealtimeProvider>
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
