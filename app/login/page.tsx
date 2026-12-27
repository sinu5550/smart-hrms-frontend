'use client';

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { parseApiError } from "@/services/api";
import { Lock, User, ArrowRight, AlertCircle, Download } from "lucide-react";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Input } from "@/components/ui/input";
import InstallAppButton from "@/components/shared/InstallAppButton";

const ADMIN_ROLES = ["PLATFORM_ADMIN", "OWNER", "ADMIN", "HR"];

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isLocalHost, setIsLocalHost] = useState(false);

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const host = window.location.hostname;
      if (host === "localhost" || host === "127.0.0.1" || host.startsWith("192.168.")) {
        setIsLocalHost(true);
      }
    }
  }, []);

  // If already authenticated and not expired, redirect to appropriate portal immediately
  React.useEffect(() => {
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
      if (token) {
        const rawProfile = localStorage.getItem("user_profile");
        if (rawProfile) {
          const profile = JSON.parse(rawProfile);
          if (profile?.role && ADMIN_ROLES.includes(profile.role)) {
            router.replace("/admin");
            return;
          }
        }
        router.replace("/portal/attendance");
        return;
      }
    } catch {
      // In case of parsing error, stay on login form
    } finally {
      setIsCheckingAuth(false);
    }
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier || !password) {
      setError("Enter your email or employee ID and password.");
      return;
    }

    try {
      setIsSubmitting(true);
      setError("");
      const user = await login(identifier, password);
      if (user.mustChangePassword) {
        router.push("/portal/profile");
        return;
      }
      if (user.role && ADMIN_ROLES.includes(user.role)) {
        router.push("/admin");
      } else {
        router.push("/portal/attendance");
      }
    } catch (err: unknown) {
      setError(parseApiError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <main className="min-h-screen grid place-items-center app-surface text-slate-600 px-4">
        <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  return (
    <main className="min-h-screen grid md:grid-cols-[1.05fr_1fr] app-surface text-slate-800">
      {/* Brand panel (desktop) */}
      <section className="hidden md:flex flex-col justify-between hero-panel text-white p-10 lg:p-14">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-white/20 ring-1 ring-white/30 backdrop-blur flex items-center justify-center font-bold">H</div>
          <span className="font-semibold tracking-tight">HRMS Pro</span>
        </div>
        <div className="max-w-md">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            People, attendance and approvals — in one place.
          </h2>
          <p className="mt-4 text-sm text-slate-400 leading-relaxed">
            Live biometric attendance, leave and outwork approvals, payroll and employee self-service for your whole organization.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-4 text-xs">
            {[
              ["Attendance", "Device & portal punches"],
              ["Approvals", "Leave, outwork, loans"],
              ["Self-service", "Mobile employee portal"],
            ].map(([t, d]) => (
              <div key={t} className="border-l-2 border-white/60 pl-3">
                <p className="font-semibold text-white">{t}</p>
                <p className="text-slate-400 mt-0.5">{d}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="text-[11px] text-slate-500">© {new Date().getFullYear()} HRMS Pro</p>
      </section>

      <section className="flex flex-col items-center justify-center gap-4 p-4 sm:p-8">
      <div className="w-full max-w-sm bg-white/90 backdrop-blur border border-slate-200/70 rounded-2xl shadow-lg p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="md:hidden w-10 h-10 brand-mark rounded-xl flex items-center justify-center text-white font-bold mb-4">
            H
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">HRMS Portal Sign In</h1>
          <p className="text-xs text-slate-500">Enter your employee credentials to access portal & attendance.</p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-rose-700 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Employee ID or Email
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <Input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Email address or employee ID"
                required
                className="h-11 rounded-lg pl-10 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
            <div className="relative">
              <PasswordInput
                leadingIcon={<Lock className="w-4 h-4" />}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                className="pl-10 py-2.5 rounded-lg bg-white border border-slate-200 focus:border-emerald-500 focus:outline-none text-xs text-slate-900 placeholder-slate-400"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
          >
            {isSubmitting ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 text-center space-y-3">
          {isLocalHost && (
            <a
              href="/downloads/SmartHRM-Biometric-Agent.zip"
              download="SmartHRM-Biometric-Agent.zip"
              className="hidden md:inline-flex w-full items-center justify-center gap-2 px-3 py-2.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg transition shadow-sm"
              title="Download complete standalone biometric cloud bridge agent (Zero Node.js setup needed)"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Download SmartHRM Biometric Gateway (Standalone)</span>
            </a>
          )}

          <div>
            <p className="text-[11px] text-slate-500">
              Forgot credentials? Contact your HR operations desk for assistance.
            </p>
            <a href="/register-organization" className="mt-1 inline-block text-xs font-semibold text-emerald-700 hover:underline">
              Create an organization workspace
            </a>
          </div>
        </div>
      </div>
      <InstallAppButton />
      </section>
    </main>
  );
}
