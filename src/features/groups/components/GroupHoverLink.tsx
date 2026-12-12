import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, RefObject } from "react";
import { Link, type LinkProps } from "react-router";
import { Clock, Globe, Lock, Users } from "lucide-react";
import Avatar from "../../../components/ui/Avatar";
import { SkeletonGroup, SkeletonLine } from "../../../components/ui/Skeleton";
import { useAuth } from "../../../context/AuthContext";
import { useSession } from "../../../lib/auth-client";
import defaultGroupCover from "../../../assets/group/group-default.png";
import { useGroupPreviewQuery } from "../hooks/useGroupQueries";
import type { GroupPreview } from "../types/group.types";

type GroupLinkIdentity = Pick<GroupPreview, "id" | "name" | "privacy" | "avatar" | "coverImage">
  & Partial<Pick<GroupPreview, "slug" | "membersCount">>;

interface GroupHoverLinkProps extends Omit<LinkProps, "to"> {
  group: GroupLinkIdentity;
}

interface PreviewProps {
  group: GroupLinkIdentity;
  path: string;
  id: string;
  anchorRef: RefObject<HTMLAnchorElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  cancelClose: () => void;
  scheduleClose: () => void;
  close: () => void;
}

function GroupPreviewCard({
  group, path, id, anchorRef, panelRef, cancelClose, scheduleClose, close,
}: PreviewProps) {
  const { data: session } = useSession();
  const { user } = useAuth();
  const viewerId = session?.user?.id ?? user?.id;
  const { data: details, isLoading } = useGroupPreviewQuery(group.slug, session?.session?.token, viewerId);
  const name = details?.name ?? group.name;
  const image = details?.avatar || details?.coverImage || group.avatar || group.coverImage || defaultGroupCover;
  const isPrivate = (details?.privacy ?? group.privacy) === "PRIVATE";
  const isMember = details?.isMember || details?.myMembershipStatus === "APPROVED";
  const pending = !isMember && details?.myMembershipStatus === "PENDING";
  const banned = details?.isBannedFromGroup;
  const canShowMembers = details && !banned &&
    ((!isPrivate && details.discoverability !== "HIDDEN") || isMember);
  const members = canShowMembers ? (details.members ?? []).flatMap(({ user }) => user ? [user] : []) : [];
  const count = details?.membersCount ?? group.membersCount;
  const canJoin = details && !isMember && !pending && !banned &&
    (details.status === "ACTIVE" || details.status === "PAUSED") &&
    (details.discoverability !== "HIDDEN" || Boolean(details.myPendingInvite));
  const joinPath = `${path}?join=1`;
  const requiresSignIn = canJoin && !viewerId;
  const PrivacyIcon = isPrivate ? Lock : Globe;

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const anchor = anchorRef.current;
    if (!panel || !anchor) return;
    panel.showPopover();
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      const gap = 6;
      const gutter = 8;
      const above = rect.top - panel.offsetHeight - gap;
      const below = rect.bottom + gap;
      const bottomLimit = window.innerHeight - panel.offsetHeight - gutter;
      const top = below > bottomLimit && above >= gutter ? above : Math.max(gutter, Math.min(below, bottomLimit));
      const left = Math.max(gutter, Math.min(rect.left, window.innerWidth - panel.offsetWidth - gutter));
      panel.style.top = `${top}px`;
      panel.style.left = `${left}px`;
    };
    const handleOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !panel.contains(event.target) && !anchor.contains(event.target)) close();
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(panel);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", close, true);
    document.addEventListener("pointerdown", handleOutsidePointer);
    return () => {
      observer.disconnect();
      panel.hidePopover();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", close, true);
      document.removeEventListener("pointerdown", handleOutsidePointer);
    };
  }, [anchorRef, panelRef, close]);

  return (
    <div
      ref={panelRef}
      id={id}
      popover="manual"
      role="region"
      aria-label={`Group preview for ${name}`}
      onPointerEnter={cancelClose}
      onPointerLeave={scheduleClose}
      onBlur={(event) => {
        if (event.relatedTarget !== anchorRef.current && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          anchorRef.current?.focus({ preventScroll: true });
          close();
        }
      }}
      className="fixed inset-auto m-0 w-80 max-w-[calc(100vw-16px)] max-h-[calc(100dvh-16px)] space-y-3 rounded-2xl border border-gray-200 bg-white p-4 text-gray-900 shadow-xl motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 dark:border-gray-700 dark:bg-[#242526] dark:text-gray-100"
    >
      <div className="flex items-center gap-3">
        <img src={image} alt="" className="size-14 shrink-0 rounded-xl bg-gray-100 object-cover dark:bg-gray-800" />
        <div className="min-w-0">
          <p className="break-words text-base font-bold leading-snug">{name}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-600 dark:text-gray-400">
            <PrivacyIcon size={14} aria-hidden="true" />
            {isPrivate ? "Private group" : "Public group"}
          </p>
        </div>
      </div>
      {isLoading ? (
        <SkeletonGroup label="Loading group preview" className="space-y-3">
          <SkeletonLine className="h-8 w-3/4" />
          <SkeletonLine className="h-9 w-full rounded-xl" />
        </SkeletonGroup>
      ) : (
        <>
          {typeof count === "number" && (
            <div className="flex min-h-8 items-center gap-2.5 text-sm text-gray-600 dark:text-gray-300">
              {members.length > 0 ? (
                <div className="flex shrink-0 -space-x-2">
                  {members.map((member) => (
                    <Avatar
                      key={member.id}
                      src={member.image}
                      alt={member.name}
                      size="sm"
                      className="ring-2 ring-white dark:ring-[#242526]"
                    />
                  ))}
                </div>
              ) : <Users size={17} aria-hidden="true" />}
              <span>{count.toLocaleString()} {count === 1 ? "member" : "members"}</span>
            </div>
          )}
          {pending && (
            <p className="flex items-center gap-1.5 text-sm text-gray-600 dark:text-gray-400">
              <Clock size={14} aria-hidden="true" /> Join request pending
            </p>
          )}
          <Link
            to={requiresSignIn ? "/login" : canJoin ? joinPath : path}
            state={requiresSignIn ? { from: { pathname: joinPath } } : undefined}
            onClick={close}
            className={`flex min-h-9 items-center justify-center rounded-xl px-3 text-sm font-bold transition-colors ${
              canJoin
                ? "bg-[#e02f21] text-white hover:bg-[#c92518]"
                : "bg-gray-100 text-gray-900 hover:bg-gray-200 dark:bg-[#3a3b3c] dark:text-white dark:hover:bg-gray-700"
            }`}
          >
            {canJoin ? "Join group" : "View group"}
          </Link>
        </>
      )}
    </div>
  );
}

