import { SkeletonRows } from "../../../../../components/ui/Skeleton";
import { useEffect, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { Ban, Search } from "lucide-react";
import Avatar from "../../../../../components/ui/Avatar";
import Button from "../../../../../components/ui/Button";
import { useAuth } from "../../../../../context/AuthContext";
import { useToast } from "../../../../../context/ToastContext";
import groupsApi from "../../../api/groups.api";
import type { Group } from "../../../types/group.types";

interface BannedMembersPanelProps {
  group: Group;
  token?: string | null;
  onUpdated?: () => void;
}

export default function BannedMembersPanel({ group, token, onUpdated }: BannedMembersPanelProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [unbanning, setUnbanning] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setMemberSearch(search.trim()), 180);
    return () => window.clearTimeout(timer);
  }, [search]);

  const query = useInfiniteQuery({
    queryKey: ["groupBans", group.id, user?.id, memberSearch],
    queryFn: ({ pageParam, signal }) => groupsApi.getBans(group.id, pageParam, memberSearch, token, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.endCursor ?? undefined,
    enabled: Boolean(user?.id),
  });
  const rows = query.data?.pages.flatMap((page) => page.nodes) ?? [];

  async function unban(id: string, name: string) {
    setUnbanning(id);
    try {
      await groupsApi.unbanMember(group.id, id, token);
      notify.success(`${name} can request to join again.`);
      onUpdated?.();
      await queryClient.invalidateQueries({ queryKey: ["groupBans", group.id] });
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Could not lift this ban.");
    } finally {
      setUnbanning(null);
    }
  }

  return (
    <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 sm:p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-4">
      <div className="relative">
        <Search
          size={16}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
        />
        <input
          type="search"
          aria-label="Search banned accounts"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search banned accounts..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#3a3b3c] text-sm focus:outline-none focus:border-[#e02f21]"
        />
      </div>

      {group.status === "ARCHIVED" && (
        <p className="text-sm text-gray-500 dark:text-gray-400">Unarchive this group to lift bans.</p>
      )}
      {query.isPending || search.trim() !== memberSearch ? (
        <SkeletonRows label="Loading banned members" action />
      ) : query.isError && !rows.length ? (
        <div className="flex items-center gap-3">
          <p role="status" className="text-sm">Could not load banned members.</p>
          <Button size="xs" variant="secondary" onClick={() => void query.refetch()}>Retry</Button>
        </div>
      ) : rows.length ? (
        <>
          <ul role="list" className="divide-y divide-gray-100 dark:divide-gray-700">
            {rows.map(({ id, user: account, createdAt, canUnban }) => (
              <li key={id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar src={account.image} alt="" size="sm" />
                  <div className="min-w-0">
                    <Link to={`/profile/${account.id}`} className="block truncate text-sm font-semibold hover:underline">{account.name}</Link>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {account.username && `@${account.username} · `}
                      Banned <time dateTime={createdAt}>{new Date(createdAt).toLocaleDateString()}</time>
                    </p>
                  </div>
                </div>
                {canUnban && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={unbanning !== null}
                    loading={unbanning === id}
                    onClick={() => void unban(id, account.name)}
                  >
                    Unban
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {query.isFetchingNextPage && <SkeletonRows label="Loading more banned members" count={1} action />}
          {query.hasNextPage && !query.isFetchingNextPage && (
            <Button variant="secondary" size="sm" onClick={() => void query.fetchNextPage()}>
              {query.isFetchNextPageError ? "Retry loading more" : "Show more"}
            </Button>
          )}
        </>
      ) : (
        <div className="py-12 text-center space-y-2 border border-dashed border-gray-200 dark:border-gray-700 rounded-2xl">
          <Ban size={34} className="mx-auto text-gray-300 dark:text-gray-600" aria-hidden="true" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            {memberSearch ? "No banned members match your search" : "No banned members"}
          </h3>
        </div>
      )}
    </div>
  );
}

