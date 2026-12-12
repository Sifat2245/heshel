import { User } from "../../auth/types/auth.types";
import type { Poll } from "../../community/model/community-domain";

import type { PostAudience } from "../model/post-policy";
export type { PostAudience };

export type PostType = "CASUAL" | "RECIPE" | "POLL" | "REPOST";

export type PostReaction = "LIKE" | "LOVE" | "HAHA" | "WOW" | "SAD" | "ANGRY";

export interface PostReactionSummary {
  myReaction: PostReaction | null;
  total: number;
  counts: { type: PostReaction; count: number }[];
}

export interface CommentMediaReference {
  provider: "GIPHY" | "KLIPY";
  id: string;
}

export interface CommentReply {
  id: string;
  postId: string;
  userId?: string;
  authorId?: string;
  user?: User;
  author?: User;
  content: string;
  imageUrl?: string | null;
  media?: CommentMediaReference | null;
  mentionedUsers?: Pick<User, "id" | "name" | "image">[];
  likeCount?: number;
  hasLiked?: boolean;
  isPosting?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface Comment {
  id: string;
  postId: string;
  userId?: string;
  authorId?: string;
  user?: User;
  author?: User;
  content: string;
  imageUrl?: string | null;
  media?: CommentMediaReference | null;
  mentionedUsers?: Pick<User, "id" | "name" | "image">[];
  parentId?: string | null;
  replies?: CommentReply[];
  likeCount?: number;
  hasLiked?: boolean;
  isPosting?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface CommentPage {
  nodes: Comment[];
  focusedThread?: Comment | null;
  endCursor?: string | null;
}

export interface Like {
  id: string;
  postId: string;
  userId: string;
}

export interface Post {
  description: string;
  originalPost: Post;
  id: string;
  authorId: string;
  authorGroupRole?: string | null;
  author?: User;
  audience?: PostAudience;
  groupId?: string | null;
  groupFeaturedAt?: string | null;
  postType: PostType;
  status?: string;
  poll?: Poll;
  title?: string;
  content: string;
  image?: string | null;
  images?: string[];
  cuisine?: string | null;
  cookingTime?: number | null;
  servings?: number | null;
  ingredients?: string[];
  instructions?: string[];
  tags?: string[];
  likesCount?: number;
  commentsCount?: number;
  sharesCount?: number;
  likeCount?: number;
  commentCount?: number;
  repostCount?: number;
  hasLiked?: boolean;
  reactionSummary?: PostReactionSummary | null;
  likes?: Like[];
  comments?: Comment[];
  commentPage?: CommentPage | null;
  isLiked?: boolean;
  isCommentDisabled?: boolean;
  caption?: string | null;
  mentionedUsers?: { id: string; name: string; username?: string | null }[];
  taggedUsers?: { id: string; name: string; username?: string | null }[];
  deletedAt?: string | null;
  daysRemaining?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface CreatePostPayload {
  poll?: {
    question: string;
    options: string[];
    multiple: boolean;
    expiresAt?: string;
  };
  title?: string;
  content?: string;
  caption?: string;
  mentionedUserIds?: string[];
  taggedUserIds?: string[];
  postType: PostType | string;
  image?: string | null;
  images?: string[];
  cuisine?: string | null;
  cookingTime?: number | null;
  preparationTime?: number | null;
  servings?: number | null;
  ingredients?: any;
  instructions?: any;
  tags?: string[];
  audience?: PostAudience;
  groupId?: string | null;
}

export interface PostFilterParams {
  type?: string;
  filter?: string;
  cuisine?: string;
  tag?: string;
  maxTime?: string | number;
  search?: string;
  authorId?: string;
  groupId?: string;
  limit?: string | number;
}
