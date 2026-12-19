export interface MediaSettings {
  highQualityUploads: boolean;
  autoplay: "ALWAYS" | "WIFI_ONLY" | "NEVER";
  dataSaver: boolean;
  stepGalleryFullscreen: boolean;
  showNutritionOverlay: boolean;
}

export const DEFAULT_MEDIA_SETTINGS: MediaSettings = {
  highQualityUploads: true,
  autoplay: "WIFI_ONLY",
  dataSaver: false,
  stepGalleryFullscreen: true,
  showNutritionOverlay: false,
};

export function resolveMediaSettings(input?: Partial<MediaSettings> | null): MediaSettings {
  return {
    highQualityUploads: input?.highQualityUploads ?? DEFAULT_MEDIA_SETTINGS.highQualityUploads,
    autoplay: input?.autoplay === "ALWAYS" || input?.autoplay === "NEVER" ? input.autoplay : "WIFI_ONLY",
    dataSaver: input?.dataSaver ?? DEFAULT_MEDIA_SETTINGS.dataSaver,
    stepGalleryFullscreen: input?.stepGalleryFullscreen ?? DEFAULT_MEDIA_SETTINGS.stepGalleryFullscreen,
    showNutritionOverlay: input?.showNutritionOverlay ?? DEFAULT_MEDIA_SETTINGS.showNutritionOverlay,
  };
}

export function canAutoplayMedia(
  settings: Pick<MediaSettings, "autoplay" | "dataSaver">,
  connection?: { type?: string; saveData?: boolean },
) {
  if (settings.dataSaver || connection?.saveData) return false;
  return settings.autoplay === "ALWAYS" || (settings.autoplay === "WIFI_ONLY" && connection?.type === "wifi");
}
