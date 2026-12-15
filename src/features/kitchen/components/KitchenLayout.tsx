import type { ReactNode } from "react";
import { ChefHat } from "lucide-react";
import SocialHeader from "../../../widgets/navbar/SocialHeader";
import LeftSidebar from "../../../widgets/left-sidebar/LeftSidebar";

export default function KitchenLayout({
  title,
  description,
  action,
  storageLabel = "Saved on this device",
  children,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  storageLabel?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-[#f0f2f5] dark:bg-[#18191a] text-gray-900 dark:text-gray-100">
      <SocialHeader />
      <div className="w-full pt-[100px] md:pt-14 flex items-start">
        <div className="hidden w-[260px] shrink-0 lg:block xl:w-[280px]">
          <aside
            aria-label="Primary navigation"
            tabIndex={0}
            className="sidebar-scrollbar fixed top-14 bottom-0 left-0 w-[inherit] overflow-y-auto overscroll-contain border-r border-gray-200 p-3 dark:border-gray-800"
          >
            <LeftSidebar />
          </aside>
        </div>
        <main className="min-w-0 flex-1 px-3 py-5 sm:p-6 lg:p-8">
          <div className="max-w-[1440px] mx-auto space-y-6">
            <header className="space-y-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-500 dark:text-gray-400">
                <ChefHat size={18} className="text-[#e02f21]" /> My kitchen{" "}
                {storageLabel && <span className="ml-auto text-xs font-normal">{storageLabel}</span>}
              </div>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    {title}
                  </h1>
                  <p className="mt-2 text-sm sm:text-base leading-relaxed text-gray-500 dark:text-gray-400 max-w-2xl">
                    {description}
                  </p>
                </div>
                {action}
              </div>
            </header>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
