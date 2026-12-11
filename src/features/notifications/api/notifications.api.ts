import apiClient from "../../../lib/api-client";
import { apolloClient } from "../../../lib/graphql/client";
import { NOTIFICATIONS_QUERY } from "../../../lib/graphql/queries";
import { Notification } from "../types/notification.types";
import {
  isDemoMode,
  readDemo,
  writeDemo,
  demoRequest,
} from "../../../lib/demo/demo-store";
import {
  getNotificationPreferences,
  isNotificationTypeEnabled,
} from "../../../lib/notification-preferences";

export const filterNotifications = (items: Notification[]): Notification[] => {
  const preferences = getNotificationPreferences();
  return items.filter((item) => isNotificationTypeEnabled(item.type, preferences));
};

export const notificationsApi = {
  getNotifications: async (): Promise<Notification[]> => {
    if (isDemoMode()) return filterNotifications(readDemo().notifications as Notification[]);
    const { data } = await apolloClient.query<{ notifications: Notification[] }>({
      query: NOTIFICATIONS_QUERY,
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: { fetchOptions: { cache: "no-store" } },
    });
    return filterNotifications(data?.notifications ?? []);
  },

  markRead: async (
    ids: string[],
    token: string | null = null,
    all = false,
  ): Promise<void> => {
    if (isDemoMode()) {
      const state = readDemo();
      state.notifications = state.notifications.map((item) =>
        all || ids.includes(item.id) ? { ...item, isUnread: false } : item,
      );
      writeDemo(state);
      return;
    }

    if (!all && ids.length === 0) return;
    await apiClient.post(
      "/api/user/notifications/read",
      all ? { all: true } : { ids },
      { token },
    );
  },

  respond: async (
    id: string,
    action: "ACCEPT" | "DECLINE" | string,
    token: string | null = null,
  ): Promise<string | undefined> => {
    if (isDemoMode()) {
      if (action === "ACCEPT") {
        const notification = readDemo().notifications.find(
          (item) => item.id === id,
        );
        if (
          notification?.type === "GROUP_INVITE" &&
          notification.link?.startsWith("/group/")
        ) {
          await demoRequest(
            `/api/group/${notification.link.split("/").pop()}/join`,
            "POST",
            {},
          );
        }
      }
      return;
    }

    const result = await apiClient.post<{ data?: { actionStatus?: string } }>(
      `/api/user/notifications/${id}/respond`,
      { action },
      { token },
    );
    return result.data?.actionStatus;
  },

  dismiss: async (
    id: string,
    token: string | null = null,
  ): Promise<void> => {
    if (isDemoMode()) return;
    await apiClient.delete(`/api/user/notifications/${id}`, { token });
  },
};

export default notificationsApi;
