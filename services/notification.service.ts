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
}

export const NotificationService = {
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
  getSettings: async (): Promise<NotificationSettings> => {
    const { data } = await apiClient.get<NotificationSettings>("/notifications/settings");
    return data;
  },
  updateSettings: async (payload: Partial<NotificationSettings>): Promise<NotificationSettings> => {
    const { data } = await apiClient.patch<NotificationSettings>("/notifications/settings", payload);
    return data;
  },
};
