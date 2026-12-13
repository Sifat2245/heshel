import { useState } from "react";
import { Link } from "react-router";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import Avatar from "../../../../../components/ui/Avatar";
import Button from "../../../../../components/ui/Button";
import { ReviewQueueSkeleton } from "../../../../../components/ui/Skeleton";
import { useAuth } from "../../../../../context/AuthContext";
import { useToast } from "../../../../../context/ToastContext";
import groupsApi from "../../../api/groups.api";
import { GROUP_LEADERSHIP_INVITATIONS_QUERY_KEY } from "../../../hooks/group-query-keys";

const roleLabels = { ADMIN: "Admin", MODERATOR: "Moderator", OWNER: "Group owner" };

export default function LeadershipInvitations({ groupId, token }: { groupId: string; token?: string | null }) {
  const { user } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const queryKey = [GROUP_LEADERSHIP_INVITATIONS_QUERY_KEY, groupId, user?.id];
  const invitations = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => groupsApi.getLeadershipInvitations(groupId, pageParam, token, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.endCursor ?? undefined,
    enabled: Boolean(user?.id),
  });
  const pending = invitations.data?.pages.flatMap((page) => page.nodes) ?? [];

  async function cancel(invitationId: string) {
    setCancellingId(invitationId);
    try {
      const cancelled = await groupsApi.cancelLeadershipInvitation(groupId, invitationId, token);
      await queryClient.invalidateQueries({ queryKey });
      notify.info(cancelled ? "Leadership invitation cancelled." : "This invitation is no longer pending.");
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Couldn’t cancel this invitation.");
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-[#242526]">
      <h2 className="text-lg font-semibold">Pending leadership invitations</h2>
      {invitations.isPending ? <ReviewQueueSkeleton label="Loading leadership invitations" /> : (
        <>
          {pending.length === 0 && !invitations.isError && <p className="text-sm text-gray-500">No pending invitations.</p>}
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {pending.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar src={invitation.invitee.image} alt="" size="md" />
                  <div className="min-w-0">
                    <Link to={`/profile/${invitation.invitee.id}`} className="break-words font-semibold hover:underline">
                      {invitation.invitee.name}
                    </Link>
                    <p className="break-words text-xs text-gray-500">
                      {roleLabels[invitation.role]} · Invited by {invitation.inviter.name}
                    </p>
                  </div>
                </div>
                <Button size="sm" variant="secondary" disabled={Boolean(cancellingId)}
                  loading={cancellingId === invitation.id} onClick={() => void cancel(invitation.id)}>
                  Cancel invitation
                </Button>
              </li>
            ))}
          </ul>
          {invitations.isError ? (
            <button type="button" className="text-sm font-semibold text-[#e02f21] hover:underline"
              onClick={() => void (invitations.isFetchNextPageError ? invitations.fetchNextPage() : invitations.refetch())}>
              Couldn’t load invitations. Try again
            </button>
          ) : invitations.hasNextPage && (
            <Button size="sm" variant="secondary" loading={invitations.isFetchingNextPage}
              onClick={() => void invitations.fetchNextPage({ cancelRefetch: false })}>
              See more invitations
            </Button>
          )}
        </>
      )}
    </section>
  );
}
