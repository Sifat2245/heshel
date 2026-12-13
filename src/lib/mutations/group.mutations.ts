import { gql } from '@apollo/client';

export const CREATE_GROUP_MUTATION = gql`
  mutation CreateGroup($name: String!, $description: String, $privacy: String, $joinMode: String, $coverImage: String, $avatar: String, $invitedUserIds: [ID!]) {
    createGroup(name: $name, description: $description, privacy: $privacy, joinMode: $joinMode, coverImage: $coverImage, avatar: $avatar, invitedUserIds: $invitedUserIds) {
      id
      name
      slug
      description
      coverImage
      avatar
      privacy
      joinMode
      createdById
      createdBy {
        id
        name
        image
      }
      membersCount
      isMember
      myMembershipStatus
      currentUserRole
      canModerate
    }
  }
`;

export const JOIN_GROUP_MUTATION = gql`
  mutation JoinGroup($groupId: ID!, $rulesAcceptance: GroupRulesAcceptanceInput) {
    joinGroup(groupId: $groupId, rulesAcceptance: $rulesAcceptance) {
      success
      isApproved
      status
      groupSlug
    }
  }
`;

export const LEAVE_GROUP_MUTATION = gql`
  mutation LeaveGroup($groupId: ID!) {
    leaveGroup(groupId: $groupId)
  }
`;

export const UPDATE_GROUP_MEMBER_ROLE_MUTATION = gql`
  mutation UpdateGroupMemberRole($groupId: ID!, $memberId: ID!, $role: String!) {
    updateGroupMemberRole(groupId: $groupId, memberId: $memberId, role: $role) {
      id
      userId
      role
      isApproved
      user {
        id
        name
        image
      }
    }
  }
`;

export const REMOVE_GROUP_MEMBER_MUTATION = gql`
  mutation RemoveGroupMember($groupId: ID!, $memberId: ID!) {
    removeGroupMember(groupId: $groupId, memberId: $memberId)
  }
`;

export const BAN_GROUP_MEMBER_MUTATION = gql`
  mutation BanGroupMember($groupId: ID!, $memberId: ID!) {
    banGroupMember(groupId: $groupId, memberId: $memberId)
  }
`;

export const UNBAN_GROUP_MEMBER_MUTATION = gql`
  mutation UnbanGroupMember($groupId: ID!, $banId: ID!) {
    unbanGroupMember(groupId: $groupId, banId: $banId)
  }
`;

export const ADD_GROUP_MEMBER_MUTATION = gql`
  mutation AddGroupMember($groupId: ID!, $userId: ID!, $role: String) {
    addGroupMember(groupId: $groupId, userId: $userId, role: $role) {
      id
      userId
      role
      isApproved
      user {
        id
        name
        image
      }
    }
  }
`;

export const INVITE_GROUP_MEMBER_MUTATION = gql`
  mutation InviteGroupMember($groupId: ID!, $userId: ID!, $role: String) {
    inviteGroupMember(groupId: $groupId, userId: $userId, role: $role) {
      id
      groupId
      inviteeId
      role
      status
    }
  }
`;

export const RESPOND_GROUP_INVITATION_MUTATION = gql`
  mutation RespondGroupInvitation($invitationId: ID!, $action: String!, $rulesAcceptance: GroupRulesAcceptanceInput) {
    respondGroupInvitation(invitationId: $invitationId, action: $action, rulesAcceptance: $rulesAcceptance) {
      success
      isApproved
      status
      groupSlug
    }
  }
`;

export const HANDLE_GROUP_JOIN_REQUEST_MUTATION = gql`
  mutation HandleGroupJoinRequest($groupId: ID!, $memberId: ID!, $action: String!) {
    handleGroupJoinRequest(groupId: $groupId, memberId: $memberId, action: $action)
  }
`;

export const CANCEL_GROUP_INVITATION_MUTATION = gql`
  mutation CancelGroupInvitation($groupId: ID!, $invitationId: ID!) {
    cancelGroupInvitation(groupId: $groupId, invitationId: $invitationId)
  }
`;

export const REGENERATE_GROUP_INVITE_LINK_MUTATION = gql`
  mutation RegenerateGroupInviteLink($groupId: ID!) {
    regenerateGroupInviteLink(groupId: $groupId) {
      id
      groupId
      token
      isStaffLink
      useCount
      createdAt
      expiresAt
    }
  }
`;

