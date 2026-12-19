import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "../lib/auth-client";
import { useSocket } from "./SocketContext";
import { useToast } from "./ToastContext";
import notificationsApi from "../features/notifications/api/notifications.api";
import { isDemoMode } from "../lib/demo/demo-store";
import { type Notification } from "../features/notifications/types/notification.types";
import { isNotificationTypeEnabled, type AccountNotificationPreferences } from "../lib/notification-preferences";
import { notificationPreferencesKey, useNotificationSettings } from "../features/notifications/hooks/useNotificationSettings";
import {
  playNotificationSound,
  unlockNotificationAudio,
} from "../lib/notification-sound";
import { GROUPS_LIST_QUERY_KEY, GROUP_DETAIL_QUERY_KEY, GROUP_FEED_POSTS_QUERY_KEY, GROUP_JOIN_REQUESTS_QUERY_KEY, GROUP_PENDING_INVITATIONS_QUERY_KEY, GROUP_POSTS_QUERY_KEY, MY_PENDING_GROUP_POSTS_QUERY_KEY } from "../features/groups/hooks/group-query-keys";
import type { Group } from "../features/groups/types/group.types";
import { FRIEND_REQUESTS_QUERY_KEY, FRIENDS_QUERY_KEY, FRIEND_SUGGESTIONS_QUERY_KEY, RELATIONSHIP_STATUS_QUERY_KEY } from "../features/friends/hooks/useFriendsQueries";

interface NotificationContextValue {
  notifications: Notification[];
  popupQueue: Notification[];
  unreadCount: number;
  loading: boolean;
  refreshNotifications: () => Promise<void>;
  markRead: (ids: string[]) => Promise<void>;
  markAllRead: () => Promise<void>;
  respond: (id: string, action: "ACCEPT" | "DECLINE" | string) => Promise<void>;
  dismissPopup: (id: string) => void;
  pausePopupTimer: (id: string) => void;
  resumePopupTimer: (id: string) => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const POPUP_TTL_MS = 7000;
const MAX_POPUPS = 3;

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { data: session, notifications: initialNotifications } = useSession();
  const { socket, isConnected } = useSocket();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { preferences, query: preferenceQuery } = useNotificationSettings();

