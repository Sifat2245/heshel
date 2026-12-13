import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useNavigate } from "react-router";
import { useSession } from "../../lib/auth-client";
import { useAuth } from "../../context/AuthContext";
import { FeedLayout } from "../../app/layouts/FeedLayout";
import CreatePostTrigger from "../../features/posts/components/CreatePostTrigger";
import PostCard from "../../features/posts/components/PostCard";
import CreatePostModal from "../../features/posts/components/CreatePostModal";
import SharePostModal from "../../features/posts/components/SharePostModal";
import FeedPeopleYouMayKnow from "../../features/friends/components/FeedPeopleYouMayKnow";
import UploadProgressFeedCard from "../../features/posts/components/UploadProgressFeedCard";
import { PostSkeleton, SkeletonGroup } from "../../components/ui/Skeleton";
import { matchesPost, uniquePreservingOrder } from "../../features/posts/model/post-policy";
import {
  emptyFeedFilters,
  feedCookingTimes,
  feedFilterKeys,
  feedPostTypes,
  feedSources,
  readFeedFilters,
  type FeedFilters,
} from "../../features/posts/model/feed-filters";
import { recipeCuisines } from "../../features/posts/model/recipe-cuisines";
import {
  useFeedInfiniteQuery,
  useInvalidateFeedQueries,
} from "../../features/posts/hooks/useFeedQueries";
import { Utensils, X, RotateCcw } from "lucide-react";

const PREFETCH_DISTANCE_PX = 1000;

