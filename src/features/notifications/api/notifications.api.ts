import { gql } from "@apollo/client";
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
import type {
  AccountNotificationPreferences,
  NotificationCategories,
} from "../../../lib/notification-preferences";

const preferencesFields = gql`
  fragment NotificationPreferenceFields on NotificationPreferences {
    friends groupInvites groupJoins reactions comments mentions version
  }
`;

const preferencesQuery = gql`
  ${preferencesFields}
  query MyNotificationPreferences($accountId: ID!) {
    notificationPreferences(accountId: $accountId) { ...NotificationPreferenceFields }
  }
`;

const preferencesMutation = gql`
  ${preferencesFields}
  mutation UpdateNotificationPreferences($accountId: ID!, $input: NotificationPreferencesInput!) {
    updateNotificationPreferences(accountId: $accountId, input: $input) { ...NotificationPreferenceFields }
  }
`;

export const notificationsApi = {
  getNotifications: async (): Promise<Notification[]> => {
    if (isDemoMode()) return readDemo().notifications as Notification[];
    const { data } = await apolloClient.query<{ notifications: Notification[] }>({
      query: NOTIFICATIONS_QUERY,
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: { fetchOptions: { cache: "no-store" } },
    });
    return data?.notifications ?? [];
  },

  getPreferences: async (accountId: string, signal?: AbortSignal) => {
    const { data } = await apolloClient.query<{ notificationPreferences: AccountNotificationPreferences }>({
      query: preferencesQuery,
      variables: { accountId },
      fetchPolicy: "no-cache",
      context: { queryDeduplication: false, fetchOptions: { signal, cache: "no-store" } },
    });
    if (!data?.notificationPreferences) throw new Error("Couldn’t load notification preferences.");
    return data.notificationPreferences;
  },

  updatePreferences: async (accountId: string, input: Partial<NotificationCategories>) => {
    const { data } = await apolloClient.mutate<{ updateNotificationPreferences: AccountNotificationPreferences }>({
      mutation: preferencesMutation,
      variables: { accountId, input },
      fetchPolicy: "no-cache",
    });
    if (!data?.updateNotificationPreferences) throw new Error("Couldn’t save notification preferences.");
    return data.updateNotificationPreferences;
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
