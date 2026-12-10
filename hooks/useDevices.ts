import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  deviceService,
  BiometricDevice,
  BiometricRawLog,
  RegisterDevicePayload,
} from "@/services/device.service";
import { QUERY_KEYS } from "./queryKeys";
import { useLivePoll } from "@/lib/liveStatus";

export function useBiometricDevices() {
  return useQuery<BiometricDevice[]>({
    queryKey: QUERY_KEYS.devices.list(),
    queryFn: () => deviceService.getAll(),
  });
}

export function useBiometricRawLogs() {
  const livePoll = useLivePoll(10000);
  return useQuery<BiometricRawLog[]>({
    queryKey: QUERY_KEYS.devices.logs(),
    queryFn: () => deviceService.getRecentLogs(),
    refetchInterval: livePoll, // live push; 10s poll only if the live connection is down
  });
}

export function useRegisterBiometricDevice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: RegisterDevicePayload) => deviceService.register(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.devices.all });
    },
  });
}

export function useDeleteBiometricDevice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deviceService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.devices.all });
    },
  });
}

export function useUpdateBiometricDevice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<RegisterDevicePayload> }) =>
      deviceService.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.devices.all });
    },
  });
}
