import { apolloClient } from "../../../lib/graphql/client";
import {
  GROUPS_QUERY,
  GROUP_DIRECTORY_QUERY,
  GROUP_QUERY,
  GROUP_PREVIEW_QUERY,
  GROUP_MEMBERS_QUERY,
  GROUP_BANS_QUERY,
  GROUP_POST_REPORTS_QUERY,
  GROUP_JOIN_REQUESTS_QUERY,
  GROUP_LEADERSHIP_INVITATIONS_QUERY,
  GROUP_PENDING_POSTS_QUERY,
  MY_PENDING_GROUP_POSTS_QUERY,
  GROUP_PENDING_INVITATIONS_QUERY,
  GROUP_INVITE_LINK_QUERY,
  GROUP_INVITE_PREVIEW_QUERY,
} from "../../../lib/graphql/queries";
import {
  CREATE_GROUP_MUTATION,
  JOIN_GROUP_MUTATION,
  LEAVE_GROUP_MUTATION,
  UPDATE_GROUP_MEMBER_ROLE_MUTATION,
  REMOVE_GROUP_MEMBER_MUTATION,
  BAN_GROUP_MEMBER_MUTATION,
  UNBAN_GROUP_MEMBER_MUTATION,
  ADD_GROUP_MEMBER_MUTATION,
  INVITE_GROUP_MEMBER_MUTATION,
  RESPOND_GROUP_INVITATION_MUTATION,
  HANDLE_GROUP_JOIN_REQUEST_MUTATION,
  CANCEL_GROUP_INVITATION_MUTATION,
  REGENERATE_GROUP_INVITE_LINK_MUTATION,
  REVOKE_GROUP_INVITE_LINK_MUTATION,
  ACCEPT_GROUP_INVITE_LINK_MUTATION,
  UPDATE_GROUP_COVER_MUTATION,
  UPDATE_GROUP_SETTINGS_MUTATION,
  UPDATE_GROUP_LIFECYCLE_MUTATION,
  REVIEW_GROUP_POST_MUTATION,
  WITHDRAW_PENDING_GROUP_POST_MUTATION,
  SET_GROUP_POST_FEATURED_MUTATION,
  SUBMIT_GROUP_POST_REPORT_MUTATION,
  RESOLVE_GROUP_POST_REPORT_MUTATION,
  UPDATE_GROUP_RULES_MUTATION,
  INVITE_GROUP_LEADERSHIP_MUTATION,
  CANCEL_GROUP_LEADERSHIP_INVITATION_MUTATION,
} from "../../../lib/mutations/group.mutations";
import { Group, GroupBansPage, GroupMembersPage, CreateGroupPayload, PendingGroupPostsPage, GroupPostReviewDecision, GroupRule, GroupRuleSet, GroupRulesAcceptance, GroupLeadershipRole } from "../types/group.types";
import type {
  GroupInviteLink, GroupInvitePreview, GroupJoinRequest, GroupMember, GroupPendingInvitation,
  GroupPage, GroupPostReportsPage, GroupPreview, GroupReportAction, PendingLeadershipInvitation,
} from "../types/group.types";

interface GroupJoinResult {
  success: boolean;
  isApproved: boolean;
  status: string;
  groupSlug: string | null;
}

