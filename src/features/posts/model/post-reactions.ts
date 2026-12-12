import type { Post, PostReaction, PostReactionSummary } from "../types/post.types";

export const postReactions = {
  LIKE: { label: "Like", emoji: "👍", textColor: "text-sky-700 dark:text-sky-400" },
  LOVE: { label: "Love", emoji: "❤️", textColor: "text-rose-600 dark:text-rose-400" },
  HAHA: { label: "Haha", emoji: "😆", textColor: "text-amber-700 dark:text-amber-400" },
  WOW: { label: "Wow", emoji: "😮", textColor: "text-amber-700 dark:text-amber-400" },
  SAD: { label: "Sad", emoji: "😢", textColor: "text-amber-700 dark:text-amber-400" },
  ANGRY: { label: "Angry", emoji: "😠", textColor: "text-orange-700 dark:text-orange-400" },
} satisfies Record<PostReaction, { label: string; emoji: string; textColor: string }>;

export const reactionTypes = Object.keys(postReactions) as PostReaction[];

export function readPostReactions(post: Pick<Post, "reactionSummary" | "likeCount" | "hasLiked">): PostReactionSummary {
  const total = post.likeCount ?? 0;
  return post.reactionSummary ?? {
    myReaction: post.hasLiked ? "LIKE" : null,
    total,
    counts: total > 0 ? [{ type: "LIKE", count: total }] : [],
  };
}

export function changePostReaction(summary: PostReactionSummary, reaction: PostReaction | null): PostReactionSummary {
  if (summary.myReaction === reaction) return summary;
  const counts = new Map(summary.counts.map(({ type, count }) => [type, count]));
  if (summary.myReaction) counts.set(summary.myReaction, (counts.get(summary.myReaction) ?? 0) - 1);
  if (reaction) counts.set(reaction, (counts.get(reaction) ?? 0) + 1);
  const nextCounts = [...counts].filter(([, count]) => count > 0).map(([type, count]) => ({ type, count }));
  return {
    myReaction: reaction,
    total: nextCounts.reduce((total, { count }) => total + count, 0),
    counts: nextCounts,
  };
}
