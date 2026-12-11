export type Person = {
  id: string;
  name: string;
  image?: string;
  username?: string;
};
export type MemberRole = "ADMIN" | "MODERATOR" | "MEMBER";
export type Poll = {
  id: string;
  postId?: string;
  question: string;
  options: {
    id: string;
    pollId?: string;
    text: string;
    voterIds: string[];
    voteCount?: number;
    hasVoted?: boolean;
    voters?: Person[];
  }[];
  multiple: boolean;
  authorId: string;
  closed: boolean;
  expiresAt?: string;
  totalVotes?: number;
  createdAt?: string;
  updatedAt?: string;
};
export type PollDraft = {
  question: string;
  options: string[];
  multiple: boolean;
  expiresAt?: string;
};
export const emptyPoll = (): PollDraft => ({
  question: "",
  options: ["", ""],
  multiple: false,
});
export type Challenge = {
  id: string;
  title: string;
  description: string;
  rules: string;
  authorId: string | null;
  createdAt: string;
  endsAt?: string | null;
  closed: boolean;
  participants: string[];
  people?: { id: string; name: string; image?: string | null }[];
  entries: {
    id?: string;
    userId: string;
    recipeId: string;
    recipe?: { id: string; title?: string | null; image?: string | null };
  }[];
};
export type MemberChanges = {
  roles: Record<string, MemberRole>;
  removed: string[];
  banned: string[];
};
export type MemberAction =
  | "ADMIN"
  | "MODERATOR"
  | "MEMBER"
  | "REMOVE"
  | "BAN"
  | "UNBAN";

export function validatePoll(question: string, options: string[]) {
  const clean = options.map((text) => text.trim());
  if (question.trim().length < 8 || question.trim().length > 200)
    return "Write a question between 8 and 200 characters.";
  if (
    clean.length < 2 ||
    clean.length > 6 ||
    clean.some((text) => !text || text.length > 100)
  )
    return "Add between two and six answers, up to 100 characters each.";
  if (new Set(clean.map((text) => text.toLowerCase())).size !== clean.length)
    return "Each answer needs to be different.";
  return "";
}
export const pollEnded = (poll: Poll, now = Date.now()) =>
  poll.closed ||
  (!!poll.expiresAt && new Date(poll.expiresAt).getTime() <= now);