export const groupsApi = {
  submitPostReport: async (postId: string, reason: string, token?: string | null) => {
    await apolloClient.mutate({
      mutation: SUBMIT_GROUP_POST_REPORT_MUTATION,
      variables: { postId, reason },
      context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
    });
  },

  getPostReports: async (groupId: string, after: string | null, token?: string | null, signal?: AbortSignal) => {
    const { data } = await apolloClient.query<{ groupPostReports: GroupPostReportsPage }>({
      query: GROUP_POST_REPORTS_QUERY,
      variables: { groupId, after },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: { fetchOptions: { signal }, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) },
    });
    return data.groupPostReports;
  },

  resolvePostReport: async (groupId: string, reportId: string, action: GroupReportAction, token?: string | null) => {
    await apolloClient.mutate({
      mutation: RESOLVE_GROUP_POST_REPORT_MUTATION,
      variables: { groupId, reportId, action },
      context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
    });
  },

  setPostFeatured: async (groupId: string, postId: string, featured: boolean, token?: string | null) => {
    const { data } = await apolloClient.mutate<{ setGroupPostFeatured: string | null }>({
      mutation: SET_GROUP_POST_FEATURED_MUTATION,
      variables: { groupId, postId, featured },
      context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
    });
    if (!data) throw new Error("Could not update this featured post.");
    return data.setGroupPostFeatured;
  },

  getBans: async (groupId: string, after: string | null, search: string, token?: string | null, signal?: AbortSignal) => {
    const { data } = await apolloClient.query<{ groupBans: GroupBansPage }>({
      query: GROUP_BANS_QUERY,
      variables: { groupId, after, search },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: { fetchOptions: { signal }, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) },
    });
    return data.groupBans;
  },

  banMember: async (groupId: string, memberId: string, token?: string | null) => {
    await apolloClient.mutate({
      mutation: BAN_GROUP_MEMBER_MUTATION,
      variables: { groupId, memberId },
      context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
    });
  },

  unbanMember: async (groupId: string, banId: string, token?: string | null) => {
    await apolloClient.mutate({
      mutation: UNBAN_GROUP_MEMBER_MUTATION,
      variables: { groupId, banId },
      context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
    });
  },

  updateRules: async (groupId: string, version: number, rules: Pick<GroupRule, "title" | "body">[], token?: string | null) => {
    const { data } = await apolloClient.mutate<{ updateGroupRules: GroupRuleSet }>({
      mutation: UPDATE_GROUP_RULES_MUTATION,
      variables: { groupId, version, rules: rules.map(({ title, body }) => ({ title, body })) },
      context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
    });
    if (!data) throw new Error("Couldn’t save group rules.");
    return data.updateGroupRules;
  },

  inviteLeadership: async (groupId: string, userId: string, role: GroupLeadershipRole, token?: string | null) => {
    await apolloClient.mutate({
      mutation: INVITE_GROUP_LEADERSHIP_MUTATION,
      variables: { groupId, userId, role },
      context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
    });
  },

  getLeadershipInvitations: async (groupId: string, after: string | null, token?: string | null, signal?: AbortSignal) => {
    const { data } = await apolloClient.query<{
      groupLeadershipInvitations: { nodes: PendingLeadershipInvitation[]; endCursor: string | null };
    }>({
      query: GROUP_LEADERSHIP_INVITATIONS_QUERY,
      variables: { groupId, after },
      fetchPolicy: "no-cache",
      context: { queryDeduplication: false, fetchOptions: { signal }, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) },
    });
    return data.groupLeadershipInvitations;
  },

  cancelLeadershipInvitation: async (groupId: string, invitationId: string, token?: string | null) => {
    const { data } = await apolloClient.mutate<{ cancelGroupLeadershipInvitation: boolean }>({
      mutation: CANCEL_GROUP_LEADERSHIP_INVITATION_MUTATION,
      variables: { groupId, invitationId },
      context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
    });
    return data?.cancelGroupLeadershipInvitation === true;
  },

  getPendingPosts: async (groupId: string, after: string | null, token?: string | null, signal?: AbortSignal) => {
    const { data } = await apolloClient.query<{ groupPendingPosts: PendingGroupPostsPage }>({
      query: GROUP_PENDING_POSTS_QUERY,
      variables: { groupId, after },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: { fetchOptions: { signal }, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) },
    });
    return data.groupPendingPosts;
  },

  getMyPendingPosts: async (groupId: string, after: string | null, token?: string | null, signal?: AbortSignal) => {
    const { data } = await apolloClient.query<{ myPendingGroupPosts: PendingGroupPostsPage }>({
      query: MY_PENDING_GROUP_POSTS_QUERY,
      variables: { groupId, after },
      fetchPolicy: "no-cache",
      context: { fetchOptions: { signal }, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) },
    });
    return data.myPendingGroupPosts;
  },

  reviewPost: async (groupId: string, postId: string, decision: GroupPostReviewDecision, reviewToken: string, token?: string | null) => {
    await apolloClient.mutate({
      mutation: REVIEW_GROUP_POST_MUTATION,
      variables: { groupId, postId, decision, reviewToken },
      context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
    });
  },

  withdrawPendingPost: async (groupId: string, postId: string, reviewToken: string, token?: string | null) => {
    await apolloClient.mutate({
      mutation: WITHDRAW_PENDING_GROUP_POST_MUTATION,
      variables: { groupId, postId, reviewToken },
      context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
    });
  },

  getGroups: async (
    params?: string | { search?: string; limit?: number; myGroups?: boolean },
    token: string | null = null,
  ): Promise<Group[]> => {
    let search: string | undefined = undefined;
    let myGroups: boolean | undefined = undefined;

    if (typeof params === "string") {
      search = params || undefined;
    } else if (params && typeof params === "object") {
      search = params.search || undefined;
      myGroups = params.myGroups || undefined;
    }

    const { data } = await apolloClient.query<{ groups: Group[] }>({
      query: GROUPS_QUERY,
      variables: { search, myGroups },
      fetchPolicy: "network-only",
      errorPolicy: "none",
      context: token
        ? {
            headers: {
              authorization: `Bearer ${token}`,
            },
          }
        : undefined,
    });

    return data?.groups || [];
  },

  getGroupDirectory: async (search: string, category: string, after: string | null, token?: string | null, signal?: AbortSignal) => {
    const { data } = await apolloClient.query<{ groupDirectoryPage: GroupPage<Group> }>({
      query: GROUP_DIRECTORY_QUERY,
      variables: { search, category, after },
      fetchPolicy: "no-cache",
      context: { queryDeduplication: false, fetchOptions: { signal }, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) },
    });
    return data.groupDirectoryPage;
  },

  getGroupBySlug: async (
    slug: string,
    token: string | null = null,
    memberLimit?: number,
  ): Promise<Group | null> => {
    const { data } = await apolloClient.query<{ group: Group | null }>({
      query: GROUP_QUERY,
      variables: { slug, memberLimit },
      fetchPolicy: "network-only",
      context: token
        ? {
            headers: {
              authorization: `Bearer ${token}`,
            },
          }
        : undefined,
    });
    return data?.group ?? null;
  },

  getGroupPreview: async (slug: string, token?: string | null): Promise<GroupPreview | null> => {
    const { data } = await apolloClient.query<{ group: GroupPreview | null }>({
      query: GROUP_PREVIEW_QUERY,
      variables: { slug },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: {
        queryDeduplication: false,
        ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
      },
    });
    return data.group;
  },

  getMembers: async (
    params: { groupId: string; after?: string; search?: string; role?: "ADMIN" | "MODERATOR" },
    signal?: AbortSignal,
  ): Promise<GroupMembersPage> => {
    const { data } = await apolloClient.query<{ groupMembers: GroupMembersPage }>({
      query: GROUP_MEMBERS_QUERY,
      variables: params,
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: signal ? { fetchOptions: { signal } } : undefined,
    });
    return data.groupMembers;
  },

  createGroup: async (
    groupData: CreateGroupPayload,
    token: string | null = null,
  ) => {
    const { data } = await apolloClient.mutate<{ createGroup: Group }>({
      mutation: CREATE_GROUP_MUTATION,
      variables: {
        name: groupData.name,
        description: groupData.description,
        privacy: groupData.privacy,
        joinMode: groupData.joinMode,
        coverImage: groupData.coverImage,
        avatar: groupData.avatar,
        invitedUserIds: groupData.invitedUserIds,
      },
      context: token
        ? {
            headers: {
              authorization: `Bearer ${token}`,
            },
          }
        : undefined,
      refetchQueries: [{ query: GROUPS_QUERY }],
    });
    // Evict groups query from cache so the new group is immediately listed
    apolloClient.cache.evict({ fieldName: "groups" });
    apolloClient.cache.gc();
    return data?.createGroup;
  },

  joinGroup: async (groupId: string, token: string | null = null, rulesAcceptance?: GroupRulesAcceptance) => {
    const { data } = await apolloClient.mutate<{ joinGroup: GroupJoinResult }>({
      mutation: JOIN_GROUP_MUTATION,
      variables: { groupId, rulesAcceptance },
      context: token
        ? {
            headers: {
              authorization: `Bearer ${token}`,
            },
          }
        : undefined,
      refetchQueries: [{ query: GROUPS_QUERY }],
    });
    apolloClient.cache.evict({ fieldName: "groups" });
    apolloClient.cache.gc();
    return data?.joinGroup;
  },

  leaveGroup: async (groupId: string, token: string | null = null) => {
    const { data } = await apolloClient.mutate<{ leaveGroup: boolean }>({
      mutation: LEAVE_GROUP_MUTATION,
      variables: { groupId },
      context: token
        ? {
            headers: {
              authorization: `Bearer ${token}`,
            },
          }
        : undefined,
      refetchQueries: [{ query: GROUPS_QUERY }],
    });
    apolloClient.cache.evict({ fieldName: "groups" });
    apolloClient.cache.gc();
    return { success: data?.leaveGroup };
  },

  updateMemberRole: async (
    groupId: string,
    memberId: string,
    role: string,
    token: string | null = null,
  ) => {
    const { data } = await apolloClient.mutate<{ updateGroupMemberRole: GroupMember & { isApproved: boolean } }>({
      mutation: UPDATE_GROUP_MEMBER_ROLE_MUTATION,
      variables: { groupId, memberId, role },
      context: token
        ? {
            headers: {
              authorization: `Bearer ${token}`,
            },
          }
        : undefined,
    });
    return data?.updateGroupMemberRole;
  },

  removeMember: async (
    groupId: string,
    memberId: string,
    token: string | null = null,
  ) => {
    const { data } = await apolloClient.mutate<{ removeGroupMember: boolean }>({
      mutation: REMOVE_GROUP_MEMBER_MUTATION,
      variables: { groupId, memberId },
      context: token
        ? {
            headers: {
              authorization: `Bearer ${token}`,
            },
          }
        : undefined,
    });
    return { success: data?.removeGroupMember };
  },

  addMember: async (
    groupId: string,
    userId: string,
    role: string = "MEMBER",
    token: string | null = null,
  ) => {
    const { data } = await apolloClient.mutate<{ addGroupMember: GroupMember & { isApproved: boolean } }>({
      mutation: ADD_GROUP_MEMBER_MUTATION,
      variables: { groupId, userId, role },
      context: token
        ? {
            headers: {
              authorization: `Bearer ${token}`,
            },
          }
        : undefined,
    });
    return data?.addGroupMember;
  },

  inviteMember: async (
    groupId: string,
    userId: string,
    role: string = "MEMBER",
    token: string | null = null,
  ) => {
    const { data } = await apolloClient.mutate<{ inviteGroupMember: Pick<GroupPendingInvitation, "id" | "groupId" | "inviteeId" | "role" | "status"> }>({
      mutation: INVITE_GROUP_MEMBER_MUTATION,
      variables: { groupId, userId, role },
      context: token
        ? {
            headers: {
              authorization: `Bearer ${token}`,
            },
          }
        : undefined,
    });
    return data?.inviteGroupMember;
  },

  respondToInvitation: async (
    invitationId: string,
    action: "ACCEPT" | "DECLINE",
    token: string | null = null,
    rulesAcceptance?: GroupRulesAcceptance,
  ) => {
    const { data } = await apolloClient.mutate<{ respondGroupInvitation: GroupJoinResult }>({
      mutation: RESPOND_GROUP_INVITATION_MUTATION,
      variables: { invitationId, action, rulesAcceptance },
      context: token
        ? { headers: { authorization: `Bearer ${token}` } }
        : undefined,
    });
    apolloClient.cache.evict({ fieldName: "groups" });
    apolloClient.cache.gc();
    return data?.respondGroupInvitation;
  },

  getJoinRequests: async (groupId: string, search: string, after: string | null, token?: string | null, signal?: AbortSignal) => {
    const { data } = await apolloClient.query<{ groupJoinRequestsPage: GroupPage<GroupJoinRequest> & { totalCount: number | null } }>({
      query: GROUP_JOIN_REQUESTS_QUERY,
      variables: { groupId, search, after },
      fetchPolicy: "no-cache",
      context: { queryDeduplication: false, fetchOptions: { signal }, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) },
    });
    return data.groupJoinRequestsPage;
  },

  handleJoinRequest: async (
    groupId: string,
    memberId: string,
    action: "APPROVE" | "REJECT",
    token: string | null = null,
  ) => {
    const { data } = await apolloClient.mutate<{ handleGroupJoinRequest: boolean }>({
      mutation: HANDLE_GROUP_JOIN_REQUEST_MUTATION,
      variables: { groupId, memberId, action },
      context: token
        ? { headers: { authorization: `Bearer ${token}` } }
        : undefined,
    });
    return Boolean(data?.handleGroupJoinRequest);
  },

  getPendingInvitations: async (groupId: string, search: string, after: string | null, token?: string | null, signal?: AbortSignal) => {
    const { data } = await apolloClient.query<{ groupPendingInvitationsPage: GroupPage<GroupPendingInvitation> & { totalCount: number | null } }>({
      query: GROUP_PENDING_INVITATIONS_QUERY,
      variables: { groupId, search, after },
      fetchPolicy: "no-cache",
      context: { queryDeduplication: false, fetchOptions: { signal }, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) },
    });
    return data.groupPendingInvitationsPage;
  },

  cancelInvitation: async (
    groupId: string,
    invitationId: string,
    token: string | null = null,
  ) => {
    const { data } = await apolloClient.mutate<{ cancelGroupInvitation: boolean }>({
      mutation: CANCEL_GROUP_INVITATION_MUTATION,
      variables: { groupId, invitationId },
      context: token
        ? { headers: { authorization: `Bearer ${token}` } }
        : undefined,
    });
    return Boolean(data?.cancelGroupInvitation);
  },

  getInviteLink: async (groupId: string, token: string | null = null) => {
    const { data } = await apolloClient.query<{ groupInviteLink: GroupInviteLink | null }>({
      query: GROUP_INVITE_LINK_QUERY,
      variables: { groupId },
      fetchPolicy: "network-only",
      context: token
        ? { headers: { authorization: `Bearer ${token}` } }
        : undefined,
    });
    return data?.groupInviteLink || null;
  },

  regenerateInviteLink: async (groupId: string, token: string | null = null) => {
    const { data } = await apolloClient.mutate<{ regenerateGroupInviteLink: GroupInviteLink }>({
      mutation: REGENERATE_GROUP_INVITE_LINK_MUTATION,
      variables: { groupId },
      context: token
        ? { headers: { authorization: `Bearer ${token}` } }
        : undefined,
    });
    return data?.regenerateGroupInviteLink;
  },

  revokeInviteLink: async (
    groupId: string,
    linkId?: string,
    token: string | null = null,
  ) => {
    const { data } = await apolloClient.mutate<{ revokeGroupInviteLink: boolean }>({
      mutation: REVOKE_GROUP_INVITE_LINK_MUTATION,
      variables: { groupId, linkId: linkId || undefined },
      context: token
        ? { headers: { authorization: `Bearer ${token}` } }
        : undefined,
    });
    return Boolean(data?.revokeGroupInviteLink);
  },

  getInvitePreview: async (
    slug: string,
    inviteToken: string,
    token: string | null = null,
  ) => {
    const { data } = await apolloClient.query<{ groupInvitePreview: GroupInvitePreview }>({
      query: GROUP_INVITE_PREVIEW_QUERY,
      variables: { slug, token: inviteToken },
      fetchPolicy: "network-only",
      context: token
        ? { headers: { authorization: `Bearer ${token}` } }
        : undefined,
    });
    return data?.groupInvitePreview;
  },

  acceptInviteLink: async (
    inviteToken: string,
    token: string | null = null,
    rulesAcceptance?: GroupRulesAcceptance,
  ) => {
    const { data } = await apolloClient.mutate<{ acceptGroupInviteLink: GroupJoinResult }>({
      mutation: ACCEPT_GROUP_INVITE_LINK_MUTATION,
      variables: { token: inviteToken, rulesAcceptance },
      context: token
        ? { headers: { authorization: `Bearer ${token}` } }
        : undefined,
    });
    apolloClient.cache.evict({ fieldName: "groups" });
    apolloClient.cache.gc();
    return data?.acceptGroupInviteLink;
  },

  updateGroupCover: async (
    groupId: string,
    coverImage: string,
    token: string | null = null,
  ) => {
    const { data } = await apolloClient.mutate<{ updateGroupCover: Pick<Group, "id" | "slug" | "coverImage"> }>({
      mutation: UPDATE_GROUP_COVER_MUTATION,
      variables: { groupId, coverImage },
      context: token
        ? {
            headers: {
              authorization: `Bearer ${token}`,
            },
          }
        : undefined,
    });
    return data?.updateGroupCover;
  },

  updateGroupSettings: async (
    groupId: string,
    settings: {
      name?: string;
      description?: string;
      coverImage?: string;
      avatar?: string;
      privacy?: "PUBLIC" | "PRIVATE";
      discoverability?: "VISIBLE" | "HIDDEN";
      joinMode?: "DIRECT" | "ADMIN_APPROVAL";
      requiresPostApproval?: boolean;
      challengeCreatorPolicy?: "STAFF" | "MEMBERS";
    },
    token: string | null = null,
  ) => {
    const { data } = await apolloClient.mutate<{ updateGroupSettings: Partial<Group> }>({
      mutation: UPDATE_GROUP_SETTINGS_MUTATION,
      variables: { groupId, input: settings },
      context: token
        ? {
            headers: {
              authorization: `Bearer ${token}`,
            },
          }
        : undefined,
    });
    apolloClient.cache.evict({ fieldName: "groups" });
    apolloClient.cache.gc();
    return data?.updateGroupSettings;
  },

  updateGroupLifecycle: async (
    groupId: string,
    action: "PAUSE" | "RESUME" | "ARCHIVE" | "DELETE",
    token: string | null = null,
  ) => {
    const { data } = await apolloClient.mutate<{ updateGroupLifecycle: Pick<Group, "id" | "slug" | "status" | "archivedAt" | "version"> }>({
      mutation: UPDATE_GROUP_LIFECYCLE_MUTATION,
      variables: { groupId, action },
      context: token
        ? {
            headers: {
              authorization: `Bearer ${token}`,
            },
          }
        : undefined,
    });
    apolloClient.cache.evict({ fieldName: "groups" });
    apolloClient.cache.gc();
    return data?.updateGroupLifecycle;
  },
};

export default groupsApi;
