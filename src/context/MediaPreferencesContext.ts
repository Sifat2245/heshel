import { createContext, useContext } from "react";
import { DEFAULT_MEDIA_SETTINGS, type MediaSettings } from "../lib/media-preferences";

export const MediaPreferencesContext = createContext<{
  settings: MediaSettings;
  updateSetting: <K extends keyof MediaSettings>(key: K, value: MediaSettings[K]) => Promise<void>;
  saving: Partial<Record<keyof MediaSettings, boolean>>;
}>({
  settings: DEFAULT_MEDIA_SETTINGS,
  updateSetting: async () => {},
  saving: {},
});

export const useMediaPreferences = () => useContext(MediaPreferencesContext);
