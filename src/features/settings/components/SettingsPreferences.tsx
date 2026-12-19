import { useSyncExternalStore } from "react";
import {
  AtSign, Bell, Heart, MessageCircle, Moon, Sun, UserPlus, Users, Volume2, type LucideIcon,
} from "lucide-react";
import { useDarkMode } from "../../../context/ThemeContext";
import { useToast } from "../../../context/ToastContext";
import {
  defaultNotificationCategories,
  readLegacyNotificationCategories,
  readNotificationSound,
  saveNotificationSound,
  subscribeToNotificationSound,
  type NotificationCategory,
} from "../../../lib/notification-preferences";
import { useNotificationSettings, useUpdateNotificationSettings } from "../../notifications/hooks/useNotificationSettings";

const categories: { key: NotificationCategory; label: string; icon: LucideIcon }[] = [
  { key: "friends", label: "Friend requests and acceptances", icon: UserPlus },
  { key: "groupInvites", label: "Invitations to join groups", icon: Users },
  { key: "groupJoins", label: "Group join requests and approvals", icon: UserPlus },
  { key: "reactions", label: "Likes and reactions", icon: Heart },
  { key: "comments", label: "Comments and replies", icon: MessageCircle },
  { key: "mentions", label: "Mentions and tags", icon: AtSign },
];

function PreferenceSwitch({ label, icon: Icon, checked, onChange }: {
  label: string;
  icon: LucideIcon;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-4">
      <span className="flex items-center gap-3 text-base font-medium">
        <Icon size={18} className="shrink-0 text-gray-500" aria-hidden="true" />
        {label}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="toggle toggle-sm shrink-0 [--tglbg:#fff] checked:border-[#e02f21] checked:bg-[#e02f21]"
      />
    </label>
  );
}

export default function SettingsPreferences() {
  const { darkMode, setDarkMode } = useDarkMode();
  const { notify } = useToast();
  const sound = useSyncExternalStore(subscribeToNotificationSound, readNotificationSound, () => true);
  const { preferences, query, saving, demo } = useNotificationSettings();
  const update = useUpdateNotificationSettings(() => notify.error("Couldn’t save notification preferences. Try again."));
  const previousChoices = readLegacyNotificationCategories();
  const hasPreviousChoices = categories.some(({ key }) => previousChoices[key] !== defaultNotificationCategories[key]);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-[#242526]">
        <h2 className="text-lg font-semibold">Appearance</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Choose how Heshel looks on this device.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[
            { label: "Light", value: false, icon: Sun },
            { label: "Dark", value: true, icon: Moon },
          ].map(({ label, value, icon: Icon }) => (
            <button
              key={label}
              type="button"
              aria-pressed={darkMode === value}
              onClick={() => setDarkMode(value)}
              className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border p-3.5 text-base font-semibold transition ${
                darkMode === value
                  ? "border-[#e02f21] bg-red-50 text-[#c22417] dark:bg-red-950/30 dark:text-red-300"
                  : "border-gray-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800"
              }`}
            >
              <Icon size={18} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </section>

      <section
        id="notification-preferences"
        aria-labelledby="notification-preferences-title"
        className="scroll-mt-28 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-[#242526]"
      >
        <h2 id="notification-preferences-title" className="flex items-center gap-2 text-lg font-semibold">
          <Bell size={18} aria-hidden="true" /> Notification preferences
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          The sound setting applies to this device. {demo ? "Your alert choices are saved in this demo." : "Your alert choices follow your account."}
        </p>

        <div className="mt-3 border-b border-gray-100 dark:border-gray-800">
          <PreferenceSwitch label="Play sound for new notifications" icon={Volume2} checked={sound} onChange={(value) => {
            try {
              saveNotificationSound(value);
            } catch {
              notify.error("Couldn’t save the sound setting on this device.");
            }
          }} />
        </div>

        {!query.data && (query.isError ? (
          <div className="flex flex-wrap items-center gap-3 py-4 text-sm" role="status">
            Couldn’t load your alert choices.
            <button type="button" className="font-semibold text-[#c22417] dark:text-red-300" onClick={() => void query.refetch()}>
              Try again
            </button>
          </div>
        ) : (
          <div className="space-y-5 py-5" role="status" aria-label="Loading notification preferences">
            {categories.map(({ key }) => <div key={key} className="h-5 w-48 animate-pulse rounded bg-gray-200 dark:bg-gray-700" />)}
          </div>
        ))}

        {query.data && (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {categories.map(({ key, label, icon }) => (
              <PreferenceSwitch key={key} label={label} icon={icon} checked={preferences[key]}
                onChange={(checked) => update.mutate({ [key]: checked })} />
            ))}
          </div>
        )}

        {!demo && query.data?.version === 0 && hasPreviousChoices && (
          <div className="border-t border-gray-100 pt-4 dark:border-gray-800">
            <button type="button" className="font-semibold text-[#c22417] disabled:opacity-60 dark:text-red-300"
              disabled={saving} onClick={() => update.mutate(previousChoices)}>
              Import this browser’s previous alert choices
            </button>
          </div>
        )}
        {saving && <p className="mt-2 text-sm text-gray-500 dark:text-gray-400" role="status">Saving alert choices…</p>}
      </section>
    </div>
  );
}
