import logo from "../../assets/logo.png";

export function SessionCheckRetry({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="space-y-3 text-center">
      <p role="alert" className="text-sm text-gray-700 dark:text-gray-300">Couldn’t check your session.</p>
      <button type="button" onClick={onRetry} className="rounded-xl bg-[#e02f21] px-4 py-2 text-sm font-bold text-white hover:bg-[#c92518]">
        Try again
      </button>
    </div>
  );
}

export default function SplashScreen({ onRetry }: { onRetry?: () => void }) {
  return (
    <div
      data-app-splash="true"
      role={onRetry ? undefined : "status"}
      aria-label={onRetry ? undefined : "Restoring your session"}
      className="fixed inset-0 z-[9999] flex select-none flex-col items-center justify-between bg-white text-gray-900 dark:bg-[#18191a] dark:text-white"
    >
      <div className="flex-1" />

      {/* Center Logo & Brand Name */}
      <div className="flex flex-col items-center text-center space-y-4 animate-in fade-in zoom-in-95 duration-500">
        <div className="relative">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-red-50 dark:bg-red-950/30 flex items-center justify-center p-3 ring-1 ring-red-100 dark:ring-red-900/30">
            <img
              src={logo}
              alt="Heshel"
              className="w-16 h-16 sm:w-20 sm:h-20 object-contain"
            />
          </div>
        </div>

        <div className="space-y-1">
          <h1 className="text-3xl sm:text-4xl font-black text-gray-900 dark:text-white tracking-tight">
            হেঁশেল
          </h1>
          <p className="text-xs sm:text-sm font-bold text-[#e02f21] tracking-widest uppercase">
            Heshel Social
          </p>
        </div>
        {onRetry && <SessionCheckRetry onRetry={onRetry} />}
      </div>

      {/* Bottom Meta/Brand Disclaimer */}
      <div className="flex-1 flex flex-col justify-end pb-8 text-center space-y-1">
        <p className="text-[11px] font-semibold text-gray-400">from</p>
        <p className="text-xs font-black tracking-wider text-gray-700 dark:text-gray-300">
          BENGALI CULINARY NETWORK
        </p>
      </div>
    </div>
  );
}
