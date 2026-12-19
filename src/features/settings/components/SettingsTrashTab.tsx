import { PostSkeleton, SkeletonGroup } from "../../../components/ui/Skeleton";
import { useState, type FC } from 'react';
import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useSession } from '../../../lib/auth-client';
import { useToast } from '../../../context/ToastContext';
import postsApi, { type TrashedPost } from '../../posts/api/posts.api';
import { useInvalidateFeedQueries } from '../../posts/hooks/useFeedQueries';
import { forgetPost } from '../../posts/hooks/usePostPreview';
import { useInvalidateGroupQueries } from '../../groups/hooks/useGroupQueries';
import { useInvalidateProfileQueries } from '../../profile/hooks/useProfileQueries';
import { useInvalidateSearchQueries } from '../../search/hooks/useSearchQueries';
import { isPostVideo, postMedia } from '../../posts/model/post-media';
import MediaPreviewImage from '../../../components/common/MediaPreviewImage';
import Modal from '../../../components/ui/Modal';
import {
  Trash2,
  RotateCcw,
  Clock,
  Utensils,
  MessageSquare,
  Repeat,
  AlertTriangle,
  Loader2,
  Calendar,
  Film,
} from 'lucide-react';

type TrashPage = Awaited<ReturnType<typeof postsApi.getTrashPage>>;

