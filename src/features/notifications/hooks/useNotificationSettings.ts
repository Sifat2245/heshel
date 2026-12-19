import { useMemo } from "react";
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "../../../lib/auth-client";
import { isDemoMode, readDemo, writeDemo } from "../../../lib/demo/demo-store";
import {
  defaultNotificationCategories,
  readLegacyNotificationCategories,
  type AccountNotificationPreferences,
  type NotificationCategories,
} from "../../../lib/notification-preferences";
import notificationsApi from "../api/notifications.api";

export const notificationPreferencesKey = (accountId: string, demo = false) =>
  ["notificationPreferences", demo ? "demo" : "account", accountId] as const;

function newestPreferences(previous: unknown, next: unknown) {
  const current = previous as AccountNotificationPreferences | undefined;
  const incoming = next as AccountNotificationPreferences;
  return current && current.version > incoming.version ? current : incoming;
}

function usePreferenceScope() {
  const { data: session } = useSession();
  const accountId = session?.user?.id ?? "";
  const demo = isDemoMode();
  const scope = demo ? "demo" : "account";
  return {
    accountId,
    demo,
    queryKey: notificationPreferencesKey(accountId, demo),
    mutationKey: ["updateNotificationPreferences", scope, accountId],
  };
}

function demoPreferences(settings = readDemo().settings): AccountNotificationPreferences {
  return settings.notificationPreferences ?? { ...readLegacyNotificationCategories(), version: 0 };
}

export function useNotificationSettings() {
  const { accountId, demo, queryKey, mutationKey } = usePreferenceScope();
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      await Promise.resolve();
      signal.throwIfAborted();
      return demo ? demoPreferences() : notificationsApi.getPreferences(accountId, signal);
    },
    enabled: Boolean(accountId),
    staleTime: 60_000,
    structuralSharing: newestPreferences,
    retry: false,
  });
  const pendingChanges = useMutationState({
    filters: { mutationKey, exact: true, status: "pending" },
    select: (mutation) => mutation.state.variables as Partial<NotificationCategories>,
  });
  const preferences = useMemo(() => Object.assign(
    { ...defaultNotificationCategories }, query.data, ...pendingChanges,
  ), [query.data, pendingChanges]);
  return { preferences, query, saving: pendingChanges.length > 0, demo };
}

export function useUpdateNotificationSettings(onError: (error: Error) => void) {
  const { accountId, demo, queryKey, mutationKey } = usePreferenceScope();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey,
    scope: { id: JSON.stringify(mutationKey) },
    onMutate: () => queryClient.cancelQueries({ queryKey, exact: true }),
    mutationFn: async (changes: Partial<NotificationCategories>) => {
      if (!demo) return notificationsApi.updatePreferences(accountId, changes);
      const current = readDemo();
      const previous = demoPreferences(current.settings);
      const next = { ...previous, ...changes, version: previous.version + 1 };
      current.settings.notificationPreferences = next;
      writeDemo(current);
      return next;
    },
    onSuccess: (saved) => {
      queryClient.setQueryData<AccountNotificationPreferences>(queryKey, (current) =>
        !current || current.version <= saved.version ? saved : current,
      );
    },
    onError,
  });
}
