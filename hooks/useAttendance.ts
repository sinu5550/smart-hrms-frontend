'use client';

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLivePoll } from "@/lib/liveStatus";
import { AttendanceService, BreakType } from "@/services/attendance.service";
import { QUERY_KEYS } from "./queryKeys";

export function useAttendanceByDate(query: string | { date?: string; startDate?: string; endDate?: string; userId?: string }) {
  const livePoll = useLivePoll(10000);
  const queryParam = typeof query === "string" ? { date: query } : query;
  return useQuery({
    queryKey: QUERY_KEYS.attendance.list(queryParam),
    queryFn: () => AttendanceService.getByDate(query),
    enabled: typeof query === "string" ? Boolean(query) : Boolean(query?.date || query?.startDate),
    refetchInterval: livePoll, // live push; 10s poll only if the live connection is down
    refetchIntervalInBackground: false, // Never poll when admin minimizes or switches tab
  });
}

export function useAttendanceSummaryReport(query: { startDate: string; endDate: string; departmentId?: string }) {
  return useQuery({
    queryKey: ["attendance", "summary-report", query],
    queryFn: () => AttendanceService.getSummaryReport(query),
    enabled: Boolean(query.startDate && query.endDate),
  });
}

export function useIndividualAttendanceReport(query: { userId?: string; month?: string; startDate?: string; endDate?: string }) {
  return useQuery({
    queryKey: ["attendance", "individual-report", query],
    queryFn: () => AttendanceService.getIndividualReport({ userId: query.userId!, month: query.month, startDate: query.startDate, endDate: query.endDate }),
    enabled: Boolean(query.userId),
  });
}

export function useAdminLateRequests(status?: string, enabled: boolean = true) {
  const livePoll = useLivePoll(10000);
  return useQuery({
    queryKey: ["attendance", "admin-late-requests", status || "ALL"],
    queryFn: () => AttendanceService.getAdminLateRequests(status),
    refetchInterval: livePoll,
    enabled,
  });
}

import { useAuth } from "@/components/auth/AuthProvider";

export function useMyTodayAttendance() {
  const { user } = useAuth();
  const livePoll = useLivePoll(10000);
  return useQuery({
    queryKey: QUERY_KEYS.attendance.myToday(user?.id),
    queryFn: () => AttendanceService.getTodayStatus(),
    enabled: Boolean(user?.id),
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: (query) => {
      // If user has already checked out for the day, stop polling completely to save battery and network!
      if (query.state.data?.checkedOut || query.state.data?.attendance?.currentState === "CHECKED_OUT") {
        return false;
      }
      return livePoll; // live push; 10s poll only if the live connection is down
    },
    refetchIntervalInBackground: false, // Freeze polling when app/tab is in the background
  });
}

export function useAttendanceActions() {
  const queryClient = useQueryClient();

  const checkInMutation = useMutation({
    mutationFn: (payload: string | { qrSecret: string; latitude?: number; longitude?: number; address?: string; selfieUrl?: string }) =>
      AttendanceService.checkIn(payload),
    onSuccess: () => {
      // Revalidate cache without forced refetch
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.attendance.all });
    },
  });

  const startBreakMutation = useMutation({
    mutationFn: (breakType: BreakType) => AttendanceService.startBreak(breakType),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.attendance.all });
    },
  });

  const endBreakMutation = useMutation({
    mutationFn: () => AttendanceService.endBreak(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.attendance.all });
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: (payload: { qrSecret?: string; isOutworkCheckOut?: boolean; latitude?: number; longitude?: number; address?: string } | string) =>
      AttendanceService.checkOut(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.attendance.all });
    },
  });

  const submitLateReasonMutation = useMutation({
    mutationFn: (reason: string) => AttendanceService.submitLateReason(reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.attendance.all });
    },
  });

  return {
    checkIn: checkInMutation,
    startBreak: startBreakMutation,
    endBreak: endBreakMutation,
    checkOut: checkOutMutation,
    submitLateReason: submitLateReasonMutation,
  };
}
