import type { FC } from 'react';
import {
  Film,
  Sparkles,
  Wifi,
  Eye,
  Loader2,
} from 'lucide-react';
import { useSession } from '../../../lib/auth-client';
import { SkeletonGroup, SkeletonLine } from '../../../components/ui/Skeleton';
import { useToast } from '../../../context/ToastContext';
import { useMediaPreferences } from '../../../context/MediaPreferencesContext';
import type { MediaSettings } from '../../../lib/media-preferences';

export const SettingsMediaTab: FC = () => {
  const { data, isPending } = useSession();
  const { notify } = useToast();
  const { settings, saving, updateSetting } = useMediaPreferences();
  const isLoadingBackend = isPending && !data;

  const saveSetting = async <K extends keyof MediaSettings>(key: K, value: MediaSettings[K]) => {
    try {
      await updateSetting(key, value);
    } catch {
      notify.error('Couldn’t save your media preference. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Card */}
      <div className="bg-white dark:bg-[#242526] rounded-2xl p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-[#e02f21]">
              <Film size={22} />
            </div>
            <div>
              <h1 className="text-xl font-black text-gray-900 dark:text-white">
                Media & Quality
              </h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Choose how Heshel loads, plays, and uploads media. These preferences follow your account.
              </p>
            </div>
          </div>

          {Object.values(saving).some(Boolean) && (
            <div className="flex items-center gap-1.5 text-xs text-gray-400">
              <Loader2 size={13} className="animate-spin text-[#e02f21]" />
              <span className="hidden sm:inline">Syncing…</span>
            </div>
          )}
        </div>
      </div>

      {isLoadingBackend && (
        <SkeletonGroup label="Loading media preferences" className="space-y-6">
          {[1, 2, 3].map((key) => (
            <div key={key} aria-hidden="true" className="space-y-4 rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-[#242526]">
              <SkeletonLine className="h-5 w-44" />
              <div className="flex items-center justify-between gap-4">
                <SkeletonLine className="h-4 w-2/3" />
                <SkeletonLine className="h-6 w-10 shrink-0 rounded-full" />
              </div>
              <SkeletonLine className="h-3 w-1/2" />
            </div>
          ))}
        </SkeletonGroup>
      )}
      {/* 2. Upload Quality Section */}
      <section hidden={isLoadingBackend} className="bg-white dark:bg-[#242526] rounded-2xl p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-5">
        <div className="flex items-center gap-2">
          <Sparkles size={18} className="text-[#e02f21]" />
          <h2 className="text-base font-bold text-gray-900 dark:text-white">
            Photo Upload Quality
          </h2>
        </div>

        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          <label className="flex items-center justify-between gap-4 py-3.5 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-white">
                Upload at highest quality
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Keep the original resolution when publishing photos. Turn this off to resize large JPEG and PNG photos.
              </p>
            </div>
            <input
              type="checkbox"
              role="switch"
              aria-label="Upload at highest quality"
              checked={settings.highQualityUploads}
              disabled={saving.highQualityUploads}
              onChange={(e) => void saveSetting('highQualityUploads', e.target.checked)}
              className="toggle toggle-sm checked:bg-[#e02f21] checked:border-[#e02f21] shrink-0"
            />
          </label>
        </div>
      </section>

      {/* 3. Autoplay & Data Saver */}
      <section hidden={isLoadingBackend} className="bg-white dark:bg-[#242526] rounded-2xl p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-5">
        <div className="flex items-center gap-2">
          <Wifi size={18} className="text-[#e02f21]" />
          <h2 className="text-base font-bold text-gray-900 dark:text-white">
            Autoplay & Data Saver
          </h2>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
            When to autoplay post videos
          </p>
          <div className="space-y-2">
            {([
              { id: 'ALWAYS', label: 'On mobile data and Wi-Fi', desc: 'Videos can play muted while in view.' },
              { id: 'WIFI_ONLY', label: 'On Wi-Fi only', desc: 'Plays muted when your browser can confirm a Wi-Fi connection.' },
              { id: 'NEVER', label: 'Never autoplay videos', desc: 'Open a video and press play to start it.' },
            ] as const).map((option) => (
              <label
                key={option.id}
                className={`flex items-start gap-3 p-3.5 rounded-xl border transition cursor-pointer ${
                  settings.autoplay === option.id
                    ? 'border-[#e02f21] bg-red-50/40 dark:bg-red-950/20'
                    : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-[#2b2c2d]'
                }`}
              >
                <input
                  type="radio"
                  name="media-autoplay"
                  value={option.id}
                  checked={settings.autoplay === option.id}
                  disabled={saving.autoplay}
                  onChange={() => void saveSetting('autoplay', option.id)}
                  className="mt-1 radio radio-xs checked:bg-[#e02f21] checked:border-[#e02f21]"
                />
                <div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">
                    {option.label}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    {option.desc}
                  </p>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-gray-100 dark:border-gray-800">
          <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-white">
                Data Saver Mode
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Loads smaller photo previews where available and waits for you to play videos. Open a photo to see its full resolution.
              </p>
            </div>
            <input
              type="checkbox"
              role="switch"
              aria-label="Data Saver Mode"
              checked={settings.dataSaver}
              disabled={saving.dataSaver}
              onChange={(e) => void saveSetting('dataSaver', e.target.checked)}
              className="toggle toggle-sm checked:bg-[#e02f21] checked:border-[#e02f21] shrink-0"
            />
          </label>
        </div>
      </section>

      {/* 4. Display Preferences */}
      <section hidden={isLoadingBackend} className="bg-white dark:bg-[#242526] rounded-2xl p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-5">
        <div className="flex items-center gap-2">
          <Eye size={18} className="text-[#e02f21]" />
          <h2 className="text-base font-bold text-gray-900 dark:text-white">
            Display Preferences
          </h2>
        </div>

        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          <label className="flex items-center justify-between gap-4 py-3.5 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-white">
                Expand the recipe viewer
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Use the full window when opening a recipe photo from a post.
              </p>
            </div>
            <input
              type="checkbox"
              role="switch"
              aria-label="Expand the recipe viewer"
              checked={settings.stepGalleryFullscreen}
              disabled={saving.stepGalleryFullscreen}
              onChange={(e) => void saveSetting('stepGalleryFullscreen', e.target.checked)}
              className="toggle toggle-sm checked:bg-[#e02f21] checked:border-[#e02f21] shrink-0"
            />
          </label>

          <label className="flex items-center justify-between gap-4 py-3.5 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-white">
                Show cooking time and servings
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Show cooking time and servings on recipe photos when available.
              </p>
            </div>
            <input
              type="checkbox"
              role="switch"
              aria-label="Show cooking time and servings"
              checked={settings.showNutritionOverlay}
              disabled={saving.showNutritionOverlay}
              onChange={(e) => void saveSetting('showNutritionOverlay', e.target.checked)}
              className="toggle toggle-sm checked:bg-[#e02f21] checked:border-[#e02f21] shrink-0"
            />
          </label>
        </div>
      </section>

    </div>
  );
};

export default SettingsMediaTab;