export const REVOKE_GROUP_INVITE_LINK_MUTATION = gql`
  mutation RevokeGroupInviteLink($groupId: ID!, $linkId: ID) {
    revokeGroupInviteLink(groupId: $groupId, linkId: $linkId)
  }
`;

export const ACCEPT_GROUP_INVITE_LINK_MUTATION = gql`
  mutation AcceptGroupInviteLink($token: String!, $rulesAcceptance: GroupRulesAcceptanceInput) {
    acceptGroupInviteLink(token: $token, rulesAcceptance: $rulesAcceptance) {
      success
      isApproved
      status
      groupSlug
    }
  }
`;

export const UPDATE_GROUP_RULES_MUTATION = gql`
  mutation UpdateGroupRules($groupId: ID!, $version: Int!, $rules: [GroupRuleInput!]!) {
    updateGroupRules(groupId: $groupId, version: $version, rules: $rules) {
      rulesVersion
      rules { id title body }
    }
  }
`;

export const INVITE_GROUP_LEADERSHIP_MUTATION = gql`
  mutation InviteGroupLeadership($groupId: ID!, $userId: ID!, $role: GroupLeadershipRole!) {
    inviteGroupLeadership(groupId: $groupId, userId: $userId, role: $role) {
      id role status
    }
  }
`;

export const CANCEL_GROUP_LEADERSHIP_INVITATION_MUTATION = gql`
  mutation CancelGroupLeadershipInvitation($groupId: ID!, $invitationId: ID!) {
    cancelGroupLeadershipInvitation(groupId: $groupId, invitationId: $invitationId)
  }
`;

export const UPDATE_GROUP_COVER_MUTATION = gql`
  mutation UpdateGroupCover($groupId: ID!, $coverImage: String!) {
    updateGroupCover(groupId: $groupId, coverImage: $coverImage) {
      id
      slug
      coverImage
    }
  }
`;

export const UPDATE_GROUP_SETTINGS_MUTATION = gql`
  mutation UpdateGroupSettings($groupId: ID!, $input: UpdateGroupSettingsInput!) {
    updateGroupSettings(groupId: $groupId, input: $input) {
      id
      name
      slug
      description
      coverImage
      avatar
      privacy
      discoverability
      joinMode
      status
      requiresPostApproval
      challengeCreatorPolicy
      version
      archivedAt
      ownerId
      owner {
        id
        name
        image
      }
      createdById
      membersCount
      postsCount
      isMember
      currentUserRole
      canModerate
      pendingRequestsCount
      pendingPostsCount
    }
  }
`;

export const UPDATE_GROUP_LIFECYCLE_MUTATION = gql`
  mutation UpdateGroupLifecycle($groupId: ID!, $action: String!) {
    updateGroupLifecycle(groupId: $groupId, action: $action) {
      id
      slug
      status
      archivedAt
      version
    }
  }
`;

export const REVIEW_GROUP_POST_MUTATION = gql`
  mutation ReviewGroupPost($groupId: ID!, $postId: ID!, $decision: GroupPostReviewDecision!, $reviewToken: String) {
    reviewGroupPost(groupId: $groupId, postId: $postId, decision: $decision, reviewToken: $reviewToken)
  }
`;

export const WITHDRAW_PENDING_GROUP_POST_MUTATION = gql`
  mutation WithdrawPendingGroupPost($groupId: ID!, $postId: ID!, $reviewToken: String!) {
    withdrawPendingGroupPost(groupId: $groupId, postId: $postId, reviewToken: $reviewToken)
  }
`;

export const SET_GROUP_POST_FEATURED_MUTATION = gql`
  mutation SetGroupPostFeatured($groupId: ID!, $postId: ID!, $featured: Boolean!) {
    setGroupPostFeatured(groupId: $groupId, postId: $postId, featured: $featured)
  }
`;

export const SUBMIT_GROUP_POST_REPORT_MUTATION = gql`
  mutation SubmitGroupPostReport($postId: ID!, $reason: String!) {
    submitGroupPostReport(postId: $postId, reason: $reason)
  }
`;

export const RESOLVE_GROUP_POST_REPORT_MUTATION = gql`
  mutation ResolveGroupPostReport($groupId: ID!, $reportId: ID!, $action: GroupReportAction!) {
    resolveGroupPostReport(groupId: $groupId, reportId: $reportId, action: $action)
  }
`;