  const userId = session?.user?.id;
  const token = session?.session?.token || null;

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [popupQueue, setPopupQueue] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);

  const refreshVersion = useRef(0);
  const hasConnected = useRef(false);
  const timersRef = useRef<Map<string, number>>(new Map());

  const clearPopupTimer = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing !== undefined) {
      window.clearTimeout(existing);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissPopup = useCallback(
    (id: string) => {
      clearPopupTimer(id);
      setPopupQueue((prev) => prev.filter((item) => item.id !== id));
    },
    [clearPopupTimer],
  );

  const startPopupTimer = useCallback(
    (id: string) => {
      clearPopupTimer(id);
      const timer = window.setTimeout(() => {
        dismissPopup(id);
      }, POPUP_TTL_MS);
      timersRef.current.set(id, timer);
    },
    [clearPopupTimer, dismissPopup],
  );

  const pausePopupTimer = useCallback(
    (id: string) => {
      clearPopupTimer(id);
    },
    [clearPopupTimer],
  );

  const resumePopupTimer = useCallback(
    (id: string) => {
      startPopupTimer(id);
    },
    [startPopupTimer],
  );

  const refreshNotifications = useCallback(async (background = false) => {
    const version = ++refreshVersion.current;
    if (!userId) {
      setNotifications([]);
      setLoading(false);
      return;
    }
    if (!background) setLoading(true);
    try {
      const list = await notificationsApi.getNotifications();
      if (version === refreshVersion.current) setNotifications(list);
    } catch (err) {
      console.error("Failed to load notifications:", err);
    } finally {
      if (version === refreshVersion.current) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    setNotifications([]);
    setPopupQueue([]);
    setLoading(false);
    hasConnected.current = false;
    if (!userId) return;
    if (isDemoMode()) void refreshNotifications();

    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refreshNotifications(true);
    };
    window.addEventListener("heshel:notifications-updated", refreshIfVisible);

    const onUnlock = () => unlockNotificationAudio();
    window.addEventListener("pointerdown", onUnlock, { once: true });
    window.addEventListener("keydown", onUnlock, { once: true });

    return () => {
      refreshVersion.current += 1;
      window.removeEventListener("heshel:notifications-updated", refreshIfVisible);
      window.removeEventListener("pointerdown", onUnlock);
      window.removeEventListener("keydown", onUnlock);
    };
  }, [userId, refreshNotifications]);

  useEffect(() => {
    if (userId && initialNotifications) {
      refreshVersion.current += 1;
      setNotifications(initialNotifications);
      setLoading(false);
    }
  }, [initialNotifications, userId]);

  useEffect(() => {
    if (!userId || isDemoMode()) return;
    if (isConnected) {
      if (hasConnected.current) {
        void refreshNotifications(true);
        void queryClient.invalidateQueries({ queryKey: notificationPreferencesKey(userId) });
      }
      hasConnected.current = true;
      return;
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshNotifications(true);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [isConnected, queryClient, refreshNotifications, userId]);

  const showLiveAlert = useEffectEvent((incoming: Notification) => {
    if (!preferenceQuery.data || !isNotificationTypeEnabled(incoming.type, preferences)) return;
    setPopupQueue((previous) => [
      ...previous.filter((item) => item.id !== incoming.id).slice(-(MAX_POPUPS - 1)),
      incoming,
    ]);
    startPopupTimer(incoming.id);
    playNotificationSound();
  });

  useEffect(() => {
    if (!socket || !userId) return;

    const refreshGroupDetail = (groupId: string) => {
      void queryClient.invalidateQueries({
        predicate: ({ queryKey, state }) =>
          queryKey[0] === GROUP_DETAIL_QUERY_KEY && queryKey[1] === userId &&
          (state.data as Group | undefined)?.id === groupId,
      });
    };

    const refreshGroupPostReports = (groupId: string) => {
      refreshGroupDetail(groupId);
      void queryClient.invalidateQueries({ queryKey: ["groupPostReports", groupId, userId] });
    };

    const refreshGroupPostReview = (groupId: string) => {
      refreshGroupDetail(groupId);
      void queryClient.invalidateQueries({ queryKey: ["groupPendingPosts", groupId, userId] });
      void queryClient.invalidateQueries({ queryKey: [MY_PENDING_GROUP_POSTS_QUERY_KEY, groupId, userId] });
    };

    const handleNew = (incoming: Notification) => {
      if (!incoming?.id) return;
      if (incoming.groupId && incoming.type === "GROUP_POST_REPORT") refreshGroupPostReports(incoming.groupId);
      if (incoming.groupId && (incoming.type === "GROUP_POST_REVIEW" || incoming.type === "SYSTEM")) {
        refreshGroupPostReview(incoming.groupId);
        if (incoming.type === "SYSTEM") {
          void queryClient.invalidateQueries({ queryKey: [GROUP_POSTS_QUERY_KEY, incoming.groupId] });
        }
      }
      if (incoming.groupId && (incoming.type === "GROUP_JOIN_REQUEST" || incoming.type === "GROUP_MEMBER_JOINED")) {
        refreshGroupDetail(incoming.groupId);
        void queryClient.invalidateQueries({ queryKey: [GROUP_JOIN_REQUESTS_QUERY_KEY, incoming.groupId] });
        void queryClient.invalidateQueries({ queryKey: [GROUP_PENDING_INVITATIONS_QUERY_KEY, incoming.groupId] });
      }
      if (incoming.type === "FRIEND_REQUEST" || incoming.type === "FRIEND_ACCEPT") {
        void queryClient.invalidateQueries({ queryKey: [FRIEND_REQUESTS_QUERY_KEY] });
        void queryClient.invalidateQueries({ queryKey: [FRIEND_SUGGESTIONS_QUERY_KEY] });
        const actorId = incoming.actor?.id || incoming.senderId;
        if (actorId) void queryClient.invalidateQueries({ queryKey: [RELATIONSHIP_STATUS_QUERY_KEY, actorId] });
      }
      if (incoming.type === "FRIEND_ACCEPT") {
        void queryClient.invalidateQueries({ queryKey: [FRIENDS_QUERY_KEY] });
      }
      if (incoming.type === "GROUP_INVITE" || incoming.type === "GROUP_JOIN_APPROVED") {
        void queryClient.invalidateQueries({ queryKey: [GROUPS_LIST_QUERY_KEY] });
        if (incoming.groupId) refreshGroupDetail(incoming.groupId);
      }
      if (incoming.type === "GROUP_MEMBER_JOINED" && incoming.groupId) {
        void queryClient.invalidateQueries({ queryKey: ["groupMembers", incoming.groupId] });
      }

      setNotifications((previous) => [incoming, ...previous.filter((item) => item.id !== incoming.id)]);
      showLiveAlert(incoming);
    };

    const handleUpdated = (patch: Partial<Notification> & { id: string }) => {
      if (!patch?.id) return;
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === patch.id ? { ...item, ...patch } : item,
        ),
      );
      setPopupQueue((prev) =>
        prev.map((item) =>
          item.id === patch.id ? { ...item, ...patch } : item,
        ),
      );
    };

    const handleDismissed = (payload: { id?: string; groupId?: string; type?: Notification["type"] }) => {
      if (!payload?.id) return;
      if (payload.groupId) {
        if (payload.type === "GROUP_POST_REPORT") refreshGroupPostReports(payload.groupId);
        else refreshGroupPostReview(payload.groupId);
      }
      setNotifications((prev) => prev.filter((item) => item.id !== payload.id));
      dismissPopup(payload.id);
    };

    const handleRead = (payload: { ids?: string[] }) => {
      const idSet = new Set(payload?.ids || []);
      if (idSet.size === 0) return;
      setNotifications((prev) =>
        prev.map((item) =>
          idSet.has(item.id) ? { ...item, isUnread: false } : item,
        ),
      );
    };

    const handleReadAll = () => {
      setNotifications((prev) =>
        prev.map((item) => ({ ...item, isUnread: false })),
      );
    };

    const handlePreferences = (event: { userId: string; preferences: AccountNotificationPreferences }) => {
      if (event.userId !== userId) return;
      queryClient.setQueryData<AccountNotificationPreferences>(notificationPreferencesKey(userId), (current) =>
        !current || current.version <= event.preferences.version ? event.preferences : current,
      );
    };

    socket.on("notification:preferences-updated", handlePreferences);
    socket.on("notification:new", handleNew);
    socket.on("notification:updated", handleUpdated);
    socket.on("notification:dismissed", handleDismissed);
    socket.on("notification:read", handleRead);
    socket.on("notification:read-all", handleReadAll);

    return () => {
      socket.off("notification:preferences-updated", handlePreferences);
      socket.off("notification:new", handleNew);
      socket.off("notification:updated", handleUpdated);
      socket.off("notification:dismissed", handleDismissed);
      socket.off("notification:read", handleRead);
      socket.off("notification:read-all", handleReadAll);
    };
  }, [socket, userId, dismissPopup, queryClient]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const markRead = useCallback(
    async (ids: string[]) => {
      if (!ids || ids.length === 0) return;
      const idSet = new Set(ids);
      setNotifications((prev) =>
        prev.map((n) => (idSet.has(n.id) ? { ...n, isUnread: false } : n)),
      );
      try {
        await notificationsApi.markRead(ids, token);
      } catch (err) {
        console.error("Failed to mark notification read:", err);
        void refreshNotifications(true);
      }
    },
    [token, refreshNotifications],
  );

  const markAllRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isUnread: false })));
    try {
      await notificationsApi.markRead([], token, true);
    } catch (err) {
      console.error("Failed to mark all notifications read:", err);
      void refreshNotifications(true);
    }
  }, [token, refreshNotifications]);

  const respond = useCallback(
    async (id: string, action: "ACCEPT" | "DECLINE" | string) => {
      const target = notifications.find((n) => n.id === id);
      try {
        const actionStatus = await notificationsApi.respond(id, action, token);
        dismissPopup(id);

        if (actionStatus === "CANCELLED") {
          setNotifications((prev) => prev.filter((n) => n.id !== id));
          notify.info("This leadership invitation is no longer available.");
        } else if (actionStatus === "DECLINED" || (!actionStatus && action === "DECLINE")) {
          setNotifications((prev) => prev.filter((n) => n.id !== id));
          notify.info(
            target?.type === "FRIEND_REQUEST"
              ? "Friend request declined"
              : "Invitation declined",
          );
        } else {
          setNotifications((prev) =>
            prev.map((n) =>
              n.id === id
                ? {
                    ...n,
                    actionable: false,
                    actionStatus: "ACCEPTED",
                    isUnread: false,
                  }
                : n,
            ),
          );
          notify.success(
            target?.type === "FRIEND_REQUEST"
              ? "Friend request accepted"
              : target?.type === "GROUP_LEADERSHIP_INVITE" ? "Leadership invitation accepted" : "Group invitation accepted",
            "Accepted",
            true,
          );
        }

        if (target?.type === "FRIEND_REQUEST") {
          queryClient.invalidateQueries({ queryKey: [FRIEND_REQUESTS_QUERY_KEY] });
          queryClient.invalidateQueries({ queryKey: ["friends"] });
        }
        if (target?.type === "GROUP_INVITE" || target?.type === "GROUP_LEADERSHIP_INVITE") {
          queryClient.invalidateQueries({ queryKey: [GROUPS_LIST_QUERY_KEY] });
          queryClient.invalidateQueries({ queryKey: [GROUP_DETAIL_QUERY_KEY] });
          queryClient.invalidateQueries({ queryKey: [GROUP_FEED_POSTS_QUERY_KEY] });
          queryClient.invalidateQueries({ queryKey: ["groupMembers"] });
        }
      } catch (err: any) {
        notify.error(err?.message || "Could not process your response.");
        throw err;
      }
    },
    [notifications, token, dismissPopup, notify, queryClient],
  );

  const preferencesLoading = Boolean(userId && preferenceQuery.isPending);
  const visibleNotifications = useMemo(
    () => preferencesLoading ? [] : notifications.filter((item) => isNotificationTypeEnabled(item.type, preferences)),
    [notifications, preferences, preferencesLoading],
  );
  const visiblePopups = useMemo(
    () => popupQueue.filter((item) => isNotificationTypeEnabled(item.type, preferences)),
    [popupQueue, preferences],
  );
  const unreadCount = useMemo(
    () => visibleNotifications.filter((item) => item.isUnread).length,
    [visibleNotifications],
  );

  return (
    <NotificationContext.Provider
      value={{
        notifications: visibleNotifications,
        popupQueue: visiblePopups,
        unreadCount,
        loading: loading || preferencesLoading,
        refreshNotifications,
        markRead,
        markAllRead,
        respond,
        dismissPopup,
        pausePopupTimer,
        resumePopupTimer,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error(
      "useNotifications must be used within a NotificationProvider",
    );
  }
  return ctx;
};

export default NotificationContext;

