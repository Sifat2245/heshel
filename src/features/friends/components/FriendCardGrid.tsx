import type { ReactNode } from "react";

export default function FriendCardGrid({ children, loading }: { children: ReactNode; loading: boolean }) {
  return (
    <div className="@container" aria-busy={loading}>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 @min-[37rem]:grid-cols-3 @min-[53rem]:grid-cols-4 @min-[68rem]:grid-cols-5 @min-[84rem]:grid-cols-6">
        {loading ? Array.from({ length: 6 }, (_, index) => (
          <div key={index} aria-hidden="true" className="overflow-hidden rounded-2xl border border-gray-100 bg-white motion-safe:animate-pulse dark:border-gray-800 dark:bg-[#242526]">
            <div className="aspect-square w-full bg-gray-200 dark:bg-gray-800" />
            <div className="space-y-4 p-3 sm:p-3.5">
              <div className="space-y-1">
                <div className="h-6 w-3/4 rounded bg-gray-200 dark:bg-gray-800" />
                <div className="h-4 w-1/2 rounded bg-gray-200 dark:bg-gray-800" />
              </div>
              <div className="space-y-2">
                <div className="h-10 rounded-xl bg-gray-200 dark:bg-gray-800" />
                <div className="h-10 rounded-xl bg-gray-200 dark:bg-gray-800" />
              </div>
            </div>
          </div>
        )) : children}
      </div>
    </div>
  );
}
