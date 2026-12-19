import { useState } from "react";
import { Link, matchPath, useLocation, useNavigate, useParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import logo from "../../assets/logo.png";
import Modal from "../../components/ui/Modal";
import { PostSkeleton, SkeletonGroup } from "../../components/ui/Skeleton";
import LoginForm from "../../features/auth/components/LoginForm";
import { useInvalidateGroupQueries } from "../../features/groups/hooks/useGroupQueries";
import postsApi, { UnavailablePostError } from "../../features/posts/api/posts.api";
import PostCard from "../../features/posts/components/PostCard";
import PostDetailsModal from "../../features/posts/components/PostDetailsModal";
import PostMediaViewer from "../../features/posts/components/PostMediaViewer";
import { useInvalidateFeedQueries } from "../../features/posts/hooks/useFeedQueries";
import { postDetailsKey, postPreviewKey } from "../../features/posts/hooks/usePostPreview";
import { postUrl, postViewLink, readPostView } from "../../features/posts/model/post-location";
import { postMedia } from "../../features/posts/model/post-media";
import { canSharePost } from "../../features/posts/model/post-policy";
import { publishPostUpdate } from "../../features/posts/model/post-updates";
import type { Post } from "../../features/posts/types/post.types";
import { useInvalidateSearchQueries } from "../../features/search/hooks/useSearchQueries";
import { useMediaPreferences } from "../../context/MediaPreferencesContext";
import { useSession } from "../../lib/auth-client";
import SocialHeader from "../../widgets/navbar/SocialHeader";

const PostLoading = () => <SkeletonGroup label="Loading post"><PostSkeleton /></SkeletonGroup>;
const primaryButton = "rounded-xl bg-[#e02f21] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#c92518]";

export default function PostPage({ overlay }: { overlay?: { id: string; search: string } }) {
  const params = useParams();
  const location = useLocation();
  const { settings } = useMediaPreferences();
  const navigate = useNavigate();
  const id = overlay?.id ?? params.id ?? "";
  const search = overlay?.search ?? location.search;
  const view = readPostView(search);
  const commentId = new URLSearchParams(search).get("comment");
  const { data: session, isPending, checkFailed, refetch } = useSession();
  const userId = session?.user?.id;
  const token = session?.session?.token;
  const resolvingViewer = !userId && (isPending || checkFailed);
  const queryClient = useQueryClient();
  const queryKey = [...postDetailsKey(id), userId ?? null, commentId] as const;
  const query = useQuery<Post>({
    queryKey,
    enabled: Boolean(id) && !resolvingViewer,
    placeholderData: () => userId ? queryClient.getQueryData<Post>(postPreviewKey(id, userId)) : undefined,
    queryFn: async ({ signal }) => {
      await Promise.resolve();
      signal.throwIfAborted();
      return postsApi.getPostById(id, token, userId, { focusCommentId: commentId, includeComments: true, signal });
    },
    retry: (failureCount, error) => !(error instanceof UnavailablePostError) && failureCount < 1,
    staleTime: (entry) => {
      const cached = entry.state.data;
      return cached?.status === "PUBLISHED" && canSharePost(cached) ? 20_000 : 0;
    },
    gcTime: 2 * 60_000,
    refetchOnWindowFocus: true,
  });
  const unavailable = query.error instanceof UnavailablePostError;
  const post = unavailable ? undefined : query.data;
  const waitForCommentPage = query.isFetching &&
    (query.isPlaceholderData || Boolean(queryClient.getQueryState(queryKey)?.isInvalidated));
  const { updatePostInFeed, invalidateFeed } = useInvalidateFeedQueries();
  const { updatePostInGroup, invalidateGroupPosts } = useInvalidateGroupQueries();
  const { updatePostInSearch } = useInvalidateSearchQueries();
  const [dismissedPrompt, setDismissedPrompt] = useState<string>();
  const [requestedPrompt, setRequestedPrompt] = useState(false);
  const showLogin = !userId && (requestedPrompt || Boolean(!resolvingViewer && post && dismissedPrompt !== id));

  const requestLogin = () => setRequestedPrompt(true);
  const dismissLogin = () => {
    setRequestedPrompt(false);
    setDismissedPrompt(id);
  };
  const closeView = () => {
    if (overlay || location.state?.fromPost) void navigate(-1);
    else void navigate(postUrl(id), { replace: true });
  };
  const refreshPost = async () => {
    invalidateFeed();
    if (post?.groupId) invalidateGroupPosts(post.groupId);
    const result = await query.refetch();
    if (result.isSuccess) broadcastUpdate({
      id,
      poll: result.data.poll,
      repostCount: result.data.repostCount,
    });
  };
  const broadcastUpdate = (change: Partial<Post> & { id: string }) => {
    updatePostInFeed(change);
    updatePostInSearch(change);
    if (post?.groupId) updatePostInGroup(post.groupId, change);
    publishPostUpdate(change);
  };
  const invalidateComments = () => {
    void queryClient.invalidateQueries({ queryKey: postDetailsKey(id), refetchType: "none" });
  };

  const updateComments = (change?: { commentCount: number }) => {
    if (!change) {
      void refreshPost();
      return;
    }
    const update = { id, ...change };
    queryClient.setQueryData<Post>(queryKey, (current) => current && { ...current, ...change });
    invalidateComments();
    broadcastUpdate(update);
  };

  const media = post ? postMedia(post) : [];
  const mediaIndex = view && view !== "comments" ? view.mediaIndex : undefined;
  const showMedia = mediaIndex !== undefined && Boolean(media[mediaIndex]);
  const showComments = view === "comments";
  const showGroupIdentity = !overlay || !matchPath("/group/:slug", location.pathname);
  const destination = overlay ? postUrl(id, view) : `${location.pathname}${location.search}${location.hash}`;
  const chooseMedia = (index: number) => {
    const target = { mediaIndex: index };
    if (overlay) {
      const { to, ...options } = postViewLink(location, id, target);
      void navigate(to, { ...options, replace: true });
    } else {
      void navigate(postUrl(id, target), { replace: true, state: location.state, preventScrollReset: true });
    }
  };
  const details = post && (
    <PostDetailsModal
      key={post.id}
      isOpen
      inline={showMedia || !showComments}
      hidePostContent={Boolean(userId && !showMedia && !showComments)}
      hidePostMedia={showMedia}
      showGroupIdentity={showGroupIdentity}
      focusedCommentId={commentId}
      post={post}
      waitForCommentPage={waitForCommentPage}
      onClose={closeView}
      onPostUpdated={updateComments}
      onCommentsChanged={invalidateComments}
      onRequireAuth={requestLogin}
    />
  );
  const login = (
    <Modal isOpen={showLogin} onClose={dismissLogin} title="Log in to Heshel" maxWidth="max-w-md">
      <div className="p-5 sm:p-6">
        <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">Join the conversation with other home cooks.</p>
        <LoginForm destination={destination} compact onAuthenticated={dismissLogin} />
      </div>
    </Modal>
  );
  const retry = () => checkFailed ? void refetch() : void query.refetch();
  const error = checkFailed || (!post && query.isError);
  const message = error ? (
    <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-[#242526]">
      <h1 className="text-lg font-bold">{unavailable ? "This post isn’t available" : "Couldn’t load this post"}</h1>
      {unavailable ? (
        <>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">It may have been removed or shared with a limited audience.</p>
          {!userId && <button type="button" onClick={requestLogin} className={`${primaryButton} mt-5`}>Log in</button>}
        </>
      ) : <button type="button" onClick={retry} className={`${primaryButton} mt-4`}>Try again</button>}
    </div>
  ) : <PostLoading />;
  const viewer = post && showMedia && mediaIndex !== undefined ? (
    <PostMediaViewer
      media={media}
      index={mediaIndex}
      title={post.title}
      onClose={closeView}
      onSignIn={requestLogin}
      onSelect={chooseMedia}
      returnHomeOnClose={Boolean(overlay && location.pathname === "/" && !location.search && !location.hash)}
    >
      {details}
    </PostMediaViewer>
  ) : null;

  if (overlay) {
    const fullScreen = post?.postType !== "RECIPE" || settings.stepGalleryFullscreen;
    return (
      <>
        {viewer ? (
          <Modal isOpen onClose={closeView} fullScreen={fullScreen} maxWidth="max-w-7xl" showClose={false} label="Post media viewer">
            <div className={fullScreen ? "lg:h-full" : "lg:h-[80dvh]"}>{viewer}</div>
          </Modal>
        )
          : showComments && post ? details
            : <Modal isOpen onClose={closeView} title="Post">{post ? (
              <div className="p-5"><Link className={primaryButton} to={postUrl(id)} onClick={dismissLogin}>View post</Link></div>
            ) : message}</Modal>}
        {login}
      </>
    );
  }

  if (viewer) return (
    <>
      <main className="min-h-0 lg:h-dvh">{viewer}</main>
      {login}
    </>
  );

  return (
    <div className="min-h-dvh bg-[#f0f2f5] text-gray-900 dark:bg-[#18191a] dark:text-gray-100">
      {userId ? (
        <div className="h-[108px] md:h-14"><SocialHeader /></div>
      ) : (
        <header className="flex min-h-14 items-center justify-between gap-4 border-b border-gray-200 bg-white px-4 sm:px-8 dark:border-gray-800 dark:bg-[#242526]">
          <Link to="/" className="inline-flex items-center gap-2 font-bold"><img src={logo} alt="" className="size-8 object-contain" /> Heshel</Link>
          <button type="button" onClick={requestLogin} className={primaryButton}>Log in</button>
        </header>
      )}
      <main className="mx-auto max-w-[744px] px-3 pb-10 pt-4 sm:px-5 sm:pt-6">
        {userId && (
          <Link
            to="/"
            onClick={(event) => {
              if (location.state?.openedFromFeed !== true || event.button !== 0 ||
                event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
              event.preventDefault();
              void navigate(-1);
            }}
            className="mb-4 inline-flex items-center gap-2 text-sm font-semibold hover:text-[#e02f21]"
          >
            <ArrowLeft size={16} /> Back to feed
          </Link>
        )}
        {post ? (
          <>
            {(userId || showComments) && (
              <PostCard
                key={post.id}
                post={post}
                onRequireAuth={requestLogin}
                onUpdatePost={(updated: Post) => {
                  queryClient.setQueryData<Post>(queryKey, updated);
                  broadcastUpdate(updated);
                  if (updated.status === "PENDING_APPROVAL") void query.refetch();
                }}
                onDeletePost={() => void navigate("/", { replace: true })}
              />
            )}
            {showComments ? details : (
              <div className={`rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-[#242526] ${userId ? "mt-3" : ""}`}>
                {details}
              </div>
            )}
          </>
        ) : message}
      </main>
      {login}
    </div>
  );
}
