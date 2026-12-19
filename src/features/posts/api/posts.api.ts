import apiClient from "../../../lib/api-client";
import { apolloClient } from "../../../lib/graphql/client";
import {
  FEED_QUERY,
  POST_QUERY,
  POST_COMMENTS_QUERY,
  POLL_VOTERS_QUERY,
  TRASH_QUERY,
} from "../../../lib/graphql/queries";
import {
  CREATE_POST_MUTATION,
  UPDATE_POST_MUTATION,
  REPOST_MUTATION,
  SET_POST_REACTION_MUTATION,
  TOGGLE_COMMENT_LIKE_MUTATION,
  TOGGLE_COMMENTS_DISABLED_MUTATION,
  CREATE_COMMENT_MUTATION,
  UPDATE_COMMENT_MUTATION,
  DELETE_COMMENT_MUTATION,
  VOTE_POLL_MUTATION,
  TOGGLE_POLL_STATUS_MUTATION,
  UPDATE_POLL_MUTATION,
  DELETE_POLL_MUTATION,
  DELETE_POST_MUTATION,
  RESTORE_POST_MUTATION,
  PERMANENT_DELETE_POST_MUTATION,
  EMPTY_TRASH_MUTATION,
} from "../../../lib/mutations/post.mutations";
import {
  HIDE_POST_MUTATION,
  UNHIDE_POST_MUTATION,
} from "../../../lib/mutations/feed.mutations";
import type { Post, Comment, CommentMediaReference, CommentPage, CreatePostPayload, PostFilterParams, PostReaction, PostReactionSummary } from "../types/post.types";
import { changePostReaction, readPostReactions } from "../model/post-reactions";
import {
  localPost,
  readSocial,
  shareLocalPost,
  socialId,
  socialScope,
  updateSocial,
} from "../../community/model/social-store";
import {
  type Person,
  type Poll,
  validatePoll,
} from "../../community/model/community-domain";

import { isDemoMode, readDemo } from "../../../lib/demo/demo-store";
import friendsApi from "../../friends/api/friends.api";

export type TrashedPost = Pick<Post, "id" | "groupId" | "postType" | "status" | "title" | "caption" |
  "image" | "images" | "deletedAt" | "daysRemaining">;

