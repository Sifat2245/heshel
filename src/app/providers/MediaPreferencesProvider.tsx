import { useRef, useState, type ReactNode } from "react";
import { useApolloClient } from "@apollo/client/react";
import { MediaPreferencesContext } from "../../context/MediaPreferencesContext";
import { UPDATE_PREFERENCES_MUTATION } from "../../lib/mutations/profile.mutations";
import { resolveMediaSettings, type MediaSettings } from "../../lib/media-preferences";
import type { User } from "../../features/auth/types/auth.types";

interface Props {
  user?: User;
  demo: boolean;
  onSaved: (accountId: string, change: Partial<MediaSettings>) => void;
  children: ReactNode;
}

function readDemoSettings(key: string | null): Partial<MediaSettings> | null {
  if (!key) return null;
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export default function MediaPreferencesProvider({ user, demo, onSaved, children }: Props) {
  const client = useApolloClient();
  const accountId = user?.id;
  const demoKey = demo && accountId ? `heshel:demo:media:${accountId}` : null;
  const [demoSettings, setDemoSettings] = useState(() => ({ key: demoKey, value: readDemoSettings(demoKey) }));
  const [pending, setPending] = useState<Record<string, Partial<MediaSettings>>>({});
  const inFlight = useRef(new Set<string>());
  const saving = accountId ? pending[accountId] : undefined;
  const currentDemoSettings = demoSettings.key === demoKey ? demoSettings.value : readDemoSettings(demoKey);
  const settings = { ...resolveMediaSettings(demoKey ? currentDemoSettings : user?.preferences), ...saving };

  const updateSetting = async <K extends keyof MediaSettings>(key: K, value: MediaSettings[K]) => {
    if (!accountId) throw new Error("Sign in to save media preferences.");
    if (demoKey) {
      const next = { ...settings, [key]: value };
      localStorage.setItem(demoKey, JSON.stringify(next));
      setDemoSettings({ key: demoKey, value: next });
      return;
    }

    const requestKey = `${accountId}:${key}`;
    if (inFlight.current.has(requestKey)) return;
    inFlight.current.add(requestKey);
    const change = { [key]: value } as Partial<MediaSettings>;
    setPending((current) => ({ ...current, [accountId]: { ...current[accountId], ...change } }));
    try {
      const { data } = await client.mutate<{ updatePreferences: Partial<MediaSettings> | null }>({
        mutation: UPDATE_PREFERENCES_MUTATION,
        variables: { input: change, accountId },
      });
      if (data?.updatePreferences?.[key] !== value) throw new Error("Couldn’t confirm your media preference.");
      onSaved(accountId, change);
    } finally {
      inFlight.current.delete(requestKey);
      setPending((current) => {
        const next = { ...current[accountId] };
        delete next[key];
        return { ...current, [accountId]: next };
      });
    }
  };

  const savingFields = Object.fromEntries(Object.keys(saving ?? {}).map((key) => [key, true]));
  return <MediaPreferencesContext.Provider value={{ settings, updateSetting, saving: savingFields }}>
    {children}
  </MediaPreferencesContext.Provider>;
}
