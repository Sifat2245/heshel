import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ArrowUpRight, Play, ChevronLeft, ChevronRight } from "lucide-react";
import { PostSkeleton, SkeletonGroup } from "../../../components/ui/Skeleton";
import PostActionBar from "../../posts/components/PostActionBar";
import PostCaption from "../../posts/components/PostCaption";
import PostIdentity from "../../posts/components/PostIdentity";
import { usePostPreview } from "../../posts/hooks/usePostPreview";
import { postViewLink } from "../../posts/model/post-location";
import { isPostVideo, postMedia } from "../../posts/model/post-media";
import type { Post } from "../../posts/types/post.types";

interface GroupFeaturedPostsProps {
  posts: Post[];
  loading: boolean;
  onRetry?: () => void;
  onViewAll: () => void;
  onRequireAuth: () => void;
}

function FeaturedPostPreview({
  post, onRequireAuth,
}: { post: Post; onRequireAuth: () => void }) {
  const location = useLocation();
  const rememberPost = usePostPreview();
  const navigate = useNavigate();
  const commentsLink = postViewLink(location, post.id, "comments");
  const preview = post.postType === "REPOST" ? post.originalPost : post;
  const captionPost = post.caption || post.taggedUsers?.length ? post : preview;
  const attachment = preview && postMedia(preview)[0];
  const video = Boolean(attachment && isPostVideo(attachment));
  const title = preview?.poll?.question || preview?.title;

  return (
    <article className="flex h-full min-w-0 flex-col rounded-xl border border-gray-200 bg-white shadow-xs dark:border-gray-700 dark:bg-[#242526]">
      <div className="flex items-start gap-1 p-3">
        <PostIdentity post={post} showGroupIdentity={false} />
        <Link
          {...commentsLink}
          onClick={() => rememberPost(post)}
          aria-label="View featured post"
          title="View featured post"
          className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
        >
          <ArrowUpRight size={17} />
        </Link>
      </div>
      <div className="flex flex-1 flex-col">
        <div className="max-h-40 space-y-1 overflow-hidden px-3 pb-3">
          {title && <p className="line-clamp-2 break-words font-semibold">{title}</p>}
          <PostCaption
            caption={captionPost?.caption}
            mentionedUsers={captionPost?.mentionedUsers}
            taggedUsers={captionPost?.taggedUsers}
            className={`${attachment ? "line-clamp-2" : "line-clamp-5"} break-words whitespace-pre-line text-sm leading-relaxed`}
          />
        </div>
        {attachment && (
          <Link {...postViewLink(location, preview.id, { mediaIndex: 0 })} onClick={() => rememberPost(preview)} aria-label={video ? "View post video" : "View post photo"} className="relative mt-auto block h-40 w-full overflow-hidden bg-gray-100 dark:bg-black/20">
            {video ? (
              <>
                <video src={attachment} preload="metadata" muted playsInline aria-hidden="true" className="size-full object-cover" />
                <Play size={30} className="absolute inset-0 m-auto rounded-full bg-black/65 p-1.5 text-white" aria-hidden="true" />
              </>
            ) : <img src={attachment} alt="" loading="lazy" className="size-full object-cover" />}
          </Link>
        )}
      </div>
      <PostActionBar post={post} onComment={() => {
        rememberPost(post);
        const { to, ...options } = commentsLink;
        void navigate(to, options);
      }} onRequireAuth={onRequireAuth} />
    </article>
  );
}

export default function GroupFeaturedPosts({
  posts, loading, onRetry, onViewAll, onRequireAuth,
}: GroupFeaturedPostsProps) {
  const headingId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [canScrollBack, setCanScrollBack] = useState(false);
  const [canScrollForward, setCanScrollForward] = useState(false);
  const firstPostId = posts[0]?.id;

  useLayoutEffect(() => {
    listRef.current?.scrollTo({ left: 0, behavior: "instant" });
  }, [firstPostId]);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const update = () => {
      setCanScrollBack(list.scrollLeft > 1);
      setCanScrollForward(list.scrollWidth - list.clientWidth - list.scrollLeft > 1);
    };
    update();
    list.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(list);
    return () => {
      list.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [firstPostId, posts.length]);

  const scroll = (direction: number) => {
    const list = listRef.current;
    const first = list?.firstElementChild;
    if (!list || !first) return;
    const step = first.getBoundingClientRect().width + (parseFloat(getComputedStyle(list).columnGap) || 0);
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollBy({ left: direction * step, behavior: instant ? "instant" : "smooth" });
  };

  if (!loading && !posts.length && !onRetry) return null;

  return (
    <section aria-labelledby={headingId} className="@container space-y-3 border-y border-gray-100 bg-white p-3.5 dark:border-gray-800 dark:bg-[#242526] sm:rounded-2xl sm:border-x sm:p-4 sm:shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="text-lg font-bold">Featured</h2>
        {posts.length > 0 && (
          <button type="button" onClick={onViewAll} className="cursor-pointer rounded-lg px-2 py-1 text-sm font-semibold text-[#e02f21] hover:bg-red-50 dark:hover:bg-red-950/40">
            See all featured posts
          </button>
        )}
      </div>
      {loading && !posts.length ? (
        <SkeletonGroup label="Loading featured posts" className="grid grid-cols-1 gap-3 @md:grid-cols-2">
          <PostSkeleton compact />
          <div className="hidden @md:block"><PostSkeleton compact /></div>
        </SkeletonGroup>
      ) : !posts.length ? (
        <button type="button" onClick={onRetry} className="cursor-pointer text-sm font-semibold text-[#e02f21] hover:underline">
          Could not load featured posts. Retry
        </button>
      ) : (
        <div className="relative">
          <div ref={listRef} className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1">
            {posts.map((post) => (
              <div key={post.id} className={`min-w-0 shrink-0 snap-start ${posts.length === 1 ? "basis-full" : "basis-[85%] @md:basis-[47%]"}`}>
                <FeaturedPostPreview post={post} onRequireAuth={onRequireAuth} />
              </div>
            ))}
          </div>
          {canScrollBack && (
            <button type="button" aria-label="Previous featured post" onClick={() => scroll(-1)} className="absolute top-1/2 -left-2 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-md hover:bg-gray-100 dark:border-gray-700 dark:bg-[#3a3b3c] dark:text-white dark:hover:bg-gray-700">
              <ChevronLeft size={21} />
            </button>
          )}
          {canScrollForward && (
            <button type="button" aria-label="Next featured post" onClick={() => scroll(1)} className="absolute top-1/2 -right-2 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-md hover:bg-gray-100 dark:border-gray-700 dark:bg-[#3a3b3c] dark:text-white dark:hover:bg-gray-700">
              <ChevronRight size={21} />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