export const SettingsTrashTab: FC = () => {
  const { data: session } = useSession();
  const accountId = session?.user.id;
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { invalidateFeed } = useInvalidateFeedQueries();
  const { invalidateGroupFeed, invalidateGroupPosts, invalidateMyPendingPosts } = useInvalidateGroupQueries();
  const { invalidateProfile } = useInvalidateProfileQueries();
  const { invalidateAllSearches } = useInvalidateSearchQueries();
  const queryKey = ['postTrash', accountId] as const;
  const trash = useInfiniteQuery({
    queryKey,
    enabled: Boolean(accountId),
    queryFn: ({ pageParam, signal }) => postsApi.getTrashPage(accountId!, pageParam, signal),
    initialPageParam: null as string | null,
    staleTime: 0,
    refetchOnWindowFocus: true,
    getNextPageParam: (page, _pages, _previous, cursors) =>
      page.cursor && !cursors.includes(page.cursor) ? page.cursor : undefined,
  });
  const pages = trash.data?.pages ?? [];
  const posts = pages.flatMap((page) => page.posts);
  const totalCount = pages[pages.length - 1]?.totalCount ?? 0;
  const isLoading = trash.isPending;
  const error = !trash.data && trash.isError;

  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [postToDeletePermanently, setPostToDeletePermanently] = useState<TrashedPost | null>(null);
  const [isDeletingPermanently, setIsDeletingPermanently] = useState(false);
  const [showEmptyConfirm, setShowEmptyConfirm] = useState(false);
  const [isEmptying, setIsEmptying] = useState(false);
  const isWriting = Boolean(restoringId || isDeletingPermanently || isEmptying);

  const refresh = () => void queryClient.invalidateQueries({ queryKey });

  const removeFromList = async (postId?: string) => {
    await queryClient.cancelQueries({ queryKey, exact: true });
    queryClient.setQueryData<InfiniteData<TrashPage, string | null>>(queryKey, (current) => {
      if (!current) return current;
      if (!postId) return { pages: [{ posts: [], totalCount: 0, cursor: null }], pageParams: [null] };
      const wasListed = current.pages.some((page) => page.posts.some((post) => post.id === postId));
      return { ...current, pages: current.pages.map((page) => ({
        ...page,
        posts: page.posts.filter((post) => post.id !== postId),
        totalCount: Math.max(0, page.totalCount - Number(wasListed)),
      })) };
    });
  };

  const handleRestore = async (post: TrashedPost) => {
    if (!accountId || isWriting || post.status === 'REJECTED') return;
    setRestoringId(post.id);
    try {
      await postsApi.restorePost(post.id, accountId);
      await removeFromList(post.id);
      forgetPost(queryClient, post.id);
      invalidateFeed();
      invalidateProfile();
      invalidateAllSearches();
      if (post.groupId) {
        invalidateGroupFeed();
        invalidateGroupPosts(post.groupId);
        void invalidateMyPendingPosts(post.groupId);
      }
      notify.success('Post restored.');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Couldn’t restore this post.');
    } finally {
      setRestoringId(null);
      refresh();
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!accountId || !postToDeletePermanently || isWriting) return;
    setIsDeletingPermanently(true);
    try {
      await postsApi.permanentDeletePost(postToDeletePermanently.id, accountId);
      await removeFromList(postToDeletePermanently.id);
      forgetPost(queryClient, postToDeletePermanently.id);
      setPostToDeletePermanently(null);
      notify.success('Post permanently deleted.');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Couldn’t delete this post.');
    } finally {
      setIsDeletingPermanently(false);
      refresh();
    }
  };

  const handleConfirmEmptyTrash = async () => {
    if (!accountId || isWriting) return;
    setIsEmptying(true);
    try {
      await postsApi.emptyTrash(accountId);
      await removeFromList();
      posts.forEach(({ id }) => forgetPost(queryClient, id));
      setShowEmptyConfirm(false);
      notify.success('Trash emptied.');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Couldn’t empty trash.');
    } finally {
      setIsEmptying(false);
      refresh();
    }
  };

  const formatDate = (dateString?: string | null) => {
    if (!dateString) return '';
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Card */}
      <div className="bg-white dark:bg-[#242526] rounded-2xl p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-[#e02f21]">
              <Trash2 size={22} />
            </div>
            <div>
              <h1 className="text-xl font-black text-gray-900 dark:text-white">
                Trash
              </h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Manage posts and recipes you have moved to trash.
              </p>
            </div>
          </div>

          {totalCount > 0 && (
            <button
              type="button"
              disabled={isWriting}
              onClick={() => setShowEmptyConfirm(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30 transition cursor-pointer self-start sm:self-auto"
            >
              <Trash2 size={14} />
              <span>Empty Trash</span>
            </button>
          )}
        </div>

        {/* 30-Day Auto Delete Notice Banner */}
        <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 text-amber-900 dark:text-amber-200">
          <Clock size={18} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5 leading-relaxed">
            <p>Posts can be restored for up to 30 days and are then eligible for permanent deletion. Posts removed by moderators can’t be restored.</p>
          </div>
        </div>
      </div>

      {/* Initial load */}
      {isLoading && posts.length === 0 && (
        <SkeletonGroup label="Loading trashed posts" className="space-y-3">
          <PostSkeleton compact />
          <PostSkeleton compact />
        </SkeletonGroup>
      )}

      {/* 3. Error State */}
      {!isLoading && error && (
        <div className="bg-white dark:bg-[#242526] rounded-2xl p-8 border border-gray-100 dark:border-gray-800 shadow-xs text-center space-y-3">
          <AlertTriangle size={32} className="mx-auto text-amber-500" />
          <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">Couldn’t load your trash.</p>
          <button
            type="button"
            onClick={() => void trash.refetch()}
            className="px-4 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-xs font-bold rounded-xl transition cursor-pointer"
          >
            Try Again
          </button>
        </div>
      )}

      {/* 4. Empty State */}
      {!isLoading && !error && posts.length === 0 && !trash.hasNextPage && (
        <div className="bg-white dark:bg-[#242526] rounded-2xl p-12 border border-gray-100 dark:border-gray-800 shadow-xs text-center space-y-3">
          <div className="w-14 h-14 rounded-full bg-gray-100 dark:bg-[#2b2c2d] flex items-center justify-center mx-auto text-gray-400">
            <Trash2 size={26} />
          </div>
          <h2 className="text-base font-bold text-gray-900 dark:text-white">
            Trash is empty
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
            When you delete recipes or posts from your feed, they&apos;ll be kept here for 30 days before being permanently removed.
          </p>
        </div>
      )}

      {/* 5. Trashed Items List */}
      {!error && (posts.length > 0 || trash.hasNextPage) && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              {totalCount} {totalCount === 1 ? 'item' : 'items'} in trash
            </p>
          </div>

          <div className="space-y-3">
            {posts.map((post) => {
              const isRecipe = post.postType === 'RECIPE';
              const isRepost = post.postType === 'REPOST';
              const imageSrc = postMedia(post)[0];
              const isVideo = Boolean(imageSrc && isPostVideo(imageSrc));
              const removedByModeration = post.status === 'REJECTED';
              const daysLeft =
                typeof post.daysRemaining === 'number'
                  ? post.daysRemaining
                  : 30;
              const isUrgent = daysLeft <= 5;
              const isCurrentlyRestoring = restoringId === post.id;

              return (
                <div
                  key={post.id}
                  className="bg-white dark:bg-[#242526] rounded-2xl p-4 sm:p-5 border border-gray-100 dark:border-gray-800 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition hover:border-gray-200 dark:hover:border-gray-700 w-full overflow-hidden"
                >
                  {/* Left: Thumbnail & Post Details */}
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0 w-full flex-1 overflow-hidden">
                    {/* Thumbnail */}
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 shrink-0 border border-gray-100 dark:border-gray-700 flex items-center justify-center">
                      {isVideo ? (
                        <Film size={22} className="text-gray-400" aria-label="Video" />
                      ) : imageSrc ? (
                        <MediaPreviewImage
                          src={imageSrc}
                          previewWidth={160}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-gray-400">
                          {isRecipe ? (
                            <Utensils size={22} />
                          ) : isRepost ? (
                            <Repeat size={22} />
                          ) : (
                            <MessageSquare size={22} />
                          )}
                        </div>
                      )}
                    </div>

                    {/* Metadata */}
                    <div className="min-w-0 flex-1 space-y-1 overflow-hidden">
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Type badge */}
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            isRecipe
                              ? 'bg-red-50 text-[#e02f21] dark:bg-red-950/40 dark:text-red-300'
                              : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                          }`}
                        >
                          {isRecipe ? (
                            <>
                              <Utensils size={10} />
                              <span>Recipe</span>
                            </>
                          ) : isRepost ? (
                            <>
                              <Repeat size={10} />
                              <span>Repost</span>
                            </>
                          ) : (
                            <>
                              <MessageSquare size={10} />
                              <span>Post</span>
                            </>
                          )}
                        </span>

                        {/* Days left pill */}
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md ${
                            isUrgent
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800'
                              : 'bg-gray-100 text-gray-600 dark:bg-[#2b2c2d] dark:text-gray-400'
                          }`}
                        >
                          <Clock size={11} />
                          <span>{daysLeft} days left</span>
                        </span>
                      </div>

                      {/* Title or content */}
                      <p className="text-sm font-bold text-gray-900 dark:text-white line-clamp-2 break-words">
                        {post.title || post.caption || 'Untitled post'}
                      </p>

                      {/* Trashed date */}
                      <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 min-w-0">
                        <Calendar size={12} className="shrink-0" />
                        <span className="truncate">
                          Moved to trash on {formatDate(post.deletedAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto pt-2.5 sm:pt-0 border-t sm:border-t-0 border-gray-100 dark:border-gray-800 shrink-0">
                    {removedByModeration ? (
                      <span className="px-3 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400">Removed by moderation</span>
                    ) : <button
                      type="button"
                      disabled={isWriting}
                      onClick={() => void handleRestore(post)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-gray-100 dark:bg-[#2b2c2d] hover:bg-gray-200 dark:hover:bg-[#343638] text-gray-800 dark:text-gray-200 transition cursor-pointer disabled:opacity-50"
                    >
                      {isCurrentlyRestoring ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <RotateCcw size={13} />
                      )}
                      <span>Restore</span>
                    </button>}

                    <button
                      type="button"
                      disabled={isWriting}
                      onClick={() => setPostToDeletePermanently(post)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition cursor-pointer"
                    >
                      <Trash2 size={13} className="shrink-0" />
                      <span>Delete permanently</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {trash.hasNextPage && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              {trash.isFetchNextPageError && <p role="status" className="text-sm">Couldn’t load more items.</p>}
              <button type="button" disabled={trash.isFetching || isWriting} onClick={() => void trash.fetchNextPage()}
                className="rounded-xl bg-gray-100 px-4 py-2 text-sm font-semibold dark:bg-gray-800 disabled:opacity-50">
                {trash.isFetchingNextPage ? 'Loading…' : trash.isFetchNextPageError ? 'Try again' : 'Load more'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal: Delete Single Post Permanently */}
      <Modal
        isOpen={Boolean(postToDeletePermanently)}
        onClose={() => { if (!isDeletingPermanently) setPostToDeletePermanently(null); }}
        showClose={!isDeletingPermanently}
        title="Delete post permanently?"
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-gray-900 dark:text-white">
                This action cannot be undone
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                &ldquo;{postToDeletePermanently?.title || postToDeletePermanently?.caption || 'This post'}&rdquo; will be permanently deleted from the database. You will not be able to restore it.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={isDeletingPermanently}
              onClick={() => setPostToDeletePermanently(null)}
              className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeletingPermanently}
              onClick={handleConfirmPermanentDelete}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#e02f21] hover:bg-[#c22417] text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
            >
              {isDeletingPermanently ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>Deleting…</span>
                </>
              ) : (
                <>
                  <Trash2 size={13} />
                  <span>Delete permanently</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>

      {/* Confirmation Modal: Empty All Trash */}
      <Modal
        isOpen={showEmptyConfirm}
        onClose={() => { if (!isEmptying) setShowEmptyConfirm(false); }}
        showClose={!isEmptying}
        title="Empty all items in trash?"
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 shrink-0">
              <Trash2 size={20} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-gray-900 dark:text-white">
                Permanently delete all {totalCount} {totalCount === 1 ? 'item' : 'items'}?
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                All posts and recipes currently in your trash will be removed forever. This action cannot be undone.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={isEmptying}
              onClick={() => setShowEmptyConfirm(false)}
              className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isEmptying}
              onClick={handleConfirmEmptyTrash}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#e02f21] hover:bg-[#c22417] text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
            >
              {isEmptying ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>Emptying…</span>
                </>
              ) : (
                <>
                  <Trash2 size={13} />
                  <span>Empty trash</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default SettingsTrashTab;