export const pollVoters = (poll: Poll) => [
  ...new Set((poll.options || []).flatMap((option) => option.voterIds || [])),
];
export function castVote(
  poll: Poll,
  optionId: string,
  actorId: string,
  now = Date.now(),
): Poll {
  if (!actorId || pollEnded(poll, now))
    throw new Error("Voting has ended for this poll.");
  const target = (poll.options || []).find((option) => option.id === optionId);
  if (!target) throw new Error("This answer is no longer available.");
  const targetVoterIds = target.voterIds || [];
  const selected = targetVoterIds.includes(actorId) || Boolean(target.hasVoted);

  const updatedOptions = poll.options.map((option) => {
    const currentVoterIds = option.voterIds || [];
    let nextVoterIds: string[];

    if (selected) {
      nextVoterIds =
        option.id === optionId
          ? currentVoterIds.filter((id) => id !== actorId)
          : currentVoterIds;
    } else {
      if (option.id === optionId) {
        nextVoterIds = [
          ...currentVoterIds.filter((id) => id !== actorId),
          actorId,
        ];
      } else if (!poll.multiple) {
        nextVoterIds = currentVoterIds.filter((id) => id !== actorId);
      } else {
        nextVoterIds = currentVoterIds;
      }
    }

    return {
      ...option,
      voterIds: nextVoterIds,
      voteCount: nextVoterIds.length,
      hasVoted: nextVoterIds.includes(actorId),
    };
  });

  const totalVoters = new Set(
    updatedOptions.flatMap((option) => option.voterIds),
  ).size;

  return {
    ...poll,
    totalVotes: totalVoters,
    options: updatedOptions,
  };
}
export function resolveGroup(
  group: any,
  changes: MemberChanges | undefined,
  actorId?: string,
) {
  if (!changes) return group;
  const excluded = new Set([...changes.removed, ...changes.banned]);
  const all = (group.members || []).map((member) => ({
    ...member,
    role:
      member.userId === (group.creatorId || group.createdById)
        ? "ADMIN"
        : changes.roles[member.userId] || member.role,
  }));
  const members = all.filter((member) => !excluded.has(member.userId));
  const me = members.find((member) => member.userId === actorId);
  return {
    ...group,
    members,
    bannedMembers: all.filter((member) =>
      changes.banned.includes(member.userId),
    ),
    membersCount: Math.max(
      0,
      (group.membersCount ?? all.length) -
        all.filter((member) => excluded.has(member.userId)).length,
    ),
    isMember: excluded.has(actorId) ? false : (group.isMember ?? Boolean(me)),
    currentUserRole: me?.role || group.currentUserRole || (group.createdById === actorId ? "ADMIN" : null),
    membershipRole: me?.role || group.membershipRole || group.currentUserRole || (group.createdById === actorId ? "ADMIN" : undefined),
  };
}
export function memberActions(
  group: any,
  actorId: string,
  targetId: string,
  banned = false,
): MemberAction[] {
  if (
    !actorId ||
    group.isMember === false ||
    actorId === targetId ||
    targetId === group.creatorId
  )
    return [];
  const actor = group.members?.find((member) => member.userId === actorId);
  const target = [
    ...(group.members || []),
    ...(group.bannedMembers || []),
  ].find((member) => member.userId === targetId);
  const role = actorId === group.creatorId ? "ADMIN" : actor?.role || "MEMBER";
  if (!target || !["ADMIN", "MODERATOR"].includes(role)) return [];
  if (banned)
    return role === "ADMIN" || target.role === "MEMBER" ? ["UNBAN"] : [];
  if (role === "MODERATOR")
    return target.role === "MEMBER" ? ["REMOVE", "BAN"] : [];
  if (target.role === "ADMIN" && actorId !== group.creatorId) return [];
  const actions: MemberAction[] = (
    ["ADMIN", "MODERATOR", "MEMBER"] as MemberRole[]
  ).filter((next) => next !== target.role);
  if (
    target.role === "ADMIN" &&
    group.members.filter((m) => m.role === "ADMIN").length < 2
  )
    return [];
  return [...actions, "REMOVE", "BAN"];
}
export function applyMemberAction(
  group: any,
  actorId: string,
  targetId: string,
  action: MemberAction,
  previous?: MemberChanges,
): MemberChanges {
  const current = previous || { roles: {}, removed: [], banned: [] };
  if (
    !memberActions(
      group,
      actorId,
      targetId,
      current.banned.includes(targetId),
    ).includes(action)
  )
    throw new Error("Your group role does not allow this action.");
  const result = structuredClone(current);
  if (["ADMIN", "MODERATOR", "MEMBER"].includes(action))
    result.roles[targetId] = action as MemberRole;
  else if (action === "REMOVE")
    result.removed = [...new Set([...result.removed, targetId])];
  else if (action === "BAN") {
    result.banned = [...new Set([...result.banned, targetId])];
    result.removed = [...new Set([...result.removed, targetId])];
  } else result.banned = result.banned.filter((id) => id !== targetId);
  return result;
}
export function canCreateChallenge(
  group: any,
  actorId: string,
  policy = "STAFF",
) {
  const member = group.members?.find((m) => m.userId === actorId);
  return (
    !!actorId &&
    group.isMember !== false &&
    (group.creatorId === actorId ||
      (!!member &&
        (["ADMIN", "MODERATOR"].includes(member.role) || policy === "MEMBERS")))
  );
}
export function validateChallenge(
  title: string,
  description: string,
  endsAt?: string,
  now = Date.now(),
) {
  if (title.trim().length < 5 || title.trim().length > 100)
    return "Give the challenge a title between 5 and 100 characters.";
  if (description.trim().length < 20 || description.trim().length > 1500)
    return "Describe the challenge in 20–1500 characters.";
  if (
    endsAt &&
    (!Number.isFinite(new Date(endsAt).getTime()) ||
      new Date(endsAt).getTime() <= now)
  )
    return "Choose a closing date in the future.";
  return "";
}
export const challengeEnded = (challenge: Challenge) =>
  challenge.closed ||
  (!!challenge.endsAt && new Date(challenge.endsAt).getTime() <= Date.now());
export function originalPost(post: any) {
  let current = post;
  const visited = new Set<string>();
  while (
    current?.postType === "REPOST" &&
    current.originalPost &&
    !visited.has(current.id)
  ) {
    visited.add(current.id);
    current = current.originalPost;
  }
  return current;
}
