import { PostSkeleton, SkeletonCircle, SkeletonGroup, SkeletonLine } from "../ui/Skeleton";

export default function PagePlaceholder({ label = "Loading page" }: { label?: string } = {}) {
  return (
    <SkeletonGroup label={label} className="min-h-dvh bg-[#f0f2f5] dark:bg-[#18191a]">
      <div aria-hidden="true" className="flex h-14 items-center justify-between gap-4 border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-[#242526]">
        <div className="flex items-center gap-3">
          <SkeletonCircle size="size-8" />
          <SkeletonLine className="hidden h-9 w-48 rounded-full sm:block" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonCircle size="size-8" />
          <SkeletonCircle size="size-8" />
          <SkeletonCircle size="size-8" />
        </div>
      </div>
      <div aria-hidden="true" className="mx-auto max-w-3xl space-y-4 px-4 py-6 sm:py-8">
        <SkeletonLine className="h-6 w-36" />
        <PostSkeleton compact />
        <PostSkeleton compact />
      </div>
    </SkeletonGroup>
  );
}
