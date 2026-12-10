import { useState } from "react";
import { Link } from "react-router";
import { ArrowUpRight, Globe, Lock, Users } from "lucide-react";
import Button from "../../../components/ui/Button";
import defaultGroupCover from "../../../assets/group/group-default.png";
import type { Group } from "../types/group.types";

interface GroupCardProps {
  group: Group;
  roleLabel?: "Admin" | "Moderator";
  onJoinToggle?: (group: Group) => Promise<void>;
}

export default function GroupCard({ group, roleLabel, onJoinToggle }: GroupCardProps) {
  const [loading, setLoading] = useState(false);
  const path = `/group/${group.slug}`;
  const members = group.membersCount ?? group.members?.length ?? 0;
  const isPrivate = group.privacy === "PRIVATE";
  const PrivacyIcon = isPrivate ? Lock : Globe;
  const coverImage = group.coverImage || defaultGroupCover;
  const statusLabel = group.status === "ARCHIVED" ? "Archived" : group.status === "PAUSED" ? "Paused" : null;

  const cover = (
    <div className="relative h-36 shrink-0 overflow-hidden bg-gray-100 dark:bg-[#3a3b3c]">
      <img
        src={coverImage}
        alt=""
        loading="lazy"
        onError={(event) => {
          if (!event.currentTarget.dataset.fallback) {
            event.currentTarget.dataset.fallback = "true";
            event.currentTarget.src = defaultGroupCover;
          }
        }}
        className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.03]"
      />
      {group.avatar && group.avatar !== coverImage && (
        <img
          src={group.avatar}
          alt=""
          loading="lazy"
          className="absolute bottom-3 left-4 h-11 w-11 rounded-xl border-2 border-white object-cover shadow-sm dark:border-[#242526]"
        />
      )}
    </div>
  );

  const body = (
    <>
      <h3 className="line-clamp-2 break-words text-[17px] font-bold leading-snug text-gray-900 dark:text-white">
        {onJoinToggle ? <Link to={path} className="hover:underline">{group.name}</Link> : group.name}
      </h3>
      {group.description && (
        <p className="line-clamp-2 break-words text-sm leading-relaxed text-gray-600 dark:text-gray-300">
          {group.description}
        </p>
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-gray-600 dark:text-gray-300">
        <span className="inline-flex items-center gap-1.5">
          <Users size={14} aria-hidden="true" />
          {members} {members === 1 ? "member" : "members"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <PrivacyIcon size={14} aria-hidden="true" />
          {isPrivate ? "Private" : "Public"}
        </span>
        {statusLabel && <span className="font-semibold">{statusLabel}</span>}
      </div>
    </>
  );

  const cardClassName = "group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e02f21] dark:border-gray-700 dark:bg-[#242526] motion-safe:transition motion-safe:hover:-translate-y-0.5";

  if (!onJoinToggle) {
    return (
      <Link to={path} aria-label={`Open ${group.name}`} className={cardClassName}>
        {cover}
        <div className="flex flex-1 flex-col gap-2 px-4 pt-4 pb-3">
          {body}
        </div>
        <div className="flex min-h-11 items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 text-sm dark:border-gray-700">
          <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">{roleLabel || "Member"}</span>
          <span className="ml-auto inline-flex items-center gap-1.5 font-semibold text-[#c62820] dark:text-red-400">
            Open group <ArrowUpRight size={16} aria-hidden="true" />
          </span>
        </div>
      </Link>
    );
  }

  const pending = group.myMembershipStatus === "PENDING";
  return (
    <article className={cardClassName}>
      {cover}
      <div className="flex flex-1 flex-col gap-2 p-4">{body}</div>
      <div className="px-4 pb-4">
        <Button
          type="button"
          loading={loading}
          onClick={async () => {
            setLoading(true);
            try {
              await onJoinToggle(group);
            } finally {
              setLoading(false);
            }
          }}
          variant={group.isMember || pending ? "secondary" : "primary"}
          className="min-h-11 w-full"
        >
          {group.isMember ? "Leave group" : pending ? "Cancel request" : "Join group"}
        </Button>
      </div>
    </article>
  );
}
