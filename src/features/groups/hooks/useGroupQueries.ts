import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import groupsApi from "../api/groups.api";
import postsApi from "../../posts/api/posts.api";
import type { Post } from "../../posts/types/post.types";
import type { Group, GroupPage } from "../types/group.types";

import { GROUPS_LIST_QUERY_KEY, GROUP_FEED_POSTS_QUERY_KEY, GROUP_DETAIL_QUERY_KEY, GROUP_CHALLENGES_QUERY_KEY, GROUP_POSTS_QUERY_KEY, MY_PENDING_GROUP_POSTS_QUERY_KEY } from "./group-query-keys";
export { GROUP_POSTS_QUERY_KEY } from "./group-query-keys";

const CACHE_PREFIX = "rb_group_cache_v2:";
const CACHE_TTL_MS = 15 * 60 * 1000;

function readGroupCache<T>(key: string): { data: T; updatedAt: number } | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.updatedAt !== "number") return undefined;
    if (Date.now() - parsed.updatedAt > CACHE_TTL_MS) {
      window.localStorage.removeItem(`${CACHE_PREFIX}${key}`);
      return undefined;
    }
    return { data: parsed.data as T, updatedAt: parsed.updatedAt };
  } catch {
    return undefined;
  }
}

function writeGroupCache<T>(key: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${CACHE_PREFIX}${key}`,
      JSON.stringify({ data, updatedAt: Date.now() }),
    );
  } catch {
    /* ignore storage quota errors */
  }
}

function clearGroupCacheByPrefix(prefix: string): void {
  if (typeof window === "undefined") return;
  try {
    const fullPrefix = `${CACHE_PREFIX}${prefix}`;
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(fullPrefix)) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

export const MOCK_FALLBACK_GROUPS = [
  {
    id: "g-grandma",
    name: "Secret Grandma Recipes (দাদীর গোপন রেসিপি)",
    slug: "secret-grandma-recipes",
    avatar: "https://images.unsplash.com/photo-1556910103-1c02745aae4d?w=200",
    coverImage: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800",
    description: "Preserving heirloom recipes from Bengali grandmothers across generations.",
    membersCount: 1420,
    privacy: "PUBLIC",
    isMember: true,
    lastActive: "5 hours ago",
  },
  {
    id: "g-baking",
    name: "Baking & Sweet Tooth Club",
    slug: "baking-sweet-tooth-club",
    avatar: "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=200",
    coverImage: "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800",
    description: "From shondesh to cheesecakes - the ultimate haven for dessert creators.",
    membersCount: 890,
    privacy: "PUBLIC",
    isMember: true,
    lastActive: "1 day ago",
  },
  {
    id: "g-curries",
    name: "Desi Spices & Curries (দেশি মশলা ও তরকারি)",
    slug: "desi-spices-curries",
    avatar: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=200",
    coverImage: "https://images.unsplash.com/photo-1596797038530-2c107229654b?w=800",
    description: "Master the art of mustard oil, panch phoron, and robust slow-cooked curries.",
    membersCount: 2310,
    privacy: "PUBLIC",
    isMember: false,
    lastActive: "18 mins ago",
  },
  {
    id: "g-biryani",
    name: "Old Dhaka Biryani & Mughlai Guild",
    slug: "old-dhaka-biryani-guild",
    avatar: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=200",
    coverImage: "https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=800",
    description: "Kacchi biryani enthusiasts exploring authentic spices and clay pot cooking.",
    membersCount: 3120,
    privacy: "PUBLIC",
    isMember: false,
    lastActive: "2 days ago",
  },
];

export interface GroupsListParams {
  search?: string;
  myGroups?: boolean;
  limit?: number;
  enabled?: boolean;
}

export function useGroupsListQuery(
  params?: GroupsListParams,
  token?: string | null,
  userId?: string,
) {
  const search = params?.search || "";
  const myGroups = Boolean(params?.myGroups);
  const scope = userId || "anonymous";
  const cacheKey = `list:${scope}:${search}:${myGroups}`;
  const cached = !search ? readGroupCache<any[]>(cacheKey) : undefined;

  return useQuery({
    queryKey: [GROUPS_LIST_QUERY_KEY, scope, search, myGroups],
    enabled: (params?.enabled ?? true) && (!myGroups || Boolean(userId)),
    queryFn: async () => {
      const data = await groupsApi.getGroups(params, token);
      const list = Array.isArray(data) ? data : [];
      if (!search) writeGroupCache(cacheKey, list);
      return list;
    },
    initialData: cached?.data,
    initialDataUpdatedAt: 0,
    staleTime: 10 * 60 * 1000, // 10 minutes fresh in-memory after fetch
    gcTime: 15 * 60 * 1000,    // 15 minutes in memory
    placeholderData: (previousData) => previousData,
    refetchOnWindowFocus: false,
  });
}

export function useDebouncedGroupSearch(value: string) {
  const search = value.trim();
  const [debounced, setDebounced] = useState(search);
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebounced(search), 250);
    return () => window.clearTimeout(timeout);
  }, [search]);
  return search ? debounced : "";
}

type GroupDirectoryData = { pages: GroupPage<Group>[]; pageParams: (string | null)[] };
const directoryQueryKey = [GROUPS_LIST_QUERY_KEY, "directory"] as const;

export function useGroupDirectoryQuery(search: string, category: string, token?: string | null, userId?: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: [...directoryQueryKey, userId ?? "anonymous", search, category],
    queryFn: ({ pageParam, signal }) => groupsApi.getGroupDirectory(search, category, pageParam, token, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page, _pages, _pageParam, pageParams) =>
      page.endCursor && !pageParams.includes(page.endCursor) ? page.endCursor : undefined,
    enabled,
    staleTime: 60_000,
  });
}

export function useGroupFeedPostsQuery(
  token?: string | null,
  userId?: string,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: [GROUP_FEED_POSTS_QUERY_KEY, userId || "anonymous"],
    enabled: enabled && Boolean(userId),
    queryFn: async ({ pageParam, signal }) => {
      await Promise.resolve();
      signal.throwIfAborted();
      const page = await postsApi.getFeedPage({ filter: "GROUPS" }, token ?? null, userId!, pageParam, signal);
      return { ...page, posts: page.posts.filter((post) => post.group || post.groupId) };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page, _pages, _pageParam, pageParams) =>
      page.cursor && !pageParams.includes(page.cursor) ? page.cursor : undefined,
    staleTime: 60_000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useGroupDetailQuery(
  slug?: string,
  token?: string | null,
  userId?: string,
  memberLimit = 100,
  watchPendingPosts = false,
) {
  const scope = userId || "anonymous";
  const cacheKey = slug ? `detail:${scope}:${slug}:${memberLimit}` : "";
  const cached = cacheKey ? readGroupCache<any>(cacheKey) : undefined;
  const tracksPendingPosts = (group?: Group | null) => Boolean(
    userId && !group?.isBannedFromGroup && (group?.isMember || group?.canModerate) &&
    (group.requiresPostApproval || group.myPendingPostsCount || group.pendingPostsCount),
  );

  return useQuery({
    queryKey: [GROUP_DETAIL_QUERY_KEY, scope, slug, memberLimit],
    queryFn: async () => {
      if (!slug) return null;
      const group = await groupsApi.getGroupBySlug(slug, token, memberLimit);
      if (cacheKey) writeGroupCache(cacheKey, group);
      return group;
    },
    initialData: cached?.data,
    initialDataUpdatedAt: 0,
    enabled: Boolean(slug),
    staleTime: 10 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === scope && previousQuery?.queryKey[2] === slug ? previousData : undefined,
    refetchOnWindowFocus: ({ state: { data } }) => tracksPendingPosts(data) ? "always" : false,
    refetchInterval: ({ state: { data } }) => watchPendingPosts && tracksPendingPosts(data) ? 30_000 : false,
  });
}

export function useGroupPreviewQuery(slug?: string, token?: string | null, userId?: string) {
  return useQuery({
    queryKey: [GROUP_DETAIL_QUERY_KEY, userId || "anonymous", slug, "preview"],
    enabled: Boolean(slug),
    queryFn: () => groupsApi.getGroupPreview(slug!, token),
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

type GroupPostFilters = Parameters<typeof postsApi.getGroupPostPage>[1];
type GroupPostPages = { pages: { posts: Post[]; cursor: string | null }[]; pageParams: (string | null)[] };

export function useGroupPostsQuery(
  groupId: string | undefined,
  filters: GroupPostFilters,
  token?: string | null,
  userId?: string,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: [GROUP_POSTS_QUERY_KEY, groupId, userId ?? "anonymous", filters],
    queryFn: ({ pageParam, signal }) => postsApi.getGroupPostPage(groupId!, filters, pageParam, token, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page, _pages, _pageParam, pageParams) =>
      page.cursor && !pageParams.includes(page.cursor) ? page.cursor : undefined,
    enabled: Boolean(groupId) && enabled,
    staleTime: 30_000,
  });
}

function updateGroupPostPages(data: GroupPostPages | undefined, update: (posts: Post[]) => Post[]) {
  if (!data?.pages.length) return data;
  return { ...data, pages: data.pages.map((page) => ({ ...page, posts: update(page.posts) })) };
}

export function useInvalidateGroupQueries() {
  const queryClient = useQueryClient();

  return {
    invalidateAllGroups: () => {
      clearGroupCacheByPrefix("list:");
      queryClient.invalidateQueries({ queryKey: [GROUPS_LIST_QUERY_KEY] });
    },
    invalidateGroupFeed: () => {
      clearGroupCacheByPrefix("feed:");
      queryClient.invalidateQueries({ queryKey: [GROUP_FEED_POSTS_QUERY_KEY] });
    },
    invalidateGroupDetail: (slug?: string) => {
      clearGroupCacheByPrefix("detail:");
      if (slug) {
        queryClient.invalidateQueries({
          predicate: (q) =>
            q.queryKey[0] === GROUP_DETAIL_QUERY_KEY && q.queryKey[2] === slug,
        });
      } else {
        queryClient.invalidateQueries({ queryKey: [GROUP_DETAIL_QUERY_KEY] });
      }
    },
    invalidateGroupPosts: (groupId?: string) => {
      clearGroupCacheByPrefix("posts:");
      if (groupId) {
        queryClient.invalidateQueries({ queryKey: [GROUP_POSTS_QUERY_KEY, groupId] });
      } else {
        queryClient.invalidateQueries({ queryKey: [GROUP_POSTS_QUERY_KEY] });
      }
    },
    invalidateGroupChallenges: (groupId: string) =>
      queryClient.invalidateQueries({ queryKey: [GROUP_CHALLENGES_QUERY_KEY, groupId] }),
    invalidateMyPendingPosts: (groupId: string) =>
      queryClient.invalidateQueries({ queryKey: [MY_PENDING_GROUP_POSTS_QUERY_KEY, groupId] }),
    updateGroupMembershipInCache: (groupId: string, userId: string, isMember: boolean, isPending = false) => {
      const nextStatus = isMember ? "APPROVED" : isPending ? "PENDING" : "NONE";
      const updateMemberStatus = (group: Group): Group => {
        if (group.id !== groupId && group.slug !== groupId) return group;
        const delta = isMember === Boolean(group.isMember) ? 0 : isMember ? 1 : -1;
        return {
          ...group, isMember, myMembershipStatus: nextStatus,
          membersCount: Math.max(0, (group.membersCount ?? 0) + delta),
        };
      };
      queryClient.setQueriesData<Group[]>({ queryKey: [GROUPS_LIST_QUERY_KEY, userId] }, (groups) =>
        Array.isArray(groups) ? groups.map(updateMemberStatus) : groups);
      queryClient.setQueriesData<GroupDirectoryData>({ queryKey: [...directoryQueryKey, userId] }, (data) =>
        data && { ...data, pages: data.pages.map((page) => ({ ...page, nodes: page.nodes.map(updateMemberStatus) })) });

      // Update in groupDetail queries
      queryClient.setQueriesData({ queryKey: [GROUP_DETAIL_QUERY_KEY, userId] }, (oldGroup: any) => {
        if (!oldGroup || (oldGroup.id !== groupId && oldGroup.slug !== groupId)) {
          return oldGroup;
        }
        const currentCount = oldGroup.membersCount ?? 0;
        const wasMember = Boolean(oldGroup.isMember);
        const delta = isMember === wasMember ? 0 : isMember ? 1 : -1;
        return {
          ...oldGroup,
          isMember,
          myMembershipStatus: nextStatus,
          membersCount: Math.max(0, currentCount + delta),
        };
      });
    },
    updateMemberRoleInGroup: (groupId: string, memberId: string, role: string) => {
      queryClient.setQueriesData({ queryKey: [GROUP_DETAIL_QUERY_KEY] }, (oldGroup: any) => {
        if (!oldGroup || (oldGroup.id !== groupId && oldGroup.slug !== groupId)) {
          return oldGroup;
        }
        const updatedMembers = (oldGroup.members || []).map((m: any) =>
          m.id === memberId || m.userId === memberId ? { ...m, role } : m
        );
        return {
          ...oldGroup,
          members: updatedMembers,
        };
      });
    },
    removeMemberFromGroup: (groupId: string, memberId: string) => {
      queryClient.setQueriesData({ queryKey: [GROUP_DETAIL_QUERY_KEY] }, (oldGroup: any) => {
        if (!oldGroup || (oldGroup.id !== groupId && oldGroup.slug !== groupId)) {
          return oldGroup;
        }
        const updatedMembers = (oldGroup.members || []).filter(
          (m: any) => m.id !== memberId && m.userId !== memberId
        );
        return {
          ...oldGroup,
          members: updatedMembers,
          membersCount: Math.max(0, (oldGroup.membersCount ?? (oldGroup.members?.length || 1)) - 1),
        };
      });
    },
    addMemberToGroup: (groupId: string, newMember: any) => {
      queryClient.setQueriesData({ queryKey: [GROUP_DETAIL_QUERY_KEY] }, (oldGroup: any) => {
        if (!oldGroup || (oldGroup.id !== groupId && oldGroup.slug !== groupId)) {
          return oldGroup;
        }
        const existingMembers = oldGroup.members || [];
        const exists = existingMembers.some(
          (m: any) => m.id === newMember.id || m.userId === newMember.userId
        );
        if (exists) return oldGroup;
        return {
          ...oldGroup,
          members: [...existingMembers, newMember],
          membersCount: (oldGroup.membersCount ?? existingMembers.length) + 1,
        };
      });
    },
    updateGroupCoverInCache: (groupId: string, coverImage: string) => {
      queryClient.setQueriesData({ queryKey: [GROUP_DETAIL_QUERY_KEY] }, (oldGroup: any) => {
        if (!oldGroup || (oldGroup.id !== groupId && oldGroup.slug !== groupId)) {
          return oldGroup;
        }
        return { ...oldGroup, coverImage };
      });
      queryClient.setQueriesData({ queryKey: [GROUPS_LIST_QUERY_KEY] }, (oldGroups: any) => {
        if (!Array.isArray(oldGroups)) return oldGroups;
        return oldGroups.map((g: any) =>
          g.id === groupId || g.slug === groupId ? { ...g, coverImage } : g
        );
      });
    },
    prependPostToGroup: (groupId: string, newPost: any) => {
      queryClient.setQueriesData<GroupPostPages>({
        queryKey: [GROUP_POSTS_QUERY_KEY, groupId],
        predicate: ({ queryKey }) => {
          const filters = queryKey[3] as GroupPostFilters | undefined;
          return Boolean(filters && !filters.featured && !filters.search && !filters.type && filters.sort !== "MOST_LIKED");
        },
      }, (data) => {
        if (!data?.pages.length || data.pages.some((page) => page.posts.some((post) => post.id === newPost.id))) return data;
        const [first, ...rest] = data.pages;
        return { ...data, pages: [{ ...first, posts: [newPost, ...first.posts] }, ...rest] };
      });
      queryClient.setQueriesData<GroupPostPages>(
        { queryKey: [GROUP_FEED_POSTS_QUERY_KEY], predicate: ({ queryKey }) => queryKey[1] === newPost.authorId },
        (data) => {
          if (!data?.pages.length || data.pages.some((page) => page.posts.some((post) => post.id === newPost.id))) return data;
          const [first, ...rest] = data.pages;
          return { ...data, pages: [{ ...first, posts: [newPost, ...first.posts] }, ...rest] };
        },
      );
    },
    updatePostInGroup: (groupId: string, updatedPost: any) => {
      queryClient.setQueriesData<GroupPostPages>(
        { queryKey: [GROUP_POSTS_QUERY_KEY, groupId] },
        (data) => updateGroupPostPages(data, (posts) => posts.map((post) => post.id === updatedPost.id ? { ...post, ...updatedPost } : post)),
      );
      queryClient.setQueriesData<GroupPostPages>(
        { queryKey: [GROUP_FEED_POSTS_QUERY_KEY] },
        (data) => updateGroupPostPages(data, (posts) => posts.map((post) => post.id === updatedPost.id ? { ...post, ...updatedPost } : post)),
      );
    },
    deletePostFromGroup: (groupId: string, postId: string) => {
      queryClient.setQueriesData<GroupPostPages>(
        { queryKey: [GROUP_POSTS_QUERY_KEY, groupId] },
        (data) => updateGroupPostPages(data, (posts) => posts.filter((post) => post.id !== postId)),
      );
      queryClient.setQueriesData<GroupPostPages>(
        { queryKey: [GROUP_FEED_POSTS_QUERY_KEY] },
        (data) => updateGroupPostPages(data, (posts) => posts.filter((post) => post.id !== postId)),
      );
    },
  };
}
