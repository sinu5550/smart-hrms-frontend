'use client';

import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { apiClient } from "@/services/api";

type MyShiftHistoryResponse = {
  currentShift: { shiftName: string; startTime: string; endTime: string } | null;
  history: Array<{ effectiveFrom: string; isStart: boolean; shiftName: string; startTime: string | null; endTime: string | null }>;
};

const fmtDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

/** Employee's own shift history (read only). Late / extreme delay in the logs use the shift of each day. */
export function MyShiftHistory() {
  const { data, isLoading, isError } = useQuery<MyShiftHistoryResponse>({
    queryKey: ["attendance", "my-shift-history"],
    queryFn: async () => (await apiClient.get("/attendance/my-shift-history")).data,
    retry: false,
  });

  if (isError) return null;
  const rows = data?.history || [];

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-sm space-y-3">
      <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
        <History className="w-4 h-4 text-emerald-700" />
        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">My Shift</h3>
      </div>

      {isLoading ? (
        <p className="text-xs text-slate-400">Loading…</p>
      ) : (
        <>
          {data?.currentShift && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">Current shift</span>
              <span className="text-right">
                <span className="font-semibold text-slate-800">{data.currentShift.shiftName}</span>
                <span className="block text-[11px] text-slate-500 font-mono">
                  {data.currentShift.startTime} - {data.currentShift.endTime}
                </span>
              </span>
            </div>
          )}

          {rows.length > 1 && (
            <div className="pt-2 border-t border-slate-100">
              <p className="text-[11px] text-slate-500 mb-2">Shift history (late is checked against the shift of each day)</p>
              <ul className="space-y-2">
                {rows.map((r, i) => {
                  const until = i > 0 ? rows[i - 1].effectiveFrom : null;
                  return (
                    <li key={r.effectiveFrom} className="flex items-start justify-between gap-2 text-xs">
                      <span className="text-slate-600">
                        {r.isStart ? "Earlier" : `From ${fmtDate(r.effectiveFrom)}`}
                        <span className={`block text-[11px] ${until ? "text-slate-400" : "text-emerald-600"}`}>
                          {until ? `until ${fmtDate(until)}` : "till now"}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="font-medium text-slate-800">{r.shiftName}</span>
                        {r.startTime && (
                          <span className="block text-[11px] text-slate-500 font-mono">
                            {r.startTime} - {r.endTime}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
