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
  TOGGLE_LIKE_MUTATION,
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
import { optimizeImageForUpload } from "../../../lib/media-preferences";
import { Post, CommentPage, CreatePostPayload, PostFilterParams } from "../types/post.types";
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
  validatePoll,
} from "../../community/model/community-domain";

import { isDemoMode, readDemo } from "../../../lib/demo/demo-store";
import friendsApi from "../../friends/api/friends.api";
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

export const postsApi = {
  getGroupPostPage: async (
    groupId: string,
    params: { featured?: boolean; search?: string; sort?: "NEWEST" | "MOST_LIKED"; type?: string; authorId?: string },
    after: string | null,
    token?: string | null,
    signal?: AbortSignal,
  ) => {
    const { data } = await apolloClient.query({
      query: FEED_QUERY,
      variables: {
        first: 12, after, groupId, groupFeatured: params.featured, groupSort: params.sort,
        search: params.search || undefined, type: params.type, authorId: params.authorId,
      },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: { fetchOptions: { signal }, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) },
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
      const { data } = await apolloClient.query({
        query: FEED_QUERY,
        variables: {
          first: limit,
          type: params.type,
          cuisine: params.cuisine,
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
      const { data } = await apolloClient.query({
        query: FEED_QUERY,
        variables: {
          first: 12,
          after: afterCursor,
          type: params.type || undefined,
          cuisine: params.cuisine || undefined,
          search: params.search || undefined,
          authorId: params.authorId || undefined,
          groupId: params.groupId || undefined,
          filter: params.filter || undefined,
        },
        fetchPolicy: "no-cache",
        errorPolicy: "none",
        context: signal ? { fetchOptions: { signal } } : undefined,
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
    focusCommentId?: string | null,
  ): Promise<Post> => {
    const local = localPost(postId, actorId);
    if (local) {
      const [visible] = await visiblePosts([local], actorId, token);
      if (!visible)
        throw new Error("This post is not available to this audience.");
      return visible;
    }
    if (postId.startsWith("local-post-"))
      throw new Error("This post is no longer available.");

    const { data } = await apolloClient.query({
      query: POST_QUERY,
      variables: { id: postId, focusCommentId },
      fetchPolicy: "network-only",
    });

    if (!data?.post) throw new Error("This post is no longer available.");
    const [visible] = await visiblePosts([data.post], actorId, token);
    if (!visible)
      throw new Error("This post is not available to this audience.");
    return visible;
  },

  getPostComments: async (
    postId: string,
    actorId?: string,
    after?: string,
    focusCommentId?: string | null,
    signal?: AbortSignal,
  ): Promise<CommentPage> => {
    const local = localPost(postId, actorId);
    if (local) return { nodes: local.comments || [] };

    const { data } = await apolloClient.query<{ postComments: CommentPage }>({
      query: POST_COMMENTS_QUERY,
      variables: { postId, after, focusCommentId },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: signal ? { fetchOptions: { signal } } : undefined,
    });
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

    const { data } = await apolloClient.mutate({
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
    const { data } = await apolloClient.query({
      query: POLL_VOTERS_QUERY,
      variables: { pollId },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
    });
    return data.pollVoters;
  },

  votePoll: async (pollId: string, optionId: string) => {
    const { data } = await apolloClient.mutate({
      mutation: VOTE_POLL_MUTATION,
      variables: { pollId, optionId },
    });
    return data?.votePoll;
  },

  togglePollStatus: async (pollId: string) => {
    const { data } = await apolloClient.mutate({
      mutation: TOGGLE_POLL_STATUS_MUTATION,
      variables: { pollId },
    });
    return data?.togglePollStatus;
  },

  updatePoll: async (id: string, input: any) => {
    const { data } = await apolloClient.mutate({
      mutation: UPDATE_POLL_MUTATION,
      variables: { id, input },
    });
    return data?.updatePoll;
  },

  deletePoll: async (id: string) => {
    const { data } = await apolloClient.mutate({
      mutation: DELETE_POLL_MUTATION,
      variables: { id },
    });
    return data?.deletePoll;
  },

  toggleLikePost: async (
    postId: string,
    token: string | null = null,
    actorId?: string,
  ) => {
    if (postId.startsWith("local-post-")) {
      await postsApi.getPostById(postId, token, actorId);
      let result;
      updateSocial(socialScope(actorId), (state) => {
        const post = state.posts.find((p) => p.id === postId);
        if (!post) throw new Error("Post no longer available.");
        post.hasLiked = !post.hasLiked;
        post.likeCount = Math.max(0, post.likeCount + (post.hasLiked ? 1 : -1));
        result = { liked: post.hasLiked, likeCount: post.likeCount };
      });
      return { success: true, data: result };
    }

    const { data } = await apolloClient.mutate({
      mutation: TOGGLE_LIKE_MUTATION,
      variables: { postId },
    });

    return { success: true, data: data?.toggleLike };
  },

  addComment: async (
    postId: string,
    content: string,
    parentId?: string | null,
    token: string | null = null,
    actor?: Person,
    mentionedUserIds: string[] = [],
  ) => {
    if (postId.startsWith("local-post-")) {
      if (!actor?.id) throw new Error("Sign in to comment.");
      await postsApi.getPostById(postId, token, actor.id);
      const comment = {
        id: socialId(),
        postId,
        content,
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

    const { data } = await apolloClient.mutate({
      mutation: CREATE_COMMENT_MUTATION,
      variables: {
        postId,
        content,
        parentId: parentId || undefined,
        mentionedUserIds: mentionedUserIds.length > 0 ? mentionedUserIds : undefined,
      },
    });

    return { success: true, data: data?.createComment };
  },

  updateComment: async (id: string, content: string) => {
    const { data } = await apolloClient.mutate({
      mutation: UPDATE_COMMENT_MUTATION,
      variables: { id, content },
    });
    return { success: true, data: data?.updateComment };
  },

  deleteComment: async (id: string) => {
    const { data } = await apolloClient.mutate({
      mutation: DELETE_COMMENT_MUTATION,
      variables: { id },
    });
    return { success: true, data: data?.deleteComment };
  },

  toggleCommentLike: async (commentId: string) => {
    const { data } = await apolloClient.mutate({
      mutation: TOGGLE_COMMENT_LIKE_MUTATION,
      variables: { commentId },
    });
    return { success: true, data: data?.toggleCommentLike };
  },

  toggleCommentsDisabled: async (postId: string) => {
    const { data } = await apolloClient.mutate({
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

    const { data } = await apolloClient.mutate({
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

    const { data } = await apolloClient.mutate({
      mutation: DELETE_POST_MUTATION,
      variables: { postId },
    });

    return { success: true, data: data?.deletePost };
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

    const res = await apolloClient.mutate({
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
  ): Promise<any> => {
    const fileToUpload = await optimizeImageForUpload(file);
    const formData = new FormData();
    formData.append("image", fileToUpload);
    return apiClient.upload("/api/upload/image", formData, { token });
  },

  getTrash: async (_token: string | null = null): Promise<Post[]> => {
    const { data } = await apolloClient.query({
      query: TRASH_QUERY,
      variables: { first: 50 },
      fetchPolicy: "network-only",
    });
    return (data?.trash?.edges || []).map((e: any) => e.node);
  },

  restorePost: async (postId: string, _token: string | null = null) => {
    const { data } = await apolloClient.mutate({
      mutation: RESTORE_POST_MUTATION,
      variables: { postId },
    });
    return { success: true, data: data?.restorePost };
  },

  permanentDeletePost: async (postId: string, _token: string | null = null) => {
    const { data } = await apolloClient.mutate({
      mutation: PERMANENT_DELETE_POST_MUTATION,
      variables: { postId },
    });
    return { success: true, data: data?.permanentDeletePost };
  },

  emptyTrash: async (_token: string | null = null) => {
    const { data } = await apolloClient.mutate({
      mutation: EMPTY_TRASH_MUTATION,
    });
    return { success: true, data: data?.emptyTrash };
  },

  hidePost: async (postId: string) => {
    const { data } = await apolloClient.mutate({
      mutation: HIDE_POST_MUTATION,
      variables: { postId },
    });
    return Boolean(data?.hidePost);
  },

  unhidePost: async (postId: string) => {
    const { data } = await apolloClient.mutate({
      mutation: UNHIDE_POST_MUTATION,
      variables: { postId },
    });
    return Boolean(data?.unhidePost);
  },
};

export default postsApi;
