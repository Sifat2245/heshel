import { Link, useLocation } from "react-router";
import { Globe, Lock, Users, Shield } from "lucide-react";
import { postAudience, audienceLabels } from "../model/post-policy";
import { usePostPreview } from "../hooks/usePostPreview";
import { postPermalink } from "../model/post-location";
import Avatar from "../../../components/ui/Avatar";
import GroupHoverLink from "../../groups/components/GroupHoverLink";
import ProfileHoverCard from "../../profile/components/ProfileHoverCard";
import defaultGroupCover from "../../../assets/group/group-default.png";

function formatPostTime(dateString?: string | Date): string {
  if (!dateString) return "View post";
  const created = typeof dateString === "string" ? new Date(dateString) : dateString;
  const time = created.getTime();
  if (Number.isNaN(time)) return "View post";

  const diffSec = Math.floor((Date.now() - time) / 1000);
  if (diffSec < 0) return "Few seconds ago";

  if (diffSec < 60) {
    return "Few seconds ago";
  }

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return diffMin === 1 ? "1 minute ago" : `${diffMin} minutes ago`;
  }

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return diffHours === 1 ? "1 hour ago" : `${diffHours} hours ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 3) {
    return diffDays === 1 ? "1 day ago" : `${diffDays} days ago`;
  }

  const currentYear = new Date().getFullYear();
  if (created.getFullYear() === currentYear) {
    return created.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  return created.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function PrivateGroupPostIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="8" cy="8" r="7.2" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="8" cy="6.2" r="1.4" fill="currentColor" />
      <path
        d="M5.4 11.2c0-1.35 1.15-2.3 2.6-2.3s2.6.95 2.6 2.3"
        fill="currentColor"
      />
      <circle cx="4.6" cy="7.1" r="1.05" fill="currentColor" />
      <path
        d="M2.9 11.1c0-.95.72-1.65 1.7-1.65.45 0 .85.14 1.15.38"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <circle cx="11.4" cy="7.1" r="1.05" fill="currentColor" />
      <path
        d="M13.1 11.1c0-.95-.72-1.65-1.7-1.65-.45 0-.85.14-1.15.38"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function PostIdentity({
  post, showGroupIdentity = true, size = "default",
}: { post: any; showGroupIdentity?: boolean; size?: "default" | "large" }) {
  const location = useLocation();
  const rememberPost = usePostPreview();
  const large = size === "large";
  const group = post.group;
  const showGroup = Boolean(group && showGroupIdentity);
  const author = post.author;
  const date = formatPostTime(post.createdAt);
  const audience = postAudience(post);
  const rawRole =
    group || post.groupId
      ? post.authorGroupRole
      : author?.role;
  const staffRole: "ADMIN" | "MODERATOR" | null =
    rawRole === "ADMIN" || rawRole === "MODERATOR" ? rawRole : null;
  const privacyLabel = group
    ? group.privacy === "PRIVATE"
      ? "Private group post"
      : "Public group post"
    : audienceLabels[audience];
  const PrivacyIcon = group
    ? group.privacy === "PRIVATE"
      ? PrivateGroupPostIcon
      : Globe
    : audience === "ONLY_ME"
      ? Lock
      : audience === "FRIENDS"
        ? Users
        : Globe;
  return (
    <div className="flex items-center gap-3 min-w-0 flex-1">
      {showGroup ? (
        <div className={`relative shrink-0 ${large ? "size-[52px] sm:size-14" : "size-11"}`}>
          <GroupHoverLink
            group={group}
            aria-label={`Open ${group.name}`}
            className={`flex items-center justify-center rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 text-gray-500 ${large ? "size-12 sm:size-[52px]" : "size-10"}`}
          >
            <img
              src={group.avatar || group.coverImage || defaultGroupCover}
              alt=""
              className="h-full w-full object-cover"
            />
          </GroupHoverLink>
          <ProfileHoverCard
            userId={author?.id}
            initialUser={author}
            className={`absolute ${large ? "right-0 bottom-0" : "-right-1 -bottom-1"}`}
          >
            <Link
              to={`/profile/${author?.id}`}
              aria-label={`View ${author?.name}`}
              className="flex rounded-full ring-2 ring-white dark:ring-[#242526]"
            >
              <Avatar src={author?.image} alt={author?.name} size={large ? "sm" : "xs"}
                className={large ? "max-sm:size-7" : ""} />
            </Link>
          </ProfileHoverCard>
        </div>
      ) : (
        <ProfileHoverCard userId={author?.id} initialUser={author} className="shrink-0">
          <Link to={`/profile/${author?.id}`} className="flex shrink-0">
            <Avatar src={author?.image} alt={author?.name} size={large ? "lg" : "md"}
              className={large ? "sm:size-[52px]" : ""} />
          </Link>
        </ProfileHoverCard>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          {showGroup ? (
            <GroupHoverLink
              group={group}
              className="text-base font-semibold break-words hover:underline text-gray-900 dark:text-white"
            >
              {group.name}
            </GroupHoverLink>
          ) : (
            <ProfileHoverCard userId={author?.id} initialUser={author}>
              <Link
                to={`/profile/${author?.id}`}
                className="text-base font-semibold break-words hover:underline text-gray-900 dark:text-white"
              >
                {author?.name || "Home cook"}
              </Link>
            </ProfileHoverCard>
          )}
          {post.title && !group && (
            <span className="text-base text-gray-600 dark:text-gray-400 font-normal">
              {post.title}
            </span>
          )}
        </div>
        <div className={`flex flex-wrap gap-x-1.5 gap-y-0.5 mt-1 text-timestamp text-gray-500 dark:text-gray-400 ${
          showGroup && staffRole ? "flex-col items-start" : "items-center"
        }`}>
          {showGroup && (
            <ProfileHoverCard userId={author?.id} initialUser={author}>
              <Link
                to={`/profile/${author?.id}`}
                className="text-base font-semibold hover:underline break-words"
              >
                {author?.name || "Home cook"}
              </Link>
            </ProfileHoverCard>
          )}
          {showGroup && !staffRole && <span>·</span>}
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            {staffRole && (
              <>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-meta font-semibold ${
                    staffRole === "ADMIN"
                      ? "bg-red-50 dark:bg-red-950/40 text-[#e02f21]"
                      : "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400"
                  }`}
                >
                  <Shield size={11} />
                  <span>{staffRole === "ADMIN" ? "Admin" : "Moderator"}</span>
                </span>
                <span>·</span>
              </>
            )}
            <Link
              {...postPermalink(location, post.id)}
              onClick={() => rememberPost(post)}
              className="hover:underline"
              aria-label="Open post"
            >
              {date}
            </Link>
            <span>·</span>
            <span
              title={privacyLabel}
              aria-label={privacyLabel}
              className="inline-flex items-center gap-1"
            >
              <PrivacyIcon size={12} />
              {!group && audience !== "PUBLIC" && (
                <span>{audienceLabels[audience]}</span>
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
