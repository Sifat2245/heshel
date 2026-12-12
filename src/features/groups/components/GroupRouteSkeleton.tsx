import { ReviewQueueSkeleton, SkeletonCircle, SkeletonLine, SkeletonRows } from "../../../components/ui/Skeleton";
import type { GroupManageSection } from "./manage/types";

export default function GroupRouteSkeleton({ section }: { section?: GroupManageSection }) {
  const isManage = Boolean(section);
  const isPostQueue = !section || section === "PENDING_POSTS" || section === "REPORTED_CONTENT";

  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)]">
      {isManage && (
        <aside aria-hidden="true" className="hidden shrink-0 border-r border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-[#242526] lg:block lg:w-[310px] xl:w-[340px]">
          <div className="mb-5 flex items-center gap-3 border-b border-gray-100 pb-4 dark:border-gray-800">
            <SkeletonCircle size="size-10" />
            <div className="space-y-2">
              <SkeletonLine className="h-4 w-36" />
              <SkeletonLine className="h-3 w-24" />
            </div>
          </div>
          <div className="space-y-3">
            {Array.from({ length: 7 }, (_, index) => (
              <div key={index} className="flex items-center gap-3 p-2">
                <SkeletonLine className="size-8 shrink-0 rounded-lg" />
                <SkeletonLine className="h-4 w-32" />
              </div>
            ))}
          </div>
        </aside>
      )}
      <div className="min-w-0 flex-1">
        <div className={`mx-auto w-full space-y-5 px-4 py-6 sm:py-8 ${isManage ? "max-w-[960px] sm:px-8" : "max-w-3xl"}`}>
          <div aria-hidden="true" className="space-y-2">
            <SkeletonLine className="h-3 w-32" />
            <SkeletonLine className="h-6 w-48" />
            {isManage && <SkeletonLine className="h-4 w-3/4 max-w-72" />}
          </div>
          <div className="space-y-3 rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-[#242526] sm:p-6">
            {isPostQueue ? (
              <ReviewQueueSkeleton label={isManage ? "Loading group moderation queue" : "Loading your pending posts"} />
            ) : (
              <SkeletonRows label="Loading group management" action />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