const SocialFeed = () => {
  const { data: session } = useSession();
  const { user: authUser } = useAuth();
  const activeUser = session?.user || authUser;
  const token = session?.session?.token;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const scrollContainerRef = useRef<HTMLElement>(null);
  const feedEndRef = useRef<HTMLDivElement>(null);

  const filters = useMemo(() => readFeedFilters(searchParams), [searchParams]);
  const searchKeyword = searchParams.get("search")?.trim() ?? "";
  const feedParams = useMemo(() => ({ ...filters, search: searchKeyword }), [filters, searchKeyword]);

  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0 });
  }, [feedParams]);

  // TanStack Query Infinite Query with 10 minutes cache
  const {
    data: feedData,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    isLoading: isFeedLoading,
    isError: isFeedError,
    refetch: refetchFeed,
  } = useFeedInfiniteQuery({ ...feedParams, actorId: activeUser?.id, token });

  useEffect(() => {
    const root = scrollContainerRef.current;
    const feedEnd = feedEndRef.current;
    if (!root || !feedEnd || !hasNextPage || isFetching || isFeedError) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          void fetchNextPage({ cancelRefetch: false });
        }
      },
      { root, rootMargin: `0px 0px ${PREFETCH_DISTANCE_PX}px 0px` },
    );
    observer.observe(feedEnd);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetching, isFeedError]);

  const {
    invalidateFeed,
    updatePostInFeed,
    deletePostFromFeed,
  } = useInvalidateFeedQueries();

  // Flatten posts across pages
  const posts = useMemo(() => {
    if (!feedData?.pages) return [];
    const all = feedData.pages.flatMap((page) => page.posts || []);
    return uniquePreservingOrder(all).filter((post) =>
      (!feedParams.type || post.postType === feedParams.type) && matchesPost(post, feedParams),
    );
  }, [feedData, feedParams]);

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createInitialMode, setCreateInitialMode] = useState("CASUAL");
  const [sharingPost, setSharingPost] = useState<any>(null);

  const requireAuth = () => {
    navigate("/login");
  };

  function applyFilters(next: FeedFilters, clearSearch = false) {
    const params = new URLSearchParams(searchParams);
    for (const key of feedFilterKeys) {
      if (next[key]) params.set(key, next[key]);
      else params.delete(key);
    }
    if (clearSearch) params.delete("search");
    setSearchParams(params, { preventScrollReset: true });
  }

  const handleResetFilters = () => applyFilters(emptyFeedFilters, true);

  function removeFilter(key: keyof FeedFilters | "search") {
    if (key === "search") applyFilters(filters, true);
    else if (key === "type") applyFilters({ ...filters, type: "", cuisine: "", maxTime: "" });
    else applyFilters({ ...filters, [key]: "" });
  }

  const handleOpenCreateModal = (mode = "CASUAL") => {
    if (!activeUser) {
      requireAuth();
      return;
    }
    setCreateInitialMode(mode);
    setIsCreateOpen(true);
  };

  const handleSharePost = (post: any) => {
    if (!activeUser) {
      requireAuth();
      return;
    }
    setSharingPost(post);
  };

  const filterOptions = {
    type: feedPostTypes, filter: feedSources, cuisine: recipeCuisines, maxTime: feedCookingTimes,
  };
  const activeFilters: { key: keyof FeedFilters | "search"; label: string }[] = feedFilterKeys
    .filter((key) => filters[key])
    .map((key) => ({
      key,
      label: key === "tag"
        ? `#${filters.tag}`
        : filterOptions[key].find((item) => item.value === filters[key])?.label ?? filters[key],
    }));
  if (searchKeyword) activeFilters.push({ key: "search", label: searchKeyword });
  const hasAnyFilter = activeFilters.length > 0;

  if (!activeUser) {
    return null;
  }

  return (
    <>
      <FeedLayout
        scrollContainerRef={scrollContainerRef}
        filters={filters}
        hasActiveFilters={hasAnyFilter}
        onApplyFilters={applyFilters}
        onResetFilters={handleResetFilters}
      >
        {/* Feed Error Alert */}
        {isFeedError && !isFetchNextPageError && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-[#242526] p-4"
          >
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Your feed could not be loaded. Please check your connection and try again.
            </p>
            <button
              type="button"
              onClick={() => refetchFeed()}
              className="mt-3 text-sm font-bold text-[#e02f21] hover:underline cursor-pointer"
            >
              Try again
            </button>
          </div>
        )}
        <CreatePostTrigger
          onClick={(mode) => handleOpenCreateModal(mode)}
          onRequireAuth={requireAuth}
        />
        <UploadProgressFeedCard />

        {hasAnyFilter && (
          <div aria-label="Active feed filters" role="group" className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white p-2.5 text-sm dark:border-gray-800 dark:bg-[#242526]">
            {activeFilters.map(({ key, label }) => (
              <button key={key} type="button" onClick={() => removeFilter(key)} aria-label={`Remove ${label} filter`}
                className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-[#c52518] dark:bg-red-950/50 dark:text-red-300">
                <span className="truncate">{label}</span>
                <X size={14} className="shrink-0" aria-hidden />
              </button>
            ))}
            <button type="button" onClick={handleResetFilters}
              className="ml-auto flex shrink-0 items-center gap-1.5 px-2 py-1 text-[#c52518] hover:underline dark:text-red-300">
              <RotateCcw size={14} aria-hidden /> Clear all
            </button>
          </div>
        )}

        {/* Posts Stream / Skeleton Loading */}
        {isFeedLoading ? (
          <SkeletonGroup label="Loading feed" className="space-y-4">
            <PostSkeleton />
            <PostSkeleton />
            <PostSkeleton />
          </SkeletonGroup>
        ) : posts.length > 0 ? (
          posts.map((post, index) => (
            <React.Fragment key={post.id}>
              <PostCard
                post={post}
                onOpenShare={handleSharePost}
                onRequireAuth={requireAuth}
                onDeletePost={(deletedId) => deletePostFromFeed(deletedId)}
                onUpdatePost={(updated) => updatePostInFeed(updated)}
              />
              {index === 3 && !hasAnyFilter && <FeedPeopleYouMayKnow />}
            </React.Fragment>
          ))
        ) : isFeedError || hasNextPage ? null : (
          <div className="space-y-4">
            <div className="bg-white dark:bg-[#242526] rounded-2xl p-8 sm:p-12 text-center border border-gray-100 dark:border-gray-800 shadow-xs space-y-3">
              <div className="w-16 h-16 rounded-full bg-red-50 dark:bg-red-950/40 text-[#e02f21] flex items-center justify-center mx-auto">
                <Utensils size={32} />
              </div>
              <h3 className="font-bold text-base sm:text-lg text-gray-900 dark:text-white">
                {hasAnyFilter ? "No posts match your filters" : "Welcome to Your Heshel Feed"}
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 max-w-md mx-auto">
                {hasAnyFilter
                  ? "Clear a filter to see more posts."
                  : "Discover heirloom recipes, culinary tips, and food updates from friends and passionate cooks. Share your first recipe or add friends to see more!"}
              </p>
              <div className="flex items-center justify-center gap-2 pt-2 flex-wrap">
                {hasAnyFilter ? (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-4 py-2 bg-[#e02f21] text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-[#c22417] transition cursor-pointer"
                  >
                    Clear filters
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenCreateModal("RECIPE")}
                    className="px-4 py-2 bg-[#e02f21] text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-[#c22417] transition cursor-pointer"
                  >
                    Share First Recipe
                  </button>
                )}
              </div>
            </div>

            {!hasAnyFilter && <FeedPeopleYouMayKnow />}
          </div>
        )}
        {hasNextPage && (
          <div ref={feedEndRef} className="min-h-6 text-center">
            {isFetchingNextPage ? (
              <SkeletonGroup label="Loading more posts"><PostSkeleton compact /></SkeletonGroup>
            ) : isFetchNextPageError && (
              <div role="alert" className="py-2 text-sm text-gray-600 dark:text-gray-300">
                <p>More posts couldn’t be loaded.</p>
                <button
                  type="button"
                  onClick={() => void fetchNextPage({ cancelRefetch: false })}
                  className="mt-1 font-semibold text-[#e02f21] hover:underline"
                >
                  Try again
                </button>
              </div>
            )}
          </div>
        )}
        {!isFeedLoading && !isFeedError && !hasNextPage && posts.length > 0 && (
          <p
            role="status"
            className="py-4 text-center text-sm text-gray-500 dark:text-gray-400"
          >
            You’re all caught up. Check back for more from your food community.
          </p>
        )}
      </FeedLayout>

      {/* Create Post Modal */}
      <CreatePostModal
        isOpen={isCreateOpen}
        initialMode={createInitialMode}
        onClose={() => setIsCreateOpen(false)}
        onPostCreated={() => invalidateFeed()}
      />

      {/* Share Post Modal Popup */}
      <SharePostModal
        post={sharingPost}
        isOpen={Boolean(sharingPost)}
        onClose={() => setSharingPost(null)}
        onShared={() => invalidateFeed()}
      />
    </>
  );
};

export default SocialFeed;
