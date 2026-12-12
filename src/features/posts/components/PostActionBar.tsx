import CommentIcon from "../../../components/ui/icons/CommentIcon";
import ShareIcon from "../../../components/ui/icons/ShareIcon";
import { postReactions } from "../model/post-reactions";
import { canSharePost } from "../model/post-policy";
import { usePostReaction } from "../model/usePostReaction";
import type { Post } from "../types/post.types";
import PostReactionButton from "./PostReactionButton";

interface PostActionBarProps {
  post: Post & { shareCount?: number };
  commentCount?: number;
  commentDisabled?: boolean;
  onComment?: () => void;
  onShare?: () => void;
  onRequireAuth?: () => void;
}

const actionClass = "inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-sm tabular-nums transition hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-transparent dark:hover:bg-[#3a3b3c]";

export default function PostActionBar({
  post,
  commentCount = post.commentCount ?? 0,
  commentDisabled = Boolean(post.isCommentDisabled),
  onComment,
  onShare,
  onRequireAuth,
}: PostActionBarProps) {
  const { summary, react } = usePostReaction(post, onRequireAuth);
  const shareCount = post.repostCount ?? post.shareCount ?? 0;
  const canShare = canSharePost(post);
  const sortedCounts = [...summary.counts].sort((left, right) => right.count - left.count);
  const breakdown = sortedCounts.map(({ type, count }) => `${postReactions[type].label} ${count.toLocaleString()}`).join(", ");
  return (
    <div className="flex min-h-12 items-center justify-between gap-1.5 border-t border-gray-100 px-2 py-1 text-gray-600 dark:border-gray-800 dark:text-gray-300">
      <div className="flex min-w-0 flex-wrap items-center gap-0.5 sm:gap-1.5">
        <PostReactionButton summary={summary} onReact={react} />
        {onComment && (
          <button
            type="button"
            onClick={onComment}
            disabled={commentDisabled && commentCount === 0}
            aria-label={`Comments, ${commentCount}`}
            title={commentDisabled ? "Commenting is off" : "Comments"}
            className={actionClass}
          >
            <CommentIcon size={20} />
            <span>{commentCount.toLocaleString()}</span>
          </button>
        )}
        {onShare && canShare && (
          <button
            type="button"
            onClick={onShare}
            aria-label={`Share post, ${shareCount} shares`}
            title="Share"
            className={actionClass}
          >
            <ShareIcon size={20} />
            <span>{shareCount.toLocaleString()}</span>
          </button>
        )}
      </div>
      {sortedCounts.length > 0 && (
        <div role="img" aria-label={breakdown} title={breakdown} className="flex shrink-0 -space-x-1 pr-1">
          {sortedCounts.slice(0, 3).map(({ type }) => (
            <span key={type} aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-white text-sm leading-none dark:bg-[#242526]">
              {postReactions[type].emoji}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
