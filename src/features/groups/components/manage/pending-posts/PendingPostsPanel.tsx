import { ReviewQueueSkeleton } from "../../../../../components/ui/Skeleton";
import React, { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { FileClock } from "lucide-react";
import { Link } from "react-router";
import Button from "../../../../../components/ui/Button";
import PendingPostCard from "../../PendingPostCard";
import { useAuth } from "../../../../../context/AuthContext";
import { useToast } from "../../../../../context/ToastContext";
import groupsApi from "../../../api/groups.api";
import type { Group, GroupPostReviewDecision, PendingGroupPost } from "../../../types/group.types";
import { useInvalidateGroupQueries } from "../../../hooks/useGroupQueries";
import { useInvalidateFeedQueries } from "../../../../posts/hooks/useFeedQueries";
import type { GroupManageSection } from "../types";

interface PendingPostsPanelProps {
  group: Group;
  isAdmin: boolean;
  pendingCount: number;
  token?: string | null;
  onSelectSection: (section: GroupManageSection) => void;
  onUpdated?: () => void;
}

export const PendingPostsPanel: React.FC<PendingPostsPanelProps> = ({
  group,
  isAdmin,
  pendingCount,
  token,
  onSelectSection,
  onUpdated,
}) => {
  const { user } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { invalidateGroupPosts, invalidateGroupFeed } = useInvalidateGroupQueries();
  const { invalidateFeed } = useInvalidateFeedQueries();
  const [reviewing, setReviewing] = useState<{ postId: string; decision: GroupPostReviewDecision } | null>(null);
  const archived = group.status === "ARCHIVED";
  const queryKey = ["groupPendingPosts", group.id, user?.id];
  const queue = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => groupsApi.getPendingPosts(group.id, pageParam, token, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.endCursor ?? undefined,
    enabled: !archived && Boolean(user?.id),
  });
  const posts = queue.data?.pages.flatMap((page) => page.nodes) ?? [];

  async function review(post: PendingGroupPost, decision: GroupPostReviewDecision) {
    setReviewing({ postId: post.id, decision });
    try {
      await groupsApi.reviewPost(group.id, post.id, decision, post.reviewToken, token);
      if (decision === "APPROVE") {
        invalidateGroupPosts(group.id);
        invalidateGroupFeed();
        invalidateFeed();
      }
      notify.success(decision === "APPROVE" ? "Post approved." : "Post declined.");
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Couldn’t review the post.");
    } finally {
      onUpdated?.();
      await queryClient.invalidateQueries({ queryKey });
      setReviewing(null);
    }
  }

  return (
    <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 sm:p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-100 dark:border-gray-800">
        <div>
          <p className="text-sm font-bold text-gray-900 dark:text-white">
            Post approval is {group.requiresPostApproval ? "ON" : "OFF"}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {pendingCount} {pendingCount === 1 ? "post" : "posts"} waiting for review
          </p>
          {Boolean(group.myPendingPostsCount) && (
            <Link to={`/group/${group.slug}/pending-posts`} className="mt-1 inline-block text-sm font-semibold text-[#e02f21] hover:underline">
              Your pending posts
            </Link>
          )}
        </div>
        {isAdmin && (
          <Button
            variant="secondary"
            size="xs"
            onClick={() => onSelectSection("SETTINGS")}
            className="cursor-pointer"
          >
            Change approval setting
          </Button>
        )}
      </div>

      {archived ? (
        <p className="text-sm text-gray-500">Unarchive this group to review pending posts.</p>
      ) : queue.isPending ? (
        <ReviewQueueSkeleton label="Loading pending posts" />
      ) : queue.isError && !posts.length ? (
        <div className="flex items-center gap-3">
          <p role="status" className="text-sm">Couldn’t load pending posts.</p>
          <Button size="xs" variant="secondary" onClick={() => void queue.refetch()}>Retry</Button>
        </div>
      ) : posts.length === 0 ? (
        <div className="py-12 text-center space-y-2 border border-dashed border-gray-200 dark:border-gray-700 rounded-2xl">
        <FileClock
          size={34}
          className="mx-auto text-gray-300 dark:text-gray-600"
        />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          No pending posts to review
        </h3>
        <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto">
          When post approval is enabled, posts submitted by regular members
          appear here for approval or rejection before publishing.
        </p>
        </div>
      ) : (
        <>
          {group.status === "PAUSED" && (
            <p className="text-sm text-gray-500">Resume this group to approve and publish posts.</p>
          )}
          {posts.map((post) => (
            <PendingPostCard key={post.id} post={post}>
              <div className="flex flex-wrap justify-end gap-2">
                <Button size="sm" variant="secondary" disabled={Boolean(reviewing)} loading={reviewing?.postId === post.id && reviewing.decision === "REJECT"} onClick={() => void review(post, "REJECT")}>
                  Decline
                </Button>
                <Button size="sm" disabled={Boolean(reviewing) || group.status === "PAUSED"} loading={reviewing?.postId === post.id && reviewing.decision === "APPROVE"} onClick={() => void review(post, "APPROVE")}>
                  Approve
                </Button>
              </div>
            </PendingPostCard>
          ))}
          {queue.isFetchingNextPage && <ReviewQueueSkeleton label="Loading more pending posts" count={1} />}
          {queue.hasNextPage && !queue.isFetchingNextPage && (
            <Button variant="secondary" size="sm" onClick={() => void queue.fetchNextPage()}>
              {queue.isFetchNextPageError ? "Retry loading more posts" : "Show more pending posts"}
            </Button>
          )}
        </>
      )}
    </div>
  );
};

export default PendingPostsPanel;

