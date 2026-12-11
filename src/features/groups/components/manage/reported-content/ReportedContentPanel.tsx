import { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import Button from "../../../../../components/ui/Button";
import Modal from "../../../../../components/ui/Modal";
import { useAuth } from "../../../../../context/AuthContext";
import { useToast } from "../../../../../context/ToastContext";
import groupsApi from "../../../api/groups.api";
import { useInvalidateGroupQueries } from "../../../hooks/useGroupQueries";
import { useInvalidateFeedQueries } from "../../../../posts/hooks/useFeedQueries";
import type { Group, GroupReportAction, GroupPostReportsPage } from "../../../types/group.types";

interface ReportedContentPanelProps {
  group: Group;
  token?: string | null;
  onUpdated?: () => void;
}

export default function ReportedContentPanel({ group, token, onUpdated }: ReportedContentPanelProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { deletePostFromGroup, invalidateGroupPosts, invalidateGroupFeed } = useInvalidateGroupQueries();
  const { deletePostFromFeed, invalidateFeed } = useInvalidateFeedQueries();
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<GroupPostReportsPage["nodes"][number] | null>(null);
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

  async function review(report: GroupPostReportsPage["nodes"][number], action: GroupReportAction) {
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
      await queryClient.invalidateQueries({ queryKey });
      notify.success(action === "DISMISS" ? "Report dismissed." : "Report resolved.");
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Could not review this report.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-[#242526] sm:p-6">
      {archived && <p className="text-sm text-gray-500 dark:text-gray-400">Unarchive this group to resolve reports.</p>}
      {query.isPending ? (
        <p role="status" className="text-sm text-gray-500 dark:text-gray-400">Loading reports…</p>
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
            <div>
              <h2 className="text-sm font-bold">{report.reason}</h2>
              <time dateTime={report.createdAt} className="text-xs text-gray-500 dark:text-gray-400">
                {new Date(report.createdAt).toLocaleString()}
              </time>
            </div>
            {report.post ? (
              <div className="rounded-lg bg-gray-50 p-3 text-sm dark:bg-[#3a3b3c]">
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
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void review(report, "DISMISS")}>Dismiss report</Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void review(report, "RESOLVE")}>Mark resolved</Button>
                {report.post && <Button size="sm" variant="danger" disabled={busy} onClick={() => setRemoving(report)}>Remove post</Button>}
              </div>
            )}
          </article>
        ))
      )}
      {query.hasNextPage && (
        <Button size="sm" variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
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
    </section>
  );
}
