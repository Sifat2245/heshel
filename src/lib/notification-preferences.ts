const legacyKey = "heshel:notification-preferences";
const soundKey = "heshel:notification-sound";
const soundEvent = "heshel:notification-sound-changed";

export const defaultNotificationCategories = {
  friends: true,
  groupInvites: true,
  groupJoins: true,
  reactions: true,
  comments: true,
  mentions: true,
};

export type NotificationCategories = typeof defaultNotificationCategories;
export type NotificationCategory = keyof NotificationCategories;
export type AccountNotificationPreferences = NotificationCategories & { version: number };

function readLocal(key: string): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem(key) || "{}") || {};
  } catch {
    return {};
  }
}

export function readLegacyNotificationCategories(): NotificationCategories {
  const legacy = readLocal(legacyKey);
  return {
    friends: legacy.FRIEND_REQUEST !== false,
    groupInvites: legacy.GROUP_INVITE !== false,
    groupJoins: legacy.GROUP_INVITE !== false,
    reactions: legacy.LIKE !== false,
    comments: legacy.COMMENT !== false,
    mentions: legacy.MENTION !== false,
  };
}

export function readNotificationSound() {
  try {
    const stored = localStorage.getItem(soundKey);
    if (stored !== null) return stored !== "off";
    return readLocal(legacyKey).SOUND !== false;
  } catch {
    return true;
  }
}

export function saveNotificationSound(enabled: boolean) {
  localStorage.setItem(soundKey, enabled ? "on" : "off");
  window.dispatchEvent(new Event(soundEvent));
}

export function subscribeToNotificationSound(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === soundKey || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(soundEvent, listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(soundEvent, listener);
  };
}

const categoryByType: Partial<Record<string, NotificationCategory>> = {
  POST_LIKE: "reactions",
  COMMENT_LIKE: "reactions",
  LIKE: "reactions",
  POST_COMMENT: "comments",
  COMMENT_REPLY: "comments",
  COMMENT: "comments",
  MENTION: "mentions",
  FRIEND_REQUEST: "friends",
  FRIEND_ACCEPT: "friends",
  FOLLOW: "friends",
  GROUP_INVITE: "groupInvites",
  GROUP_JOIN_REQUEST: "groupJoins",
  GROUP_JOIN_APPROVED: "groupJoins",
};

export function isNotificationTypeEnabled(type: string, preferences: NotificationCategories): boolean {
  const category = categoryByType[type];
  return !category || preferences[category] !== false;
}