interface PostConnection {
  edges: { node: Post }[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}
import {
  postForViewer,
  canSharePost,
  matchesPost,
  postAudience,
  uniqueRecent,
  uniquePreservingOrder,
} from "../model/post-policy";

async function visiblePosts(
  posts: any[],
  actorId?: string,
  token?: string | null,
) {
  let friendIds: string[] = [];
  if (isDemoMode()) friendIds = readDemo().friends;
  else if (
    actorId &&
    posts.some(
      (post) => postAudience(post) === "FRIENDS" && post.authorId !== actorId,
    )
  ) {
    try {
      friendIds = (await friendsApi.getAllFriends(token)).map(
        (person) => person.id,
      );
    } catch {
      /* Restricted posts remain hidden. */
    }
  }
  const viewer = { id: actorId, friendIds };
  return posts.map((post) => postForViewer(post, viewer)).filter(Boolean);
}

function localPosts(params: PostFilterParams, actorId?: string) {
  const demo = isDemoMode() ? readDemo() : null;
  return readSocial(socialScope(actorId))
    .posts.map((post) => localPost(post.id, actorId))
    .filter(
      (post) =>
        matchesPost(post, params) &&
        (params.filter !== "FOLLOWING" ||
          post.authorId === actorId ||
          demo?.following.includes(post.authorId)),
    );
}

export class UnavailablePostError extends Error {}

export const postsApi = {
  getGroupPostPage: async (
    groupId: string,
    params: { featured?: boolean; search?: string; sort?: "NEWEST" | "MOST_LIKED"; type?: string; authorId?: string },
    after: string | null,
    token?: string | null,
    signal?: AbortSignal,
  ) => {
    const { data } = await apolloClient.query<{ feed: PostConnection }>({
      query: FEED_QUERY,
      variables: {
        first: 12, after, groupId, groupFeatured: params.featured, groupSort: params.sort,
        search: params.search || undefined, type: params.type, authorId: params.authorId,
      },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: {
        ...(signal ? { queryDeduplication: false, fetchOptions: { signal } } : {}),
        ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
      },
    });
    if (!data?.feed) throw new Error("Could not load group posts.");
    return {
      posts: data.feed.edges.map(({ node }: { node: Post }) => node),
      cursor: data.feed.pageInfo.hasNextPage ? data.feed.pageInfo.endCursor as string : null,
    };
  },

  getPosts: async (
    params: PostFilterParams = {},
    token: string | null = null,
    actorId?: string,
  ): Promise<Post[]> => {
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 50));
    try {
      const { data } = await apolloClient.query<{ feed: PostConnection }>({
        query: FEED_QUERY,
        variables: {
          first: limit,
          type: params.type,
          cuisine: params.cuisine,
          maxTime: Number(params.maxTime) || undefined,
          tag: params.tag || undefined,
          search: params.search,
          authorId: params.authorId,
          groupId: params.groupId,
          filter: params.filter,
        },
        fetchPolicy: "no-cache",
      });
      const remote = (data?.feed?.edges || []).map((e: any) => e.node);
      const posts = uniqueRecent([
        ...remote,
        ...localPosts(params, actorId),
      ]).filter((post) => matchesPost(post, params));
      return (await visiblePosts(posts, actorId, token)).slice(0, limit);
    } catch {
      // Fall back to local posts if network fails
      return (await visiblePosts(localPosts(params, actorId), actorId, token)).slice(0, limit);
    }
  },

  getFeedPage: async (
    params: PostFilterParams,
    token: string | null,
    actorId: string,
    cursor?: any,
    signal?: AbortSignal,
  ) => {
    // Relay cursor pagination: cursor is either the endCursor string or null
    const afterCursor = typeof cursor === "string" ? cursor : cursor?.endCursor || null;

    try {
      const { data } = await apolloClient.query<{ feed: PostConnection }>({
        query: FEED_QUERY,
        variables: {
          first: 12,
          after: afterCursor,
          type: params.type || undefined,
          cuisine: params.cuisine || undefined,
          maxTime: Number(params.maxTime) || undefined,
          tag: params.tag || undefined,
          search: params.search || undefined,
          authorId: params.authorId || undefined,
          groupId: params.groupId || undefined,
          filter: params.filter || undefined,
        },
        fetchPolicy: "no-cache",
        errorPolicy: "none",
        context: {
          // A new feed read must have its own transport when the previous read is cancelled.
          ...(signal ? { queryDeduplication: false, fetchOptions: { signal } } : {}),
          ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
        },
      });

      const feed = data?.feed;
      if (!feed) throw new Error("The server did not return a feed.");
      const remotePostsList = (feed.edges || []).map((e: any) => e.node);
      const visibleRemote = await visiblePosts(remotePostsList, actorId, token);

      const devicePosts = afterCursor
        ? []
        : await visiblePosts(localPosts(params, actorId), actorId, token);

      const combined = uniquePreservingOrder([...devicePosts, ...visibleRemote]).filter((p) =>
        matchesPost(p, params)
      );

      const pageInfo = feed.pageInfo;
      const nextCursor = pageInfo?.hasNextPage ? pageInfo.endCursor : null;

      return {
        posts: combined,
        cursor: nextCursor,
      };
    } catch (err) {
      if (signal?.aborted) throw err;
      const posts = afterCursor ? [] : await visiblePosts(localPosts(params, actorId), actorId, token);
      if (posts.length || isDemoMode()) return { posts, cursor: null };
      throw err;
    }
  },

  getPostById: async (
    postId: string,
    token: string | null = null,
    actorId?: string,
    { focusCommentId, signal, includeComments = false }: {
      focusCommentId?: string | null;
      signal?: AbortSignal;
      includeComments?: boolean;
    } = {},
  ): Promise<Post> => {
    const local = localPost(postId, actorId);
    if (local) {
      const [visible] = await visiblePosts([local], actorId, token);
      if (!visible)
        throw new UnavailablePostError("This post is not available to this audience.");
      return visible;
    }
    if (postId.startsWith("local-post-"))
      throw new UnavailablePostError("This post is no longer available.");

    const { data } = await apolloClient.query<{ post: Post | null; postComments?: CommentPage }>({
      query: POST_QUERY,
      variables: { id: postId, focusCommentId, includeComments },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: {
        ...(signal ? { queryDeduplication: false, fetchOptions: { signal } } : {}),
        ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
      },
    });

    if (!data?.post) throw new UnavailablePostError("This post is no longer available.");
    const [visible] = await visiblePosts([data.post], actorId, token);
    if (!visible)
      throw new UnavailablePostError("This post is not available to this audience.");
    return data.postComments ? { ...visible, commentPage: data.postComments } : visible;
  },

  getPostComments: async (
    postId: string,
    actorId?: string,
    after?: string,
    focusCommentId?: string | null,
    signal?: AbortSignal,
    token?: string | null,
  ): Promise<CommentPage> => {
    const local = localPost(postId, actorId);
    if (local) {
      await postsApi.getPostById(postId, token, actorId);
      const comments: CommentPage["nodes"] = local.comments || [];
      return {
        nodes: comments.filter((comment) => !comment.parentId).map((comment) => ({
          ...comment,
          replies: [...(comment.replies || []), ...comments.filter((reply) => reply.parentId === comment.id)],
        })),
      };
    }

    const { data } = await apolloClient.query<{ postComments: CommentPage }>({
      query: POST_COMMENTS_QUERY,
      variables: { postId, after, focusCommentId },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: {
        // A reopened modal must not share the previous modal's aborted transport.
        ...(signal ? { queryDeduplication: false, fetchOptions: { signal } } : {}),
        ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
      },
    });
    if (!data?.postComments) throw new Error("Could not load comments.");
    return data.postComments;
  },

  createPost: async (
    postData: CreatePostPayload,
    _token: string | null = null,
    _context?: { user: Person; group?: any },
  ) => {
    let pollInput = undefined;
    if (postData.postType === "POLL" || postData.poll) {
      const error = validatePoll(
        postData.poll?.question || "",
        postData.poll?.options || [],
      );
      if (error) throw new Error(error);
      pollInput = {
        question: postData.poll!.question.trim(),
        options: postData.poll!.options.map((o) => o.trim()).filter(Boolean),
        multiple: Boolean(postData.poll!.multiple),
        expiresAt: postData.poll!.expiresAt || null,
      };
    }

    const normalizedInstructions = Array.isArray(postData.instructions)
      ? postData.instructions
          .filter(
            (step: any) =>
              step &&
              (typeof step === "string"
                ? step.trim()
                : step.title?.trim() || step.details?.trim()),
          )
          .map((step: any) =>
            typeof step === "string" ? step : JSON.stringify(step),
          )
      : [];

    const normalizedIngredients = Array.isArray(postData.ingredients)
      ? postData.ingredients
          .filter(
            (item: any) =>
              item && (typeof item === "string" ? item.trim() : true),
          )
          .map((item: any) =>
            typeof item === "string"
              ? item
              : item.text || item.name || JSON.stringify(item),
          )
      : [];

    const { data } = await apolloClient.mutate<{ createPost: Post }>({
      mutation: CREATE_POST_MUTATION,
      variables: {
        input: {
          postType: postData.postType,
          audience: postData.audience || "PUBLIC",
          caption: postData.caption || postData.content || null,
          mentionedUserIds: postData.mentionedUserIds,
          taggedUserIds: postData.taggedUserIds,
          title: postData.title || null,
          image: postData.image || null,
          images: postData.images || [],
          ingredients: normalizedIngredients,
          instructions: normalizedInstructions,
          preparationTime: postData.preparationTime || postData.cookingTime || null,
          servings: postData.servings || null,
          cuisine: postData.cuisine || null,
          categories: postData.tags || [],
          groupId: postData.groupId || null,
          poll: pollInput,
        },
      },
    });

    return data?.createPost;
  },

  getPollVoters: async (pollId: string): Promise<Person[]> => {
    const { data } = await apolloClient.query<{ pollVoters: Person[] }>({
      query: POLL_VOTERS_QUERY,
      variables: { pollId },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
    });
    return data.pollVoters;
  },

  votePoll: async (pollId: string, optionId: string) => {
    const { data } = await apolloClient.mutate<{ votePoll: Poll }>({
      mutation: VOTE_POLL_MUTATION,
      variables: { pollId, optionId },
    });
    return data?.votePoll;
  },

  togglePollStatus: async (pollId: string) => {
    const { data } = await apolloClient.mutate<{ togglePollStatus: Poll }>({
      mutation: TOGGLE_POLL_STATUS_MUTATION,
      variables: { pollId },
    });
    return data?.togglePollStatus;
  },

  updatePoll: async (id: string, input: any) => {
    const { data } = await apolloClient.mutate<{ updatePoll: Poll }>({
      mutation: UPDATE_POLL_MUTATION,
      variables: { id, input },
    });
    return data?.updatePoll;
  },

  deletePoll: async (id: string) => {
    const { data } = await apolloClient.mutate<{ deletePoll: boolean }>({
      mutation: DELETE_POLL_MUTATION,
      variables: { id },
    });
    return data?.deletePoll;
  },

  setPostReaction: async (
    postId: string,
    reaction: PostReaction | null,
    token: string | null = null,
    actorId?: string,
  ): Promise<PostReactionSummary> => {
    if (postId.startsWith("local-post-")) {
      await postsApi.getPostById(postId, token, actorId);
      let result: PostReactionSummary | undefined;
      updateSocial(socialScope(actorId), (state) => {
        const post = state.posts.find((p) => p.id === postId);
        if (!post) throw new Error("Post no longer available.");
        result = changePostReaction(readPostReactions(post), reaction);
        post.reactionSummary = result;
        post.hasLiked = Boolean(result.myReaction);
        post.likeCount = result.total;
      });
      if (!result) throw new Error("Could not save the reaction.");
      return result;
    }

    const { data } = await apolloClient.mutate<{ setPostReaction: PostReactionSummary }>({
      mutation: SET_POST_REACTION_MUTATION,
      variables: { postId, reaction },
      errorPolicy: "none",
      context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
    });
    if (!data?.setPostReaction) throw new Error("Could not save the reaction.");
    return data.setPostReaction;
  },

  addComment: async (
    postId: string,
    content: string,
    parentId?: string | null,
    token: string | null = null,
    actor?: Person,
    mentionedUserIds: string[] = [],
    imageUrl?: string,
    media?: CommentMediaReference,
  ) => {
    if (postId.startsWith("local-post-")) {
      if (!actor?.id) throw new Error("Sign in to comment.");
      await postsApi.getPostById(postId, token, actor.id);
      const comment = {
        id: socialId(),
        postId,
        content,
        imageUrl,
        media,
        parentId: parentId || null,
        mentionedUserIds,
        authorId: actor.id,
        author: actor,
        createdAt: new Date().toISOString(),
      };
      updateSocial(socialScope(actor.id), (state) => {
        const post = state.posts.find((p) => p.id === postId);
        if (!post) throw new Error("Post no longer available.");
        post.comments.push(comment);
        post.commentCount = post.comments.length;
      });
      return { success: true, data: comment };
    }

    const { data } = await apolloClient.mutate<{ createComment: Comment }>({
      mutation: CREATE_COMMENT_MUTATION,
      errorPolicy: "none",
      context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
      variables: {
        postId,
        content,
        imageUrl,
        media,
        parentId: parentId || undefined,
        mentionedUserIds: mentionedUserIds.length > 0 ? mentionedUserIds : undefined,
      },
    });

    if (!data?.createComment) throw new Error("Could not send your comment.");
    return { success: true, data: data?.createComment };
  },

  updateComment: async (id: string, content: string) => {
    const { data } = await apolloClient.mutate<{ updateComment: Comment }>({
      mutation: UPDATE_COMMENT_MUTATION,
      variables: { id, content },
    });
    return { success: true, data: data?.updateComment };
  },

  deleteComment: async (id: string) => {
    const { data } = await apolloClient.mutate<{ deleteComment: boolean }>({
      mutation: DELETE_COMMENT_MUTATION,
      variables: { id },
    });
    return { success: true, data: data?.deleteComment };
  },

  toggleCommentLike: async (commentId: string) => {
    const { data } = await apolloClient.mutate<{ toggleCommentLike: { liked: boolean; likeCount: number } }>({
      mutation: TOGGLE_COMMENT_LIKE_MUTATION,
      variables: { commentId },
    });
    return { success: true, data: data?.toggleCommentLike };
  },

  toggleCommentsDisabled: async (postId: string) => {
    const { data } = await apolloClient.mutate<{ toggleCommentsDisabled: Pick<Post, "id" | "isCommentDisabled"> }>({
      mutation: TOGGLE_COMMENTS_DISABLED_MUTATION,
      variables: { postId },
    });
    return { success: true, data: data?.toggleCommentsDisabled };
  },

  sharePost: async (
    postId: string,
    caption = "",
    audience: "PUBLIC" | "FRIENDS" | "ONLY_ME" = "PUBLIC",
    _token: string | null = null,
    actor?: Person,
  ) => {
    const post = await postsApi.getPostById(postId, _token, actor?.id);
    if (!canSharePost(post))
      throw new Error(
        "This post's audience does not allow sharing to a public feed.",
      );
    if (postId.startsWith("local-post-"))
      return shareLocalPost(post, actor, caption, audience);

    const { data } = await apolloClient.mutate<{ repostPost: Post }>({
      mutation: REPOST_MUTATION,
      variables: { originalPostId: postId, caption, audience },
    });

    return { success: true, data: data?.repostPost };
  },

  deletePost: async (
    postId: string,
    _token: string | null = null,
    actorId?: string,
  ) => {
    if (postId.startsWith("local-post-")) {
      updateSocial(socialScope(actorId), (state) => {
        const post = state.posts.find((p) => p.id === postId);
        if (!post || post.authorId !== actorId)
          throw new Error("Only the author can delete this post.");
        state.posts = state.posts.filter((p) => p.id !== postId);
      });
      return { success: true, data: { id: postId } };
    }

    const { data } = await apolloClient.mutate<{ deletePost: { success: boolean; id: string } }>({
      mutation: DELETE_POST_MUTATION,
      variables: { postId },
    });

    if (!data?.deletePost?.success) throw new Error("Couldn’t confirm the post was moved to trash.");
    return { success: true, data: data.deletePost };
  },

  updatePost: async (
    postId: string,
    data: {
      reviewToken?: string;
      caption?: string;
      mentionedUserIds?: string[];
      taggedUserIds?: string[];
      title?: string;
      audience?: "PUBLIC" | "FRIENDS" | "ONLY_ME";
      image?: string | null;
      images?: string[];
      ingredients?: string[];
      instructions?: any;
      preparationTime?: number;
      servings?: number;
      cuisine?: string;
      poll?: any;
    },
    _token: string | null = null,
    actorId?: string,
  ) => {
    if (postId.startsWith("local-post-")) {
      updateSocial(socialScope(actorId), (state) => {
        const post = state.posts.find((p) => p.id === postId);
        if (!post || post.authorId !== actorId)
          throw new Error("Only the author can edit this post.");
        Object.assign(post, data);
      });
      return { success: true, data: localPost(postId, actorId) };
    }

    const res = await apolloClient.mutate<{ updatePost: Post }>({
      mutation: UPDATE_POST_MUTATION,
      variables: { id: postId, input: {
        ...data,
        instructions: Array.isArray(data.instructions)
          ? data.instructions.map((step) => typeof step === "string" ? step : JSON.stringify(step))
          : data.instructions,
      } },
    });

    return { success: true, data: res.data?.updatePost };
  },

  // Binary multipart upload remains infrastructure HTTP stream
  uploadImage: async (
    file: File,
    token: string | null = null,
    folder?: string,
  ): Promise<any> => {
    const formData = new FormData();
    formData.append("image", file);
    formData.append("postPhoto", "true");
    if (folder) formData.append("folder", folder);
    return apiClient.upload("/api/upload/image", formData, { token });
  },

  getTrashPage: async (accountId: string, after: string | null, signal?: AbortSignal) => {
    type TrashConnection = Omit<PostConnection, "edges"> & {
      edges: { node: TrashedPost }[];
      totalCount: number;
    };
    const { data } = await apolloClient.query<{ trash: TrashConnection }>({
      query: TRASH_QUERY,
      variables: { accountId, first: 20, after },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: { queryDeduplication: false, fetchOptions: { signal } },
    });
    if (!data?.trash) throw new Error("Couldn’t load your trash.");
    return {
      posts: data.trash.edges.map(({ node }) => node),
      cursor: data.trash.pageInfo.hasNextPage ? data.trash.pageInfo.endCursor : null,
      totalCount: data.trash.totalCount,
    };
  },

  restorePost: async (postId: string, accountId: string) => {
    const { data } = await apolloClient.mutate<{ restorePost: { id: string } }>({
      mutation: RESTORE_POST_MUTATION,
      variables: { postId, accountId },
      fetchPolicy: "no-cache",
    });
    if (data?.restorePost?.id !== postId) throw new Error("Couldn’t confirm the restore.");
  },

  permanentDeletePost: async (postId: string, accountId: string) => {
    const { data } = await apolloClient.mutate<{ permanentDeletePost: { success: boolean; id: string } }>({
      mutation: PERMANENT_DELETE_POST_MUTATION,
      variables: { postId, accountId },
      fetchPolicy: "no-cache",
    });
    if (!data?.permanentDeletePost?.success) throw new Error("Couldn’t confirm deletion.");
  },

  emptyTrash: async (accountId: string) => {
    const { data } = await apolloClient.mutate<{ emptyTrash: boolean }>({
      mutation: EMPTY_TRASH_MUTATION,
      variables: { accountId },
    });
    if (!data?.emptyTrash) throw new Error("Couldn’t confirm the trash was emptied.");
  },

  hidePost: async (postId: string) => {
    const { data } = await apolloClient.mutate<{ hidePost: boolean }>({
      mutation: HIDE_POST_MUTATION,
      variables: { postId },
    });
    return Boolean(data?.hidePost);
  },

  unhidePost: async (postId: string) => {
    const { data } = await apolloClient.mutate<{ unhidePost: boolean }>({
      mutation: UNHIDE_POST_MUTATION,
      variables: { postId },
    });
    return Boolean(data?.unhidePost);
  },
};

export default postsApi;