export default function GroupHoverLink({ group, children, onClick, ...props }: GroupHoverLinkProps) {
  const anchorRef = useRef<HTMLAnchorElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const id = useId();
  const path = `/group/${group.slug || group.id}`;
  const cancelTimer = useCallback(() => window.clearTimeout(timer.current), []);
  const close = useCallback(() => {
    cancelTimer();
    setOpen(false);
  }, [cancelTimer]);

  useEffect(() => cancelTimer, [cancelTimer]);

  const show = () => {
    cancelTimer();
    if (!open) timer.current = window.setTimeout(() => setOpen(true), 250);
  };
  const scheduleClose = () => {
    cancelTimer();
    if (panelRef.current?.contains(document.activeElement)) return;
    timer.current = window.setTimeout(close, 170);
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLAnchorElement>) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };

  return (
    <>
      <Link
        {...props}
        ref={anchorRef}
        to={path}
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") show();
        }}
        onPointerLeave={scheduleClose}
        onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) show(); }}
        onBlur={(event) => {
          if (!panelRef.current?.contains(event.relatedTarget)) scheduleClose();
        }}
        onKeyDown={handleKeyDown}
        onClick={(event) => {
          close();
          onClick?.(event);
        }}
      >
        {children}
      </Link>
      {open && (
        <GroupPreviewCard
          key={path}
          group={group}
          path={path}
          id={id}
          anchorRef={anchorRef}
          panelRef={panelRef}
          cancelClose={cancelTimer}
          scheduleClose={scheduleClose}
          close={close}
        />
      )}
    </>
  );
}
