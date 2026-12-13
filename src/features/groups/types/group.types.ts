import { User } from "../../auth/types/auth.types";

export type GroupPrivacy = "PUBLIC" | "PRIVATE";

export type GroupJoinMode = "DIRECT" | "ADMIN_APPROVAL";

export type GroupMemberRole = "ADMIN" | "MODERATOR" | "MEMBER";
export type GroupLeadershipRole = "ADMIN" | "MODERATOR" | "OWNER";
export interface GroupRule { id: string; title: string; body: string }
export interface GroupRuleSet { rulesVersion: number; rules: GroupRule[] }
export interface GroupRulesAcceptance { version: number; ruleIds: string[] }
export type GroupPostReviewDecision = "APPROVE" | "REJECT";
export type GroupReportAction = "RESOLVE" | "DISMISS" | "REMOVE_POST";

export interface GroupPostReportsPage {
  nodes: {
    id: string;
    createdAt: string;
    reportCount: number;
    reasons: { text: string; count: number }[];
    author: { id: string; name: string; memberId: string | null } | null;
    post: { id: string; title: string | null; caption: string | null; authorName: string } | null;
  }[];
  endCursor: string | null;
}

export interface PendingGroupPost {
  id: string;
  originalPostId: string | null;
  postType: string;
  title: string | null;
  caption: string | null;
  image: string | null;
  images: string[];
  ingredients: string[];
  instructions: string[];
  createdAt: string;
  author: { id: string; name: string; image: string | null };
  isEdit: boolean;
  reviewToken: string;
  preparationTime?: number | null;
  servings?: number | null;
  cuisine?: string | null;
  mentionedUsers?: { id: string; name: string; image?: string | null }[];
  taggedUsers?: { id: string; name: string; image?: string | null }[];
  poll?: { question: string; options: { text: string }[]; multiple?: boolean; expiresAt?: string | null } | null;
}

export interface PendingGroupPostsPage {
  nodes: PendingGroupPost[];
  endCursor: string | null;
}

export interface GroupMember {
  id: string;
  groupId: string;
  userId: string;
  role: GroupMemberRole;
  user?: User;
}

export interface GroupMembersPage {
  nodes: GroupMember[];
  endCursor: string | null;
  totalCount: number | null;
  adminsCount: number | null;
  moderatorsCount: number | null;
}

export interface GroupBansPage {
  nodes: {
    id: string;
    createdAt: string;
    canUnban: boolean;
    user: { id: string; name: string; image?: string | null; username?: string | null };
  }[];
  endCursor: string | null;
}

export interface GroupPendingInviteSummary {
  id: string;
  role: string;
  requiresAdminApproval?: boolean;
  createdAt?: string;
  inviter?: { id: string; name: string; image?: string | null } | null;
}

export interface GroupInviteLink {
  id: string;
  groupId: string;
  token: string;
  isStaffLink: boolean;
  useCount: number;
  createdAt: string;
  expiresAt?: string | null;
}

export interface GroupInvitePreview {
  valid: boolean;
  reason?: string | null;
  isStaffInvite?: boolean;
  requiresAdminApproval?: boolean;
  membershipStatus?: "APPROVED" | "PENDING" | "NONE";
  joinMode?: GroupJoinMode;
  inviter?: { id: string; name: string; image?: string | null } | null;
  group?: {
    id: string;
    name: string;
    slug: string;
    privacy: GroupPrivacy;
    avatar?: string | null;
    coverImage?: string | null;
    membersCount?: number;
    rulesVersion: number;
    rules: GroupRule[];
  } | null;
}

export interface GroupJoinRequest {
  id: string;
  groupId: string;
  userId: string;
  role: string;
  isApproved: boolean;
  createdAt: string;
  acceptedRulesVersion?: number | null;
  acceptedRulesAt?: string | null;
  user?: { id: string; name: string; image?: string | null; bio?: string | null } | null;
}

export interface GroupPendingInvitation {
  id: string;
  groupId: string;
  inviterId: string;
  inviteeId: string;
  role: string;
  status: string;
  createdAt: string;
  inviter?: { id: string; name: string; image?: string | null } | null;
  invitee?: { id: string; name: string; image?: string | null } | null;
}

export interface Group {
  id: string;
  name: string;
  slug: string;
  description?: string;
  coverImage?: string | null;
  avatar?: string | null;
  privacy: GroupPrivacy;
  discoverability?: "VISIBLE" | "HIDDEN";
  joinMode?: GroupJoinMode;
  status?: "ACTIVE" | "PAUSED" | "ARCHIVED" | "DELETED";
  requiresPostApproval?: boolean;
  challengeCreatorPolicy?: "STAFF" | "MEMBERS";
  version?: number;
  rulesVersion?: number;
  rules?: GroupRule[];
  archivedAt?: string | null;
  membersCount: number;
  postsCount?: number;
  ownerId?: string | null;
  owner?: { id: string; name: string; image?: string | null } | null;
  creatorId?: string;
  createdById?: string;
  createdBy?: { id: string; name: string; image?: string | null };
  isMember?: boolean;
  myMembershipStatus?: "APPROVED" | "PENDING" | "NONE";
  myPendingInvite?: GroupPendingInviteSummary | null;
  currentUserRole?: GroupMemberRole | string | null;
  canModerate?: boolean;
  pendingRequestsCount?: number;
  pendingPostsCount?: number;
  myPendingPostsCount?: number;
  bannedMembersCount?: number;
  pendingGroupReportsCount?: number;
  isBannedFromGroup?: boolean;
  members?: GroupMember[];
  lastActive?: string;
  createdAt: string;
}

export type GroupPreview = Pick<Group,
  "id" | "slug" | "name" | "avatar" | "coverImage" | "privacy" | "discoverability" |
  "status" | "membersCount" | "isMember" | "myMembershipStatus" | "isBannedFromGroup"
> & {
  myPendingInvite?: { id: string } | null;
  members?: { user?: { id: string; name: string; image?: string | null } | null }[] | null;
};

export interface CreateGroupPayload {
  name: string;
  description?: string;
  privacy?: GroupPrivacy | string;
  joinMode?: GroupJoinMode | string;
  coverImage?: string | null;
  avatar?: string | null;
  requiresPostApproval?: boolean;
  invitedUserIds?: string[];
}


export interface PendingLeadershipInvitation {
  id: string;
  role: GroupLeadershipRole;
  createdAt: string;
  invitee: { id: string; name: string; image?: string | null };
  inviter: { id: string; name: string };
}

export interface GroupPage<T> {
  nodes: T[];
  endCursor: string | null;
}
