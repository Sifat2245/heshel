import { GROUP_LEADERSHIP_INVITATIONS_QUERY_KEY } from "../hooks/group-query-keys";
import { useEffect, useId, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import {
  Shield,
  Ban,
  Search,
  Users,
  MoreHorizontal,
  UserPlus,
  UserMinus,
  Crown,
  Loader2,
} from "lucide-react";
import Avatar from "../../../components/ui/Avatar";
import { SkeletonRows } from "../../../components/ui/Skeleton";
import Modal from "../../../components/ui/Modal";
import Button from "../../../components/ui/Button";
import { useToast } from "../../../context/ToastContext";
import { useAuth } from "../../../context/AuthContext";
import groupsApi from "../api/groups.api";
import { useInvalidateGroupQueries } from "../hooks/useGroupQueries";
import InviteMemberModal from "./InviteMemberModal";
import ProfileHoverCard from "../../profile/components/ProfileHoverCard";
import { isDemoMode } from "../../../lib/demo/demo-store";
import defaultUserAvatar from "../../../assets/user-image.png";

export type GroupMemberAction = "ADMIN" | "MODERATOR" | "MEMBER" | "REMOVE" | "BAN";

const actionLabels: Record<GroupMemberAction, string> = {
  ADMIN: "Invite as admin",
  MODERATOR: "Invite as moderator",
  MEMBER: "Make regular member",
  REMOVE: "Remove from group",
  BAN: "Ban member",
};

const actionExplanations: Record<GroupMemberAction, string> = {
  ADMIN:
    "They’ll receive an invitation. If they accept, they can manage group settings, member approvals, posts, and roles.",
  MODERATOR:
    "They’ll receive an invitation. If they accept, they can review posts, manage discussions, and remove regular members.",
  MEMBER:
    "This person will remain a regular member without management permissions.",
  REMOVE:
    "They will be removed from the group and will need to rejoin to participate.",
  BAN:
    "This removes the member and blocks them from rejoining until a group staff member lifts the ban.",
};

function MemberOptions({
  userId,
  name,
  actions,
  unavailableReason,
  onSelect,
}: {
  userId: string;
  name: string;
  actions: GroupMemberAction[];
  unavailableReason: string;
  onSelect: (action: GroupMemberAction) => void;
}) {
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const menu = menuRef.current;
    if (!isOpen || !menu) return;

    const closeOnScroll = (event: Event) => {
      if (!event.composedPath().includes(menu)) menu.hidePopover();
    };
    const closeOnResize = () => menu.hidePopover();
    window.addEventListener("scroll", closeOnScroll, true);
    window.addEventListener("resize", closeOnResize);
    return () => {
      window.removeEventListener("scroll", closeOnScroll, true);
      window.removeEventListener("resize", closeOnResize);
    };
  }, [isOpen]);

  function positionMenu(button: HTMLButtonElement) {
    const menu = menuRef.current;
    if (!menu) return;

    const anchor = button.getBoundingClientRect();
    const gap = 8;
    const menuWidth = Math.min(224, window.innerWidth - gap * 2);
    const spaceAbove = anchor.top - gap * 2;
    const spaceBelow = window.innerHeight - anchor.bottom - gap * 2;
    const openAbove = spaceBelow < 176 && spaceAbove > spaceBelow;

    menu.style.left = `${Math.max(gap, Math.min(anchor.right - menuWidth, window.innerWidth - menuWidth - gap))}px`;
    menu.style.top = openAbove ? "auto" : `${anchor.bottom + gap}px`;
    menu.style.bottom = openAbove ? `${window.innerHeight - anchor.top + gap}px` : "auto";
    menu.style.maxHeight = `${Math.max(0, openAbove ? spaceAbove : spaceBelow)}px`;
  }

  return (
    <div className="shrink-0">
      <button
        type="button"
        aria-label={`Member options for ${name}`}
        aria-controls={menuId}
        aria-expanded={isOpen}
        popoverTarget={menuId}
        onClick={(event) => positionMenu(event.currentTarget)}
        className="p-2 rounded-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition cursor-pointer"
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </button>
      <div
        id={menuId}
        ref={menuRef}
        popover="auto"
        onToggle={(event) => {
          const open = event.newState === "open";
          setIsOpen(open);
          if (open) event.currentTarget.querySelector("a")?.focus({ preventScroll: true });
        }}
        className="fixed inset-auto m-0 w-56 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 text-sm shadow-lg dark:border-gray-700 dark:bg-[#242526]"
      >
        <Link
          to={`/profile/${userId}`}
          onClick={() => menuRef.current?.hidePopover()}
          className="block rounded-lg px-3 py-2.5 font-semibold text-gray-800 hover:bg-gray-100 focus-visible:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800 dark:focus-visible:bg-gray-800"
        >
          View profile
        </Link>
        {actions.map((action) => (
          <button
            type="button"
            key={action}
            onClick={() => {
              menuRef.current?.hidePopover();
              onSelect(action);
            }}
            className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-left font-semibold ${
              action === "REMOVE" || action === "BAN"
                ? "text-red-600 hover:bg-red-50 focus-visible:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30 dark:focus-visible:bg-red-950/30"
                : "text-gray-800 hover:bg-gray-100 focus-visible:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800 dark:focus-visible:bg-gray-800"
            }`}
          >
            {action === "BAN" ? <Ban size={16} aria-hidden="true" /> : action === "REMOVE"
              ? <UserMinus size={16} aria-hidden="true" />
              : <Shield size={16} aria-hidden="true" className="text-[#e02f21]" />}
            {actionLabels[action]}
          </button>
        ))}
        {!actions.length && (
          <p className="px-3 py-2 text-xs text-gray-500 dark:text-gray-400">
            {unavailableReason}
          </p>
        )}
      </div>
    </div>
  );
}

export default function GroupMembersTab({
  group,
  onMembersChanged,
}: {
  group: any;
  onMembersChanged?: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const {
    updateMemberRoleInGroup,
    removeMemberFromGroup,
    invalidateGroupDetail,
    invalidateAllGroups,
  } = useInvalidateGroupQueries();

  const [search, setSearch] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | "ADMINS" | "MODERATORS">("ALL");
  const [selected, setSelected] = useState<any>(null);
  const [action, setAction] = useState<GroupMemberAction | null>(null);
  const [loadingAction, setLoadingAction] = useState(false);
  const [isInviteOpen, setIsInviteOpen] = useState(false);

  const creatorId = group.createdById || group.createdBy?.id || group.creatorId;
  const ownerId = group.ownerId || creatorId;
  const isOwner = Boolean(user?.id && user.id === ownerId);
  const demo = isDemoMode();
  const previewMembers = group.members || [];

  useEffect(() => {
    const timer = window.setTimeout(() => setMemberSearch(search.trim()), 180);
    return () => window.clearTimeout(timer);
  }, [search]);

  const memberQuery = useInfiniteQuery({
    queryKey: ["groupMembers", group.id, user?.id, memberSearch, filter],
    queryFn: ({ pageParam, signal }) => groupsApi.getMembers({
      groupId: group.id,
      after: pageParam ?? undefined,
      search: memberSearch || undefined,
      role: filter === "ADMINS" ? "ADMIN" : filter === "MODERATORS" ? "MODERATOR" : undefined,
    }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page, _pages, _pageParam, pageParams) =>
      page.endCursor && !pageParams.includes(page.endCursor) ? page.endCursor : undefined,
    enabled: Boolean(group.id && !demo),
  });
  const memberCounts = memberQuery.data?.pages[0];
  const totalMembers = group.membersCount ?? memberCounts?.totalCount ?? previewMembers.length;
  const members = demo ? previewMembers : memberQuery.data?.pages.flatMap((page) => page.nodes) ?? [];
  const isSearching = !demo && (memberQuery.isPending || search.trim() !== memberSearch);

  const myMemberRecord = previewMembers.find(
    (m: any) => m.userId === user?.id || m.user?.id === user?.id
  );
  const viewerRole = isOwner
    ? "ADMIN"
    : group.currentUserRole || myMemberRecord?.role || "MEMBER";
  const isAdmin = isOwner || viewerRole === "ADMIN";
  const isModerator = viewerRole === "MODERATOR";

  const visibleMembers = !demo ? members : members.filter((member: any) => {
    const nameMatch = `${member.user?.name || ""} ${member.user?.username || ""}`
      .toLowerCase()
      .includes(search.toLowerCase());

    if (!nameMatch) return false;

    const isMemberCreator = (member.userId || member.user?.id) === creatorId;
    const effectiveRole = isMemberCreator ? "ADMIN" : member.role;

    if (filter === "ADMINS") return effectiveRole === "ADMIN";
    if (filter === "MODERATORS") return effectiveRole === "MODERATOR";
    return true;
  });

  function close() {
    setSelected(null);
    setAction(null);
  }

  // Determine possible actions on a target member
  function getAvailableActions(target: any): GroupMemberAction[] {
    if (!target || !user || group.status === "ARCHIVED") return [];
    const targetUserId = target.userId || target.user?.id;
    if (targetUserId === user.id) return []; // Cannot manage own role here
    if (targetUserId === ownerId) return [];

    const targetRole = target.role || "MEMBER";

    if (isAdmin) {
      if (targetRole === "ADMIN" && !isOwner) return [];
      const actions: GroupMemberAction[] = [];
      if (targetRole !== "ADMIN") actions.push("ADMIN");
      if (targetRole !== "MODERATOR") actions.push("MODERATOR");
      if (targetRole !== "MEMBER") actions.push("MEMBER");
      actions.push("REMOVE", "BAN");
      return actions;
    }

    if (isModerator) {
      // Moderators can only remove regular members
      if (targetRole === "MEMBER") {
        return ["REMOVE", "BAN"];
      }
    }

    return [];
  }

  async function execute() {
    if (!selected || !action || !group?.id) return;
    setLoadingAction(true);

    const targetMemberId = selected.id;
    const targetName = selected.user?.name || "Member";

    try {
      if (action === "BAN") {
        await groupsApi.banMember(group.id, targetMemberId);
        removeMemberFromGroup(group.id, targetMemberId);
        invalidateAllGroups();
        void queryClient.invalidateQueries({ queryKey: ["groupBans", group.id] });
        notify.success(`${targetName} was banned from the group.`);
      } else if (action === "REMOVE") {
        await groupsApi.removeMember(group.id, targetMemberId);
        removeMemberFromGroup(group.id, targetMemberId);
        notify.success(`${targetName} removed from group.`);
      } else if (action === "MEMBER") {
        await groupsApi.updateMemberRole(group.id, targetMemberId, "MEMBER");
        updateMemberRoleInGroup(group.id, targetMemberId, "MEMBER");
        notify.success(`${targetName} is now a regular member.`);
      } else {
        await groupsApi.inviteLeadership(group.id, selected.userId || selected.user?.id, action);
        notify.success(`Invitation sent to ${targetName}.`);
      }

      invalidateGroupDetail(group.slug || group.id);
      void queryClient.invalidateQueries({ queryKey: ["groupMembers", group.id] });
      void queryClient.invalidateQueries({ queryKey: [GROUP_LEADERSHIP_INVITATIONS_QUERY_KEY, group.id] });
      close();
      onMembersChanged?.();
    } catch (err: any) {
      notify.error(err.message || "Could not update this member.");
    } finally {
      setLoadingAction(false);
    }
  }

  return (
    <section className="bg-white dark:bg-[#242526] rounded-2xl p-4 sm:p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-4">
      {/* Header */}
      <div className="flex justify-between items-center gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            Members{" "}
            <span className="text-gray-500 dark:text-gray-400 font-normal text-base">
              ({totalMembers})
            </span>
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            People who belong to this foodie community
          </p>
        </div>

        {group.isMember && (
          <Button
            size="xs"
            onClick={() => setIsInviteOpen(true)}
            className="bg-[#e02f21] hover:bg-[#c92518] text-white font-bold px-3.5 rounded-xl shadow-xs cursor-pointer"
          >
            <UserPlus size={15} />
            <span>Add member</span>
          </Button>
        )}
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search size={16} className="absolute left-3.5 top-3.5 text-gray-400" />
        <input
          type="search"
          aria-label="Search group members"
          placeholder="Find a member..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#3a3b3c] text-sm focus:outline-hidden focus:border-[#e02f21] transition"
        />
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-100 dark:border-gray-800 pb-3">
        {[
          { id: "ALL", label: `All (${totalMembers})` },
          {
            id: "ADMINS",
            label: `Admins (${memberCounts?.adminsCount ?? (demo
              ? members.filter((m: any) => (m.userId || m.user?.id) === creatorId || m.role === "ADMIN").length
              : "…")})`,
          },
          {
            id: "MODERATORS",
            label: `Moderators (${memberCounts?.moderatorsCount ?? (demo
              ? members.filter((m: any) => (m.userId || m.user?.id) !== creatorId && m.role === "MODERATOR").length
              : "…")})`,
          },
        ].map((item) => (
          <button
            type="button"
            key={item.id}
            onClick={() => setFilter(item.id as any)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              filter === item.id
                ? "bg-red-50 dark:bg-red-950/40 text-[#e02f21] font-bold"
                : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Member List */}
      <div className="divide-y divide-gray-100 dark:divide-gray-800">
        {!isSearching && visibleMembers.map((member: any) => {
          const memberUserId = member.userId || member.user?.id;
          const isMemberCreator = memberUserId === creatorId;
          const isMemberOwner = memberUserId === ownerId;
          const isSelf = memberUserId === user?.id;
          const memberRole = isMemberOwner ? "ADMIN" : member.role || "MEMBER";

          return (
            <div
              key={member.id || memberUserId}
              className="flex items-center justify-between gap-3 py-3"
            >
              <ProfileHoverCard
                userId={memberUserId}
                initialUser={member.user}
                className="flex-1 min-w-0"
              >
                <Link
                  to={`/profile/${memberUserId}`}
                  className="flex items-center gap-3 w-full min-w-0 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800/50 p-1.5 transition"
                >
                <Avatar
                  src={member.user?.image || defaultUserAvatar}
                  alt={member.user?.name || "Member"}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm truncate text-gray-900 dark:text-gray-100">
                      {member.user?.name || "Anonymous Chef"}
                    </span>
                    {isSelf && (
                      <span className="text-meta font-medium text-gray-400">
                        (you)
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    {isMemberOwner ? (
                      <span className="inline-flex items-center gap-1 text-meta font-bold px-2 py-0.5 rounded-md bg-red-50 dark:bg-red-950/40 text-[#e02f21]">
                        <Crown size={12} />
                        Group owner
                      </span>
                    ) : memberRole === "ADMIN" ? (
                      <span className="inline-flex items-center gap-1 text-meta font-bold px-2 py-0.5 rounded-md bg-red-50 dark:bg-red-950/40 text-[#e02f21]">
                        <Shield size={12} />
                        Admin
                      </span>
                    ) : memberRole === "MODERATOR" ? (
                      <span className="inline-flex items-center gap-1 text-meta font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
                        <Shield size={12} />
                        Moderator
                      </span>
                    ) : (
                      <span className="text-xs text-gray-400">
                        @{member.user?.username || "cook"}
                      </span>
                    )}
                    {isMemberCreator && !isMemberOwner && <span className="text-xs text-gray-500">Group creator</span>}
                  </div>
                </div>
                </Link>
              </ProfileHoverCard>

              <MemberOptions
                userId={memberUserId}
                name={member.user?.name || "Member"}
                actions={getAvailableActions(member)}
                unavailableReason={
                  isMemberOwner
                    ? "The group owner's role and membership are protected."
                    : isSelf
                      ? "You cannot change your own role here."
                      : "You do not have administrative permissions to change this member's status."
                }
                onSelect={(nextAction) => {
                  setSelected(member);
                  setAction(nextAction);
                }}
              />
            </div>
          );
        })}
      </div>

      {isSearching && <SkeletonRows label="Loading group members" count={4} />}
      {memberQuery.isFetchingNextPage && <SkeletonRows label="Loading more group members" count={2} />}
      {memberQuery.isError && (
        <button type="button" className="text-sm font-semibold text-[#e02f21] hover:underline"
          onClick={() => void (memberQuery.isFetchNextPageError ? memberQuery.fetchNextPage() : memberQuery.refetch())}
        >
          Couldn’t load members. Try again
        </button>
      )}
      {memberQuery.hasNextPage && !memberQuery.isError && !isSearching && !memberQuery.isFetchingNextPage && (
        <button type="button" className="text-sm font-semibold text-[#e02f21] hover:underline disabled:opacity-60"
          onClick={() => void memberQuery.fetchNextPage({ cancelRefetch: false })}
        >
          View more members
        </button>
      )}
      {!isSearching && !memberQuery.isError && !visibleMembers.length && (
        <div className="py-12 text-center text-sm text-gray-400 dark:text-gray-500 space-y-1">
          <Users size={32} className="mx-auto text-gray-300 dark:text-gray-600 mb-2" />
          <p>No members match your search.</p>
        </div>
      )}

      {selected && action && (
        <Modal
          isOpen
          onClose={close}
          title={`${actionLabels[action]}?`}
          maxWidth="max-w-sm"
        >
          <div className="space-y-4 p-4 sm:p-5">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {selected.user?.name}
              </p>
              <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {actionExplanations[action]}
              </p>
            </div>

            <div className="flex justify-end gap-2 border-t border-gray-100 pt-2 dark:border-gray-800">
              <Button
                variant="secondary"
                disabled={loadingAction}
                onClick={close}
                className="cursor-pointer px-3.5 py-2 text-xs"
              >
                Cancel
              </Button>
              <Button
                disabled={loadingAction}
                onClick={execute}
                className={`cursor-pointer px-4 py-2 text-xs font-bold text-white ${
                  action === "REMOVE" || action === "BAN"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-[#e02f21] hover:bg-[#c92518]"
                }`}
              >
                {loadingAction ? <Loader2 size={14} className="animate-spin" /> : action === "BAN" ? "Ban member" : action === "ADMIN" || action === "MODERATOR" ? "Send invitation" : "Confirm"}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Invite / Add Member Modal */}
      <InviteMemberModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        group={group}
      />
    </section>
  );
}
