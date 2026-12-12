import { ReviewQueueSkeleton } from "../../../components/ui/Skeleton";
import { useEffect, useId, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowLeft, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Link } from "react-router";
import Button from "../../../components/ui/Button";
import Modal from "../../../components/ui/Modal";
import { useToast } from "../../../context/ToastContext";
import { useSocket } from "../../../context/SocketContext";
import postsApi from "../../posts/api/posts.api";
import EditPostModal from "../../posts/components/EditPostModal";
import groupsApi from "../api/groups.api";
import { MY_PENDING_GROUP_POSTS_QUERY_KEY } from "../hooks/group-query-keys";
import { useInvalidateGroupQueries } from "../hooks/useGroupQueries";
import type { Group, PendingGroupPost } from "../types/group.types";
import PendingPostCard from "./PendingPostCard";

function PendingPostOptions({ isEdit, onEdit, onRemove }: {
  isEdit: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  function closeMenu() {
    triggerRef.current?.focus();
    setOpen(false);
  }

  return (
    <div
      ref={containerRef}
      className="relative shrink-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.stopPropagation();
          closeMenu();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label="Pending post options"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
        onClick={() => setOpen(!open)}
      >
        <MoreHorizontal size={20} aria-hidden="true" />
      </button>
      {open && (
        <div id={menuId} className="absolute right-0 top-full z-20 mt-1 w-44 rounded-xl border border-gray-200 bg-white p-1.5 text-sm shadow-lg dark:border-gray-700 dark:bg-[#242526]">
          <button
            type="button"
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left font-semibold hover:bg-gray-100 focus-visible:bg-gray-100 dark:hover:bg-gray-800 dark:focus-visible:bg-gray-800"
            onClick={() => { closeMenu(); onEdit(); }}
          >
            <Pencil size={16} aria-hidden="true" />
            Edit post
          </button>
          <button
            type="button"
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left font-semibold text-red-600 hover:bg-red-50 focus-visible:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30 dark:focus-visible:bg-red-950/30"
            onClick={() => { closeMenu(); onRemove(); }}
          >
            <Trash2 size={16} aria-hidden="true" />
            {isEdit ? "Withdraw edit" : "Remove post"}
          </button>
        </div>
      )}
    </div>
  );
}

export default function MyPendingGroupPosts({ group, userId, token }: { group: Group; userId: string; token?: string | null }) {
  const { notify } = useToast();
  const { isConnected } = useSocket();
  const { invalidateGroupDetail } = useInvalidateGroupQueries();
  const [editing, setEditing] = useState<(PendingGroupPost & { groupId: string }) | null>(null);
  const [withdrawing, setWithdrawing] = useState<PendingGroupPost | null>(null);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const canView = Boolean(group.isMember && !group.isBannedFromGroup && group.status !== "ARCHIVED");
  const queue = useInfiniteQuery({
    queryKey: [MY_PENDING_GROUP_POSTS_QUERY_KEY, group.id, userId],
    queryFn: ({ pageParam, signal }) => groupsApi.getMyPendingPosts(group.id, pageParam, token, signal),
    initialPageParam: null as string | null,
    getNextPageParam: ({ endCursor }) => endCursor ?? undefined,
    enabled: canView,
    refetchInterval: isConnected ? false : 30_000,
  });
  const posts = queue.data?.pages.flatMap((page) => page.nodes) ?? [];

  async function withdraw() {
    if (!withdrawing || isWithdrawing) return;
    setIsWithdrawing(true);
    try {
      await groupsApi.withdrawPendingPost(group.id, withdrawing.id, withdrawing.reviewToken, token);
      notify.success(withdrawing.isEdit ? "Edit withdrawn." : "Pending post moved to Trash.");
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Couldn’t remove this submission.");
    } finally {
      invalidateGroupDetail(group.slug);
      await queue.refetch();
      setWithdrawing(null);
      setIsWithdrawing(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl space-y-4 px-4 py-6 sm:py-8">
      <Link to={`/group/${group.slug}`} className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:underline dark:text-gray-300">
        <ArrowLeft size={16} /> {group.name}
      </Link>
      <h1 className="text-2xl font-bold">Your pending posts</h1>
      <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-[#242526] sm:p-6">
        {!canView ? (
          <p className="text-sm text-gray-500">Pending posts are available to active group members.</p>
        ) : queue.isPending ? (
          <ReviewQueueSkeleton label="Loading your pending posts" />
        ) : queue.isError && !posts.length ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm">Couldn’t load pending posts.</p>
            <Button variant="secondary" size="sm" onClick={() => void queue.refetch()}>Retry</Button>
          </div>
        ) : !posts.length ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">You have no posts waiting for approval.</p>
        ) : posts.map((post) => (
          <PendingPostCard
            key={post.id}
            post={post}
            headerAction={(
              <PendingPostOptions
                isEdit={post.isEdit}
                onEdit={() => setEditing({ ...post, groupId: group.id })}
                onRemove={() => setWithdrawing(post)}
              />
            )}
          />
        ))}
        {queue.isFetchingNextPage && <ReviewQueueSkeleton label="Loading more pending posts" count={1} />}
        {queue.hasNextPage && !queue.isFetchingNextPage && (
          <Button variant="secondary" size="sm" onClick={() => void queue.fetchNextPage()}>
            {queue.isFetchNextPageError ? "Retry loading more posts" : "Show more pending posts"}
          </Button>
        )}
      </div>
      {editing && (
        <EditPostModal isOpen post={editing} onClose={() => setEditing(null)} onSave={async (content) => {
          try {
            await postsApi.updatePost(editing.id, { ...content, reviewToken: editing.reviewToken }, token, userId);
            notify.success("Changes saved for review.");
          } finally {
            void queue.refetch();
            invalidateGroupDetail(group.slug);
          }
        }} />
      )}
      {withdrawing && (
        <Modal
          isOpen
          onClose={() => { if (!isWithdrawing) setWithdrawing(null); }}
          title={withdrawing.isEdit ? "Withdraw this edit?" : "Remove this pending post?"}
          maxWidth="max-w-md"
        >
          <div className="space-y-4 p-5">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {withdrawing.isEdit
                ? "The edit will leave the review queue. The last approved version will stay in the group."
                : "This post will leave the review queue and move to Trash."}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" disabled={isWithdrawing} onClick={() => setWithdrawing(null)}>Cancel</Button>
              <Button variant="danger" loading={isWithdrawing} onClick={() => void withdraw()}>
                {withdrawing.isEdit ? "Withdraw edit" : "Move to Trash"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
