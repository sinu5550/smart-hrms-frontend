import { apiClient } from "@/services/api";

export interface NotificationSettings {
  enabled: boolean;
  language: "en" | "bn";
  lateWarning: {
    enabled: boolean;
    threshold: number;
    basis: "LATE" | "EXTREME";
    notifyAdmins: boolean;
  };
  sameDayLeave?: {
    enabled: boolean;
  };
}

export interface InboxItem {
  id: string;
  kind: string;
  title: string | null;
  body: string | null;
  readAt: string | null;
  createdAt: string;
}

export const NotificationService = {
  inbox: async (limit = 30): Promise<{ items: InboxItem[]; unread: number }> => {
    const { data } = await apiClient.get("/notifications/inbox", { params: { limit } });
    return data;
  },
  markRead: async (id?: string): Promise<void> => {
    await apiClient.post("/notifications/inbox/read", id ? { id } : {});
  },
  getPublicKey: async (): Promise<string> => {
    const { data } = await apiClient.get<{ publicKey: string }>("/notifications/vapid-public-key");
    return data.publicKey;
  },
  subscribe: async (subscription: PushSubscriptionJSON): Promise<void> => {
    await apiClient.post("/notifications/subscribe", { subscription });
  },
  unsubscribe: async (endpoint: string): Promise<void> => {
    await apiClient.post("/notifications/unsubscribe", { endpoint });
  },
  status: async (): Promise<{ devices: number; enabled: boolean }> => {
    const { data } = await apiClient.get("/notifications/status");
    return data;
  },
  test: async (language?: "en" | "bn"): Promise<{ devices: number }> => {
    const { data } = await apiClient.post("/notifications/test", { language });
    return data;
  },
  sendLateNow: async (): Promise<{ results: { name: string; employeeId?: string; late: number; devices: number }[]; threshold: number; basis: string }> => {
    const { data } = await apiClient.post("/notifications/late-warnings/send-now");
    return data;
  },
  sendSameDayLeaveNow: async (): Promise<{ results: { name: string; employeeId?: string; date: string; devices: number }[] }> => {
    const { data } = await apiClient.post("/notifications/same-day-leave/send-now");
    return data;
  },
  getSettings: async (): Promise<NotificationSettings> => {
    const { data } = await apiClient.get<NotificationSettings>("/notifications/settings");
    return data;
  },
  updateSettings: async (payload: Partial<NotificationSettings>): Promise<NotificationSettings> => {
    const { data } = await apiClient.patch<NotificationSettings>("/notifications/settings", payload);
    return data;
  },
};
