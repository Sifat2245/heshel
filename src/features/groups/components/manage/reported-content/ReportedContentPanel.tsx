import { ReviewQueueSkeleton } from "../../../../../components/ui/Skeleton";
import { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import Button from "../../../../../components/ui/Button";
import Modal from "../../../../../components/ui/Modal";
import { useAuth } from "../../../../../context/AuthContext";
import { useNotifications } from "../../../../../context/NotificationContext";
import { useToast } from "../../../../../context/ToastContext";
import groupsApi from "../../../api/groups.api";
import { useInvalidateGroupQueries } from "../../../hooks/useGroupQueries";
import { useInvalidateFeedQueries } from "../../../../posts/hooks/useFeedQueries";
import type { Group, GroupReportAction, GroupPostReportsPage } from "../../../types/group.types";

type Report = GroupPostReportsPage["nodes"][number];
type ReportAuthor = NonNullable<Report["author"]>;
type MemberAction = "REMOVE" | "BAN";

interface ReportedContentPanelProps {
  group: Group;
  token?: string | null;
  onUpdated?: () => void;
}

export default function ReportedContentPanel({ group, token, onUpdated }: ReportedContentPanelProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const { refreshNotifications } = useNotifications();
  const queryClient = useQueryClient();
  const {
    deletePostFromGroup, invalidateGroupPosts, invalidateGroupFeed, removeMemberFromGroup, invalidateGroupChallenges,
  } = useInvalidateGroupQueries();
  const { deletePostFromFeed, invalidateFeed } = useInvalidateFeedQueries();
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Report | null>(null);
  const [moderating, setModerating] = useState<{ author: ReportAuthor; action: MemberAction | null } | null>(null);
  const archived = group.status === "ARCHIVED";
  const queryKey = ["groupPostReports", group.id, user?.id];
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => groupsApi.getPostReports(group.id, pageParam, token, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.endCursor ?? undefined,
    enabled: Boolean(user?.id),
  });
  const reports = query.data?.pages.flatMap((page) => page.nodes) ?? [];

  async function review(report: Report, action: GroupReportAction) {
    if (busy || archived) return;
    setBusy(true);
    try {
      await groupsApi.resolvePostReport(group.id, report.id, action, token);
      if (action === "REMOVE_POST" && report.post) {
        deletePostFromGroup(group.id, report.post.id);
        deletePostFromFeed(report.post.id);
        invalidateGroupPosts(group.id);
        invalidateGroupFeed();
        invalidateFeed();
      }
      setRemoving(null);
      onUpdated?.();
      await Promise.all([queryClient.invalidateQueries({ queryKey }), refreshNotifications()]);
      const subject = report.reportCount === 1 ? "Report" : "Reports";
      notify.success(action === "DISMISS" ? `${subject} dismissed.` : `${subject} resolved.`);
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Could not review this report.");
    } finally {
      setBusy(false);
    }
  }

  async function moderateAuthor() {
    if (busy || archived || !moderating?.action || !moderating.author.memberId) return;
    const { author, action } = moderating;
    const memberId = author.memberId;
    setBusy(true);
    try {
      if (action === "BAN") {
        await groupsApi.banMember(group.id, memberId, token);
        void queryClient.invalidateQueries({ queryKey: ["groupBans", group.id] });
      } else {
        await groupsApi.removeMember(group.id, memberId, token);
      }
      removeMemberFromGroup(group.id, memberId);
      void queryClient.invalidateQueries({ queryKey: ["groupMembers", group.id] });
      void invalidateGroupChallenges(group.id);
      await queryClient.invalidateQueries({ queryKey });
      onUpdated?.();
      setModerating(null);
      notify.success(action === "BAN"
        ? `${author.name} was banned from the group.`
        : `${author.name} was removed from the group.`);
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Could not update this membership.");
      void queryClient.invalidateQueries({ queryKey });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-[#242526] sm:p-6">
      {archived && <p className="text-sm text-gray-500 dark:text-gray-400">Unarchive this group to resolve reports.</p>}
      {query.isPending ? (
        <ReviewQueueSkeleton label="Loading reports" />
      ) : query.isError && !reports.length ? (
        <div className="flex items-center gap-3">
          <p role="status" className="text-sm">Could not load reports.</p>
          <Button size="xs" variant="secondary" onClick={() => void query.refetch()}>Retry</Button>
        </div>
      ) : reports.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">No pending reports.</p>
      ) : (
        reports.map((report) => (
          <article key={report.id} className="space-y-3 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-bold">{report.reportCount} {report.reportCount === 1 ? "report" : "reports"}</h2>
                <time dateTime={report.createdAt} className="text-sm text-gray-500 dark:text-gray-400">
                  {new Date(report.createdAt).toLocaleString()}
                </time>
              </div>
              {!archived && report.author?.memberId && (
                <Button size="sm" variant="secondary" disabled={busy}
                  onClick={() => setModerating({ author: report.author, action: null })}>
                  Member actions
                </Button>
              )}
            </div>
            <ul aria-label="Report reasons" className="max-h-48 space-y-1 overflow-y-auto">
              {report.reasons.map(({ text, count }) => (
                <li key={text} className="flex items-start gap-2 break-words">
                  <span className="min-w-0 whitespace-pre-wrap">{text}</span>
                  {count > 1 && <span className="shrink-0 text-sm text-gray-500 dark:text-gray-400">×{count}</span>}
                </li>
              ))}
            </ul>
            {report.author && (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Post author{" "}
                <Link to={`/profile/${report.author.id}`} className="font-semibold text-gray-800 hover:underline dark:text-gray-200">
                  {report.author.name}
                </Link>
              </p>
            )}
            {report.post ? (
              <div className="rounded-lg bg-gray-50 p-3 dark:bg-[#3a3b3c]">
                <Link to={`/post/${report.post.id}`} className="font-semibold text-red-700 hover:underline dark:text-red-400">
                  {report.post.title || `Post by ${report.post.authorName}`}
                </Link>
                {report.post.caption && <p className="mt-1 whitespace-pre-wrap break-words">{report.post.caption}</p>}
              </div>
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400">This post is unavailable.</p>
            )}
            {!archived && (
              <div className="flex flex-wrap justify-end gap-2">
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void review(report, "DISMISS")}>{report.reportCount === 1 ? "Dismiss report" : "Dismiss reports"}</Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void review(report, "RESOLVE")}>Mark resolved</Button>
                {report.post && <Button size="sm" variant="danger" disabled={busy} onClick={() => setRemoving(report)}>Remove post</Button>}
              </div>
            )}
          </article>
        ))
      )}
      {query.isFetchingNextPage && <ReviewQueueSkeleton label="Loading more reports" count={1} />}
      {query.hasNextPage && !query.isFetchingNextPage && (
        <Button size="sm" variant="secondary" onClick={() => void query.fetchNextPage()}>
          {query.isFetchNextPageError ? "Retry loading more" : "Show more reports"}
        </Button>
      )}
      {removing && (
        <Modal isOpen title="Remove this post?" maxWidth="max-w-sm" onClose={() => { if (!busy) setRemoving(null); }}>
          <div className="space-y-4 p-5">
            <p className="text-sm">This removes the post from the group and closes all pending reports about it.</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={busy} onClick={() => setRemoving(null)}>Cancel</Button>
              <Button variant="danger" loading={busy} onClick={() => void review(removing, "REMOVE_POST")}>Remove post</Button>
            </div>
          </div>
        </Modal>
      )}
      {moderating && (
        <Modal
          isOpen
          title={moderating.action === "BAN" ? `Ban ${moderating.author.name}?`
            : moderating.action === "REMOVE" ? `Remove ${moderating.author.name}?` : "Member actions"}
          subtitle={moderating.action ? undefined : moderating.author.name}
          maxWidth="max-w-sm"
          onClose={() => { if (!busy) setModerating(null); }}
        >
          <div className="space-y-4 p-5">
            {moderating.action ? (
              <>
                <p className="text-sm">
                  {moderating.action === "BAN"
                    ? "This removes the member and blocks them from rejoining until the ban is lifted."
                    : "This ends their membership. They can rejoin under the group’s usual rules."}
                  {" This report will stay open for review."}
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" disabled={busy} onClick={() => setModerating(null)}>Cancel</Button>
                  <Button variant="danger" loading={busy} onClick={() => void moderateAuthor()}>
                    {moderating.action === "BAN" ? "Ban member" : "Remove member"}
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setModerating({ ...moderating, action: "REMOVE" })}>
                  Remove member
                </Button>
                <Button variant="danger" onClick={() => setModerating({ ...moderating, action: "BAN" })}>
                  Ban member
                </Button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}
