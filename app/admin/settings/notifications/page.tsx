"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing, CalendarX, Clock, Languages, Send, Smartphone, Users } from "lucide-react";
import { PageHeader, Card, CardHeader } from "@/components/ui/kit";
import { NotificationService, type NotificationSettings } from "@/services/notification.service";
import { parseApiError } from "@/services/api";
import { enablePush, pushSupported } from "@/lib/push";
import { toast } from "@/lib/toast";
import { formatDate } from "@/lib/utils";
import { useConfirm } from "@/components/providers/ConfirmProvider";

function Switch({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? "bg-emerald-600" : "bg-slate-300"
      }`}
    >
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );
}

const COMING_SOON = [
  "Leave request approved / rejected",
  "Shift change & day-off request status",
  "Missed check-out reminder",
  "Payslip published",
  "Holiday reminder (day before)",
  "Company announcements",
];

export default function NotificationSettingsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["notification-settings"], queryFn: NotificationService.getSettings });
  const { data: status, refetch: refetchStatus } = useQuery({ queryKey: ["notification-status"], queryFn: NotificationService.status });
  const [form, setForm] = useState<NotificationSettings | null>(null);
  const [busyDevice, setBusyDevice] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (data) setForm(data);
  }, [data]);

  const save = useMutation({
    mutationFn: (s: NotificationSettings) => NotificationService.updateSettings(s),
    onSuccess: (saved) => {
      queryClient.setQueryData(["notification-settings"], saved);
      toast.success("Notification settings saved.");
    },
    onError: (err) => toast.error(parseApiError(err)),
  });

  const confirm = useConfirm();
  const [sendResult, setSendResult] = useState<Awaited<ReturnType<typeof NotificationService.sendLateNow>> | null>(null);
  const sendNow = useMutation({
    mutationFn: () => NotificationService.sendLateNow(),
    onSuccess: (r) => {
      setSendResult(r);
      const reached = r.results.filter((x) => x.devices > 0).length;
      toast.success(
        r.results.length
          ? `Warning sent to ${r.results.length} employee${r.results.length === 1 ? "" : "s"} (${reached} received it on their phone).`
          : "No employee is over the limit this month."
      );
    },
    onError: (err) => toast.error(parseApiError(err)),
  });
  const onSendNow = async () => {
    if (data && JSON.stringify(data) !== JSON.stringify(form)) {
      toast.warning("Save the settings first, then send.");
      return;
    }
    const ok = await confirm({
      title: "Send late warning now?",
      message: `Every employee who is already late ${form?.lateWarning.threshold} or more days this month gets the warning now (in their notification list, and on their phone if notifications are on).`,
      tone: "warning",
      confirmText: "Yes, send now",
    });
    if (ok) sendNow.mutate();
  };

  const [leaveResult, setLeaveResult] = useState<Awaited<ReturnType<typeof NotificationService.sendSameDayLeaveNow>> | null>(null);
  const sendLeaveNow = useMutation({
    mutationFn: () => NotificationService.sendSameDayLeaveNow(),
    onSuccess: (r) => {
      setLeaveResult(r);
      const reached = r.results.filter((x) => x.devices > 0).length;
      toast.success(
        r.results.length
          ? `Warning sent to ${r.results.length} employee${r.results.length === 1 ? "" : "s"} (${reached} received it on their phone).`
          : "No pending same-day leave application in the last 30 days."
      );
    },
    onError: (err) => toast.error(parseApiError(err)),
  });
  const onSendLeaveNow = async () => {
    if (data && JSON.stringify(data) !== JSON.stringify(form)) {
      toast.warning("Save the settings first, then send.");
      return;
    }
    const ok = await confirm({
      title: "Send same-day leave warning now?",
      message:
        "Every employee with a pending leave application (last 30 days) that was submitted on the leave day itself gets the warning now. Those already warned get it again on their phone.",
      tone: "warning",
      confirmText: "Yes, send now",
    });
    if (ok) sendLeaveNow.mutate();
  };

  const test = useMutation({
    mutationFn: () => NotificationService.test(form?.language),
    onSuccess: (r) => toast.success(`Test notification sent to ${r.devices} device${r.devices === 1 ? "" : "s"}.`),
    onError: (err) => toast.error(parseApiError(err)),
  });

  const enableHere = async () => {
    if (!pushSupported()) {
      toast.warning("This browser does not support push notifications. On iPhone, install the app to the Home Screen first.");
      return;
    }
    setBusyDevice(true);
    try {
      const r = await enablePush();
      if (r === "granted") {
        toast.success("Notifications turned on for this device.");
        refetchStatus();
      } else {
        toast.warning("Notifications are blocked for this site. Allow them from the browser settings.");
      }
    } catch {
      toast.error("Could not turn on notifications on this device.");
    } finally {
      setBusyDevice(false);
    }
  };

  if (isLoading || !form) {
    return <div className="p-6 text-sm text-slate-500">Loading notification settings...</div>;
  }

  const lw = form.lateWarning;
  const setLw = (patch: Partial<NotificationSettings["lateWarning"]>) => setForm({ ...form, lateWarning: { ...lw, ...patch } });
  const off = !form.enabled;
  const sameDayOn = form.sameDayLeave?.enabled ?? true;

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader
        title="Notification Settings"
        description="Choose which push notifications employees get on their phone (installed app)."
        actions={
          <button
            type="button"
            onClick={() => save.mutate(form)}
            disabled={save.isPending}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold"
          >
            {save.isPending ? "Saving..." : "Save settings"}
          </button>
        }
      />

      <Card>
        <CardHeader
          title="Push notifications"
          subtitle="Master switch for this company"
          icon={Bell}
          action={<Switch checked={form.enabled} onChange={(v) => setForm({ ...form, enabled: v })} />}
        />
        <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Languages className="w-4 h-4 text-slate-500" />
            <div>
              <p className="text-[13px] font-semibold text-slate-800">Notification language</p>
              <p className="text-[12px] text-slate-500">Text of the notifications employees receive</p>
            </div>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            {(["en", "bn"] as const).map((l) => (
              <button
                key={l}
                type="button"
                disabled={off}
                onClick={() => setForm({ ...form, language: l })}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold transition disabled:opacity-50 ${
                  form.language === l ? "bg-white text-emerald-700 shadow-sm border border-slate-200" : "text-slate-500"
                }`}
              >
                {l === "en" ? "English" : "বাংলা"}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card className={off ? "opacity-60" : ""}>
        <CardHeader
          title="Late attendance warning"
          subtitle="Warn an employee each time they pile up more late days in a month"
          icon={Clock}
          action={<Switch checked={lw.enabled} disabled={off} onChange={(v) => setLw({ enabled: v })} />}
        />
        <div className={`px-5 py-4 space-y-4 ${!lw.enabled || off ? "pointer-events-none opacity-60" : ""}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-slate-800">Send the warning after</p>
              <p className="text-[12px] text-slate-500">
                Sent again every {lw.threshold} late days in the same month ({[1, 2, 3].map((k) => k * lw.threshold).join(", ")}...). Count restarts each month.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={31}
                value={lw.threshold}
                onChange={(e) => setLw({ threshold: Math.max(1, Math.min(31, Number(e.target.value) || 1)) })}
                className="w-20 h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
              <span className="text-sm text-slate-600">days</span>
            </div>
          </div>

          <div>
            <p className="text-[13px] font-semibold text-slate-800 mb-2">Count as late when</p>
            <div className="grid sm:grid-cols-2 gap-2">
              {[
                { v: "LATE" as const, t: "Late after grace period", d: "Check-in after shift start + grace time" },
                { v: "EXTREME" as const, t: "Extreme delay only", d: "Check-in past the shift's extreme delay limit" },
              ].map((o) => (
                <button
                  key={o.v}
                  type="button"
                  onClick={() => setLw({ basis: o.v })}
                  className={`text-left p-3 rounded-lg border transition ${
                    lw.basis === o.v ? "border-emerald-500 bg-emerald-50/60 ring-1 ring-emerald-500" : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <p className="text-[13px] font-semibold text-slate-800">{o.t}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{o.d}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-slate-500" />
              <div>
                <p className="text-[13px] font-semibold text-slate-800">Also notify Owner / Admin / HR</p>
                <p className="text-[12px] text-slate-500">They get a notice for each employee who reaches the limit</p>
              </div>
            </div>
            <Switch checked={lw.notifyAdmins} onChange={(v) => setLw({ notifyAdmins: v })} />
          </div>
        </div>
        {!off && lw.enabled && (
          <div className="px-5 py-4 border-t border-slate-100 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-semibold text-slate-800">Already late this month?</p>
                <p className="text-[12px] text-slate-500">Send the warning now to everyone who is already over the limit.</p>
              </div>
              <button
                type="button"
                onClick={onSendNow}
                disabled={sendNow.isPending}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-semibold"
              >
                <Send className="w-4 h-4" /> {sendNow.isPending ? "Sending..." : "Send now"}
              </button>
            </div>
            {sendResult && sendResult.results.length > 0 && (
              <ul className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                {sendResult.results.map((r) => (
                  <li key={r.name + r.employeeId} className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                    <span className="text-slate-800 truncate">
                      {r.name} {r.employeeId && <span className="text-slate-400">({r.employeeId})</span>}
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span className="text-slate-500">{r.late} late days</span>
                      {r.devices > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">On phone</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-50 text-slate-500 border border-slate-200 text-[10px] font-semibold" title="Saved in their notification list. They get it on the phone once they turn notifications on.">
                          In app only
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {sendResult && sendResult.results.some((r) => r.devices === 0) && (
              <p className="text-[11px] text-slate-500 leading-snug">
                &quot;In app only&quot;: the warning is in their notification bell. It reaches their phone automatically as soon as they turn on notifications in the installed app.
              </p>
            )}
          </div>
        )}
      </Card>

      <Card className={off ? "opacity-60" : ""}>
        <CardHeader
          title="Same-day leave warning"
          subtitle="Warn an employee who applies for leave on the leave day itself (not at least one day before)"
          icon={CalendarX}
          action={<Switch checked={sameDayOn} disabled={off} onChange={(v) => setForm({ ...form, sameDayLeave: { enabled: v } })} />}
        />
        <p className="px-5 py-4 text-[12px] text-slate-500 leading-snug">
          Sent automatically as soon as such an application is submitted, once per application, in the language chosen above.
          It only warns the employee: the application stays pending and you approve or reject it yourself.
        </p>
        {!off && sameDayOn && (
          <div className="px-5 py-4 border-t border-slate-100 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-semibold text-slate-800">Send manually</p>
                <p className="text-[12px] text-slate-500">Send the warning now for pending same-day applications (last 30 days).</p>
              </div>
              <button
                type="button"
                onClick={onSendLeaveNow}
                disabled={sendLeaveNow.isPending}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-semibold"
              >
                <Send className="w-4 h-4" /> {sendLeaveNow.isPending ? "Sending..." : "Send now"}
              </button>
            </div>
            {leaveResult && leaveResult.results.length > 0 && (
              <ul className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                {leaveResult.results.map((r, i) => (
                  <li key={r.name + r.date + i} className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                    <span className="text-slate-800 truncate">
                      {r.name} {r.employeeId && <span className="text-slate-400">({r.employeeId})</span>}
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span className="text-slate-500">Leave {formatDate(r.date)}</span>
                      {r.devices > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">On phone</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-50 text-slate-500 border border-slate-200 text-[10px] font-semibold">In app only</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="This device" subtitle={`Notifications on for ${status?.devices ?? 0} of your device(s)`} icon={Smartphone} />
        <div className="px-5 py-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={enableHere}
            disabled={busyDevice}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <BellRing className="w-4 h-4" /> {busyDevice ? "Turning on..." : "Turn on for this device"}
          </button>
          <button
            type="button"
            onClick={() => test.mutate()}
            disabled={test.isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-sm font-semibold text-white disabled:opacity-60"
          >
            <Send className="w-4 h-4" /> {test.isPending ? "Sending..." : "Send test notification"}
          </button>
        </div>
        <p className="px-5 pb-4 text-[12px] text-slate-500 leading-snug">
          Employees turn notifications on from the installed app (a card asks them). Notifications use the phone&apos;s normal
          notification sound and vibration. On iPhone, notifications work only when the app is added to the Home Screen.
        </p>
      </Card>

      <Card>
        <CardHeader title="More notifications" subtitle="Coming next" icon={Bell} />
        <ul className="px-5 py-4 grid sm:grid-cols-2 gap-2">
          {COMING_SOON.map((t) => (
            <li key={t} className="flex items-center justify-between gap-2 text-[13px] text-slate-600 border border-dashed border-slate-200 rounded-lg px-3 py-2">
              <span>{t}</span>
              <span className="text-[10px] font-semibold text-slate-400 uppercase">Soon</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
