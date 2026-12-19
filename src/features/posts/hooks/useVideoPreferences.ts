import { useSyncExternalStore } from "react";
import { useMediaPreferences } from "../../../context/MediaPreferencesContext";
import { canAutoplayMedia } from "../../../lib/media-preferences";

type NetworkInformation = EventTarget & { type?: string; saveData?: boolean };

function connection() {
  return (navigator as Navigator & { connection?: NetworkInformation }).connection;
}

function subscribe(callback: () => void) {
  const network = connection();
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  network?.addEventListener("change", callback);
  motion.addEventListener("change", callback);
  return () => {
    network?.removeEventListener("change", callback);
    motion.removeEventListener("change", callback);
  };
}

function snapshot() {
  const network = connection();
  if (network?.saveData) return "save-data";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "reduced-motion";
  return network?.type === "wifi" ? "wifi" : "unknown";
}

export function useVideoPreferences() {
  const { settings } = useMediaPreferences();
  const browserPreference = useSyncExternalStore(subscribe, snapshot, () => "unknown");
  const saveData = settings.dataSaver || browserPreference === "save-data";
  const autoplay = browserPreference !== "reduced-motion" &&
    canAutoplayMedia({ autoplay: settings.autoplay, dataSaver: saveData }, { type: browserPreference });
  return { saveData, autoplay };
}
