import React, { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { UserPlus, Search, Check, X, Loader2, Mail, Trash2 } from "lucide-react";
import Avatar from "../../../../../components/ui/Avatar";
import { SkeletonRows } from "../../../../../components/ui/Skeleton";
import Button from "../../../../../components/ui/Button";
import { useAuth } from "../../../../../context/AuthContext";
import { useToast } from "../../../../../context/ToastContext";
import groupsApi from "../../../api/groups.api";
import { useDebouncedGroupSearch } from "../../../hooks/useGroupQueries";
import { GROUP_JOIN_REQUESTS_QUERY_KEY, GROUP_PENDING_INVITATIONS_QUERY_KEY } from "../../../hooks/group-query-keys";

interface MemberRequestsPanelProps {
  group: any;
  pendingCount: number;
  token?: string | null;
  onUpdated?: () => void;
}

export const MemberRequestsPanel: React.FC<MemberRequestsPanelProps> = ({
  group,
  pendingCount,
  token,
  onUpdated,
}) => {
  const { notify } = useToast();
  const [subTab, setSubTab] = useState<"REQUESTS" | "INVITATIONS">("REQUESTS");
  const [search, setSearch] = useState("");

  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const archived = group.status === "ARCHIVED";
  const q = useDebouncedGroupSearch(search);
  const requestsKey = [GROUP_JOIN_REQUESTS_QUERY_KEY, group.id];
  const invitationsKey = [GROUP_PENDING_INVITATIONS_QUERY_KEY, group.id];
  const requests = useInfiniteQuery({
    queryKey: [...requestsKey, user?.id, q],
    queryFn: ({ pageParam, signal }) => groupsApi.getJoinRequests(group.id, q, pageParam, token, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.endCursor ?? undefined,
    enabled: Boolean(group.id && user?.id && subTab === "REQUESTS"),
  });
  const invitations = useInfiniteQuery({
    queryKey: [...invitationsKey, user?.id, q],
    queryFn: ({ pageParam, signal }) => groupsApi.getPendingInvitations(group.id, q, pageParam, token, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.endCursor ?? undefined,
    enabled: Boolean(group.id && user?.id && subTab === "INVITATIONS"),
  });
  const activeQuery = subTab === "REQUESTS" ? requests : invitations;
  const loading = activeQuery.isPending || search.trim() !== q;
  const filteredRequests = requests.data?.pages.flatMap((page) => page.nodes) ?? [];
  const filteredInvitations = invitations.data?.pages.flatMap((page) => page.nodes) ?? [];
  const requestTotal = requests.data?.pages[0]?.totalCount;
  const invitationTotal = invitations.data?.pages[0]?.totalCount;
  const activeTotal = subTab === "REQUESTS" ? requestTotal : invitationTotal;

  const handleRequestAction = async (
    memberId: string,
    action: "APPROVE" | "REJECT",
  ) => {
    if (archived) return;
    setBusyId(memberId);
    try {
      if (!await groupsApi.handleJoinRequest(group.id, memberId, action, token || null)) {
        throw new Error("This join request is no longer pending.");
      }
      if (action === "APPROVE") {
        notify.success("Member request approved!", "Approved", true);
      } else {
        notify.info("Member request declined");
      }
      onUpdated?.();
    } catch (err: any) {
      notify.error(err?.message || "Could not process request.");
    } finally {
      await queryClient.invalidateQueries({ queryKey: requestsKey });
      setBusyId(null);
    }
  };

  const handleCancelInvite = async (invitationId: string) => {
    setBusyId(invitationId);
    try {
      const cancelled = await groupsApi.cancelInvitation(group.id, invitationId, token || null);
      notify.info(cancelled ? "Invitation cancelled" : "This invitation is no longer pending.");
    } catch (err: any) {
      notify.error(err?.message || "Could not cancel invitation.");
    } finally {
      await queryClient.invalidateQueries({ queryKey: invitationsKey });
      setBusyId(null);
    }
  };

  const joinMode = group?.joinMode === "ADMIN_APPROVAL" ? "ADMIN_APPROVAL" : "DIRECT";

  return (
    <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 sm:p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-4">
      {archived && <p className="text-sm text-gray-500 dark:text-gray-400">Unarchive this group to review join requests.</p>}
      {/* Sub-tabs */}
      <div className="flex items-center gap-2 border-b border-gray-100 dark:border-gray-800 pb-3">
        <button
          type="button"
          onClick={() => setSubTab("REQUESTS")}
          className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-2 ${
            subTab === "REQUESTS"
              ? "bg-red-50 text-[#e02f21] dark:bg-red-950/50"
              : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
          }`}
        >
          <span>Join requests</span>
          <span className="px-2 py-0.5 rounded-full text-[11px] bg-white dark:bg-[#242526] border border-gray-200 dark:border-gray-700">
            {!q ? requestTotal ?? pendingCount : pendingCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("INVITATIONS")}
          className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-2 ${
            subTab === "INVITATIONS"
              ? "bg-red-50 text-[#e02f21] dark:bg-red-950/50"
              : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
          }`}
        >
          <span>Sent invitations</span>
          {!q && invitationTotal != null && (
            <span className="px-2 py-0.5 rounded-full text-meta bg-white dark:bg-[#242526] border border-gray-200 dark:border-gray-700">
              {invitationTotal}
            </span>
          )}
        </button>
      </div>

      {/* Search bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              subTab === "REQUESTS"
                ? "Search member requests by name..."
                : "Search pending invitations by name..."
            }
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#3a3b3c] text-sm focus:outline-none focus:border-[#e02f21]"
          />
        </div>
        {!loading && activeTotal != null && (
          <span className="shrink-0 text-xs font-semibold text-gray-500 dark:text-gray-400">
            {activeTotal} {subTab === "REQUESTS" ? "waiting" : "invited"}
          </span>
        )}
      </div>

      {loading ? (
        <SkeletonRows label={subTab === "REQUESTS" ? "Loading join requests" : "Loading sent invitations"} action />
      ) : activeQuery.isError && !activeQuery.data ? null : subTab === "REQUESTS" ? (
        filteredRequests.length > 0 ? (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {filteredRequests.map((req) => (
              <div
                key={req.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Link to={`/profile/${req.userId}`} className="shrink-0">
                    <Avatar
                      src={req.user?.image}
                      alt={req.user?.name || "Member"}
                      size="md"
                    />
                  </Link>
                  <div className="min-w-0">
                    <Link
                      to={`/profile/${req.userId}`}
                      className="font-bold text-sm text-gray-900 dark:text-white hover:underline block truncate"
                    >
                      {req.user?.name || "Unknown user"}
                    </Link>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                      {req.user?.bio ||
                        `Requested ${new Date(req.createdAt).toLocaleDateString()}`}
                    </p>
                    {req.acceptedRulesAt && (
                      <p className="text-xs text-gray-500 dark:text-gray-400">Agreed to the group rules</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={archived || Boolean(busyId)}
                    onClick={() => handleRequestAction(req.id, "APPROVE")}
                    className="px-3.5 py-2 rounded-xl bg-[#e02f21] hover:bg-[#c92518] text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                  >
                    {busyId === req.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Check size={14} />
                    )}
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={archived || Boolean(busyId)}
                    onClick={() => handleRequestAction(req.id, "REJECT")}
                    className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-[#3a3b3c] dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                  >
                    <X size={14} />
                    <span>Decline</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-12 text-center space-y-2 border border-dashed border-gray-200 dark:border-gray-700 rounded-2xl">
            <UserPlus
              size={34}
              className="mx-auto text-gray-300 dark:text-gray-600"
            />
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              {q ? "No requests match your search" : "No pending member requests"}
            </h3>
            {!q && (
              <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto">
                {joinMode === "ADMIN_APPROVAL"
                  ? "When someone requests to join or accepts a regular member's invite, you can approve or decline them here."
                  : "This group is set to Direct Join, so people join immediately without waiting for approval."}
              </p>
            )}
          </div>
        )
      ) : filteredInvitations.length > 0 ? (
        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          {filteredInvitations.map((inv) => (
            <div
              key={inv.id}
              className="py-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Link to={`/profile/${inv.inviteeId}`} className="shrink-0">
                  <Avatar
                    src={inv.invitee?.image}
                    alt={inv.invitee?.name || "Invited user"}
                    size="md"
                  />
                </Link>
                <div className="min-w-0">
                  <Link
                    to={`/profile/${inv.inviteeId}`}
                    className="font-bold text-sm text-gray-900 dark:text-white hover:underline block truncate"
                  >
                    {inv.invitee?.name || "Unknown user"}
                  </Link>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                    Invited by {inv.inviter?.name || "member"} •{" "}
                    {new Date(inv.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => handleCancelInvite(inv.id)}
                className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-rose-50 hover:text-rose-600 dark:bg-[#3a3b3c] dark:hover:bg-rose-950/40 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60 shrink-0"
              >
                {busyId === inv.id ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Trash2 size={13} />
                )}
                <span>Revoke</span>
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-12 text-center space-y-2 border border-dashed border-gray-200 dark:border-gray-700 rounded-2xl">
          <Mail
            size={34}
            className="mx-auto text-gray-300 dark:text-gray-600"
          />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            {q ? "No invitations match your search" : "No pending invitations"}
          </h3>
          {!q && (
            <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto">
              Invitations awaiting a response appear here.
            </p>
          )}
        </div>
      )}
      {!loading && activeQuery.isError && (
        <button type="button" className="text-sm font-semibold text-[#e02f21] hover:underline"
          onClick={() => void (activeQuery.isFetchNextPageError ? activeQuery.fetchNextPage() : activeQuery.refetch())}>
          Couldn’t load {subTab === "REQUESTS" ? "join requests" : "invitations"}. Try again
        </button>
      )}
      {!loading && !activeQuery.isError && activeQuery.hasNextPage && (
        <Button size="sm" variant="secondary" loading={activeQuery.isFetchingNextPage}
          onClick={() => void activeQuery.fetchNextPage({ cancelRefetch: false })}>
          See more {subTab === "REQUESTS" ? "requests" : "invitations"}
        </Button>
      )}
    </div>
  );
};

export default MemberRequestsPanel;
