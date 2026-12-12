'use client';

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Trophy, Medal } from "lucide-react";
import { apiClient } from "@/services/api";
import { Card, CardHeader, Avatar, Pagination, usePagination, EmptyState } from "@/components/ui/kit";

type Row = {
  userId: string;
  employeeId: string;
  fullName: string;
  avatarUrl?: string | null;
  department: string;
  designation?: string | null;
  presentDays: number;
  onTimeDays: number;
  lateDays: number;
  onTimeRate: number;
  avgCheckIn: string | null;
  rank: number | null;
};

const bdMonth = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date()).slice(0, 7);

const to12h = (hhmm: string | null) => {
  if (!hhmm) return "—";
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

// Podium accents: quiet metallic tones, not loud colours
const PODIUM = [
  { label: "1st", ring: "ring-amber-300", chip: "bg-amber-50 text-amber-700 ring-amber-200", bar: "bg-amber-400" },
  { label: "2nd", ring: "ring-slate-300", chip: "bg-slate-100 text-slate-700 ring-slate-200", bar: "bg-slate-400" },
  { label: "3rd", ring: "ring-orange-300", chip: "bg-orange-50 text-orange-700 ring-orange-200", bar: "bg-orange-400" },
];

export function PunctualityLeaderboard() {
  const [month, setMonth] = useState(bdMonth());
  const { data, isLoading } = useQuery({
    queryKey: ["attendance", "punctuality", month],
    queryFn: async () => (await apiClient.get<{ month: string; rows: Row[] }>("/attendance/admin/punctuality", { params: { month } })).data,
    staleTime: 30_000,
  });

  const ranked = (data?.rows || []).filter((r) => r.rank !== null);
  const top = ranked.slice(0, 3);
  const pg = usePagination(ranked, 8, month);

  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Punctuality Leaderboard"
        subtitle="On-time arrivals this month — best employees first"
        icon={Trophy}
        action={
          <input
            type="month"
            value={month}
            max={bdMonth()}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="h-8 px-2 rounded-md border border-slate-200 bg-white text-[12.5px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            aria-label="Select month"
          />
        }
      />

      {isLoading ? (
        <div className="p-5 grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 rounded-lg bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : ranked.length === 0 ? (
        <EmptyState icon={Medal} title="No attendance this month yet" description="Rankings appear as soon as employees start punching in." />
      ) : (
        <>
          {/* Top 3 */}
          <div className="p-4 grid gap-3 sm:grid-cols-3 border-b border-slate-100">
            {top.map((r, i) => (
              <Link
                key={r.userId}
                href={`/admin/attendance/individual?userId=${r.userId}`}
                className="group relative rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-300 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className={`inline-flex rounded-full ring-2 ${PODIUM[i].ring}`}>
                    <Avatar name={r.fullName} src={r.avatarUrl} size={40} />
                  </span>
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ring-1 ring-inset ${PODIUM[i].chip}`}>{PODIUM[i].label}</span>
                </div>
                <p className="mt-3 text-[13.5px] font-semibold text-slate-900 truncate group-hover:text-emerald-700">{r.fullName}</p>
                <p className="text-[11.5px] text-slate-500 truncate">{r.department}</p>
                <div className="mt-3 flex items-end justify-between">
                  <div>
                    <p className="text-[20px] leading-6 font-semibold tabular-nums text-slate-900">{r.onTimeRate}%</p>
                    <p className="text-[11px] text-slate-500">on time</p>
                  </div>
                  <p className="text-[11.5px] text-slate-500 text-right tabular-nums">
                    {r.onTimeDays}/{r.presentDays} days
                    <br />
                    avg {to12h(r.avgCheckIn)}
                  </p>
                </div>
                <div className="mt-3 h-1 rounded-full bg-slate-100 overflow-hidden">
                  <div className={`h-full ${PODIUM[i].bar}`} style={{ width: `${r.onTimeRate}%` }} />
                </div>
              </Link>
            ))}
          </div>

          {/* Full ranking */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="bg-slate-50/70 text-[11px] uppercase border-b border-slate-100">
                <tr>
                  <th className="py-2.5 px-4 w-14">Rank</th>
                  <th className="py-2.5 px-4">Employee</th>
                  <th className="py-2.5 px-4 text-right">Present</th>
                  <th className="py-2.5 px-4 text-right">On time</th>
                  <th className="py-2.5 px-4 text-right">Late</th>
                  <th className="py-2.5 px-4 w-40">On-time rate</th>
                  <th className="py-2.5 px-4 text-right">Avg in</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pg.pageItems.map((r) => (
                  <tr key={r.userId} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-2.5 px-4 tabular-nums font-medium text-slate-500">#{r.rank}</td>
                    <td className="py-2.5 px-4">
                      <Link href={`/admin/attendance/individual?userId=${r.userId}`} className="flex items-center gap-2.5 min-w-0 group">
                        <Avatar name={r.fullName} src={r.avatarUrl} size={28} />
                        <span className="min-w-0">
                          <span className="block font-medium text-slate-900 truncate group-hover:text-emerald-700">{r.fullName}</span>
                          <span className="block text-[11px] text-slate-500 truncate">{r.employeeId} · {r.department}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-slate-700">{r.presentDays}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-emerald-700 font-medium">{r.onTimeDays}</td>
                    <td className={`py-2.5 px-4 text-right tabular-nums ${r.lateDays > 0 ? "text-rose-600 font-medium" : "text-slate-400"}`}>{r.lateDays}</td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full ${r.onTimeRate >= 90 ? "bg-emerald-500" : r.onTimeRate >= 70 ? "bg-amber-400" : "bg-rose-400"}`}
                            style={{ width: `${r.onTimeRate}%` }}
                          />
                        </div>
                        <span className="w-11 text-right tabular-nums text-slate-700">{r.onTimeRate}%</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-slate-600 whitespace-nowrap">{to12h(r.avgCheckIn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={pg.pageSize} onPageChange={pg.setPage} />
        </>
      )}
    </Card>
  );
}
