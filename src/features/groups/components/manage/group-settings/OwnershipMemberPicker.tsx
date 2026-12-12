import { useEffect, useId, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ChevronDown, Search } from "lucide-react";
import Avatar from "../../../../../components/ui/Avatar";
import { SkeletonRows } from "../../../../../components/ui/Skeleton";
import groupsApi from "../../../api/groups.api";
import type { GroupMember } from "../../../types/group.types";

interface OwnershipMemberPickerProps {
  groupId: string;
  ownerId: string;
  disabled: boolean;
  selected: GroupMember | null;
  onSelect: (member: GroupMember) => void;
}

export default function OwnershipMemberPicker({
  groupId,
  ownerId,
  disabled,
  selected,
  onSelect,
}: OwnershipMemberPickerProps) {
  const panelId = useId();
  const picker = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const query = search.trim().replace(/^@/, "").trim();
  const expanded = open && !disabled;

  useEffect(() => {
    if (!expanded) return;
    const timeout = window.setTimeout(() => setMemberSearch(query), 180);
    return () => window.clearTimeout(timeout);
  }, [expanded, query]);

  useEffect(() => {
    if (!expanded) return;
    input.current?.focus();
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !picker.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [expanded]);

  const members = useInfiniteQuery({
    queryKey: ["groupMembers", groupId, ownerId, memberSearch, "ownership"],
    enabled: expanded && query === memberSearch,
    queryFn: ({ pageParam, signal }) => groupsApi.getMembers({
      groupId,
      after: pageParam ?? undefined,
      search: memberSearch || undefined,
    }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.endCursor ?? undefined,
  });
  const isSearching = query !== memberSearch || members.isPending;
  const candidates = members.data?.pages.flatMap((page) => page.nodes)
    .filter((member) => member.userId !== ownerId) ?? [];

  const closePicker = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <div
      ref={picker}
      className="relative min-w-0 flex-1"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && expanded) {
          event.preventDefault();
          event.stopPropagation();
          closePicker();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        aria-expanded={expanded}
        aria-controls={expanded ? panelId : undefined}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-left text-sm enabled:cursor-pointer disabled:opacity-50 dark:border-gray-700 dark:bg-[#3a3b3c] dark:text-white"
      >
        <span className="min-w-0 flex-1 truncate">
          {selected ? selected.user?.name || "Member" : "Select a member"}
          {selected?.user?.username && <span className="ml-2 text-gray-500 dark:text-gray-400">@{selected.user.username}</span>}
        </span>
        <ChevronDown size={16} aria-hidden="true" className="shrink-0" />
      </button>
      {expanded && (
        <div
          id={panelId}
          className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-[#242526]"
        >
          <div className="relative border-b border-gray-100 p-2 dark:border-gray-700">
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400" />
            <input
              ref={input}
              type="search"
              aria-label="Search group members"
              placeholder="Search by name or username"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full rounded-lg bg-gray-50 py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-inset focus:ring-[#e02f21] dark:bg-[#3a3b3c] dark:text-white"
            />
          </div>
          <div className="max-h-56 overflow-y-auto overscroll-contain p-1">
            {isSearching ? (
              <SkeletonRows label="Searching group members" count={2} />
            ) : members.isError && !members.data ? (
              <div className="flex flex-wrap items-center gap-2 p-3 text-sm">
                <p role="status">Couldn’t load group members.</p>
                <button type="button" onClick={() => void members.refetch()} className="cursor-pointer font-semibold text-[#e02f21] dark:text-red-400">Retry</button>
              </div>
            ) : (
              <>
                {candidates.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => {
                      onSelect(member);
                      closePicker();
                    }}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-lg p-2 text-left hover:bg-gray-100 focus-visible:bg-gray-100 dark:hover:bg-[#3a3b3c] dark:focus-visible:bg-[#3a3b3c]"
                  >
                    <Avatar src={member.user?.image} alt="" size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{member.user?.name || "Member"}</span>
                      <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
                        {member.user?.username && `@${member.user.username} · `}
                        {member.role === "ADMIN" ? "Admin" : member.role === "MODERATOR" ? "Moderator" : "Member"}
                      </span>
                    </span>
                  </button>
                ))}
                {members.isFetchingNextPage ? (
                  <SkeletonRows label="Loading more group members" count={1} />
                ) : members.hasNextPage ? (
                  <button
                    type="button"
                    onClick={() => void members.fetchNextPage()}
                    className="w-full cursor-pointer rounded-lg p-2 text-sm font-semibold text-[#e02f21] hover:bg-gray-100 disabled:opacity-50 dark:text-red-400 dark:hover:bg-[#3a3b3c]"
                  >
                    {members.isFetchNextPageError ? "Retry loading more members" : "Show more members"}
                  </button>
                ) : !candidates.length && (
                  <p role="status" className="p-3 text-sm text-gray-500 dark:text-gray-400">
                    {query ? "No eligible members match your search." : "There are no other active members."}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
