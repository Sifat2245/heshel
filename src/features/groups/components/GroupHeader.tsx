import React, { useState, useRef, useEffect } from "react";
import { Link } from "react-router";
import {
  Users,
  Lock,
  Globe,
  Check,
  UserPlus,
  Share2,
  MoreHorizontal,
  Search,
  Flag,
  Plus,
  ChevronDown,
  Camera,
  Clock3,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { getManagePath, type GroupManageSection } from "./manage/types";
import Button from "../../../components/ui/Button";
import { useToast } from "../../../context/ToastContext";
import { useAuth } from "../../../context/AuthContext";
import { useSession } from "../../../lib/auth-client";
import Modal from "../../../components/ui/Modal";
import ProfileHoverCard from "../../profile/components/ProfileHoverCard";
import ReportModal from "../../reports/components/ReportModal";
import InviteMemberModal from "./InviteMemberModal";
import profileApi from "../../profile/api/profile.api";
import groupsApi from "../api/groups.api";
import { useInvalidateGroupQueries } from "../hooks/useGroupQueries";
import defaultUserAvatar from "../../../assets/user-image.png";
import defaultGroupCover from "../../../assets/group/group-default.png";

const GroupHeader = ({
  group,
  activeTab,
  onSelectTab,
  onJoinToggle,
  isMember,
  isAdmin,
  canModerate = false,
  pendingManageCount = 0,
  pendingPostCount = 0,
  onOpenManage,
  search = "",
  onSearch = (_value: string) => {},
}: {
  group: any;
  activeTab: string;
  onSelectTab: (tab: string) => void;
  onJoinToggle: () => void | Promise<void>;
  isMember: boolean;
  isAdmin: boolean;
  canModerate?: boolean;
  pendingManageCount?: number;
  pendingPostCount?: number;
  onOpenManage?: (section?: GroupManageSection) => void;
  search?: string;
  onSearch?: (value: string) => void;
}) => {
  const [loading, setLoading] = useState(false);
  const { notify } = useToast();
  const [showOptions, setShowOptions] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [showMoreDropdown, setShowMoreDropdown] = useState(false);
  const moreDropdownRef = useRef<HTMLDivElement>(null);

  const [windowWidth, setWindowWidth] = useState(
    typeof window !== "undefined" ? window.innerWidth : 1200
  );

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (!showMoreDropdown) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        moreDropdownRef.current &&
        !moreDropdownRef.current.contains(e.target as Node)
      ) {
        setShowMoreDropdown(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowMoreDropdown(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showMoreDropdown]);

  const { user } = useAuth();
  const { data: session } = useSession();
  const token = session?.session?.token || null;
  const { updateGroupCoverInCache, invalidateGroupDetail } = useInvalidateGroupQueries();
  const [uploadingCover, setUploadingCover] = useState(false);
  const [previewCover, setPreviewCover] = useState<string | null>(null);

  const isCreator = Boolean(
    user?.id && (user.id === group.createdById || user.id === group.createdBy?.id)
  );
  const myMemberRecord = (group.members || []).find(
    (m: any) => m.userId === user?.id || m.user?.id === user?.id
  );
  const viewerRole = isCreator
    ? "ADMIN"
    : group.currentUserRole || myMemberRecord?.role || "MEMBER";
  const canEditCover =
    isAdmin || isCreator || group.canModerate || ["ADMIN", "MODERATOR"].includes(viewerRole);

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !group?.id) return;

    if (!file.type.startsWith("image/")) {
      notify.error("Please select an image file.");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewCover(objectUrl);
    setUploadingCover(true);

    try {
      const upData = await profileApi.uploadImage(file, token);
      const imageUrl = upData?.data?.url || upData?.url;
      if (!imageUrl) throw new Error(upData?.message || "Failed to upload image.");

      await groupsApi.updateGroupCover(group.id, imageUrl);
      updateGroupCoverInCache(group.id, imageUrl);
      invalidateGroupDetail(group.slug || group.id);
      notify.success("Group cover updated successfully!");
    } catch (err: any) {
      setPreviewCover(null);
      notify.error(err.message || "Failed to update group cover.");
    } finally {
      setUploadingCover(false);
      e.target.value = "";
    }
  };

  const handleAction = async () => {
    setLoading(true);
    try {
      await onJoinToggle();
    } finally {
      setLoading(false);
    }
  };

  const handleInvite = () => {
    setIsInviteModalOpen(true);
  };

  const handleShare = handleInvite;

  const myMembershipStatus = group.myMembershipStatus;
  const isPendingApproval = !isMember && myMembershipStatus === "PENDING";

  const memberList = (group.members || []).map((member: any) => ({
    id: member.user?.id || member.userId,
    name: member.user?.name || "Member",
    image: member.user?.image || defaultUserAvatar,
    role: member.role,
  }));
  const memberCount = group.membersCount ?? group.members?.length ?? memberList.length;
  const pendingPostLabel = `${pendingPostCount} pending ${pendingPostCount === 1 ? "post" : "posts"}`;

  return (
    <div className="w-full bg-white dark:bg-[#242526] shadow-xs border-b border-gray-200 dark:border-gray-800">
      {/* 1. Contained Cover Image Banner */}
      <div className="w-full bg-gradient-to-b from-gray-200/50 via-gray-100/30 to-transparent dark:from-black/40 dark:via-[#18191a]/40 dark:to-transparent pt-0 sm:pt-4">
        <div className="max-w-[1250px] mx-auto px-0 sm:px-4">
          <div className="relative h-56 sm:h-72 md:h-84 w-full bg-gray-200 dark:bg-gray-800 sm:rounded-2xl overflow-hidden shadow-sm group/cover">
            <img
              src={previewCover || group.coverImage || defaultGroupCover}
              alt={group.name}
              className="w-full h-full object-cover transition duration-300"
            />

            {/* Edit Cover Photo Button for Admins & Moderators */}
            {canEditCover && (
              <label
                htmlFor="group-cover-upload"
                className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 bg-white/95 hover:bg-white dark:bg-[#242526]/90 dark:hover:bg-[#242526] text-gray-800 dark:text-gray-200 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-md cursor-pointer transition flex items-center gap-2 backdrop-blur-xs z-10 hover:shadow-lg"
              >
                {uploadingCover ? (
                  <>
                    <Loader2 size={16} className="animate-spin text-[#e02f21]" />
                    <span>Uploading...</span>
                  </>
                ) : (
                  <>
                    <Camera size={16} />
                    <span>Edit cover photo</span>
                  </>
                )}
                <input
                  id="group-cover-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  disabled={uploadingCover}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>
      </div>

      {/* 2. Group Info, Member Avatar Cluster, Action Buttons */}
      <div className="max-w-[1250px] mx-auto px-4 sm:px-8 py-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="min-w-0 space-y-2.5">
            <h1 className="text-3xl sm:text-4xl font-black text-gray-900 dark:text-white tracking-tight break-words">
              {group.name}
            </h1>

            {/* Subtitle Line */}
            <div className="flex flex-wrap items-center gap-2.5 text-sm sm:text-base text-gray-500 dark:text-gray-400 font-medium">
              <span className="flex items-center gap-1.5 font-bold">
                {group.privacy === "PRIVATE" ? (
                  <Lock size={15} />
                ) : (
                  <Globe size={15} />
                )}
                {group.privacy === "PRIVATE" ? "Private group" : "Public group"}
              </span>
              <span>•</span>
              <span className="font-bold text-gray-800 dark:text-gray-200">
                {memberCount >= 1000 ? `${(memberCount / 1000).toFixed(1)}k` : memberCount} {memberCount === 1 ? "member" : "members"}
              </span>
            </div>

            {/* Member Avatars Cluster */}
            {memberList.length > 0 && (
              <div
                className="flex items-center gap-2 pt-1 cursor-pointer group/members"
                onClick={() => onSelectTab("MEMBERS")}
                title="View all group members"
              >
                <div className="flex -space-x-1.5 sm:-space-x-2 py-1 items-center">
                  {memberList.slice(0, 18).map((m: any, i: number) => (
                    <ProfileHoverCard
                      key={m.id || i}
                      userId={m.id}
                      initialUser={{ id: m.id, name: m.name, image: m.image }}
                      className="inline-block shrink-0"
                    >
                      <Link
                        to={`/profile/${m.id}`}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`View ${m.name}'s profile`}
                        className="block rounded-full"
                      >
                        <img
                          src={m.image}
                          alt={m.name}
                          className="inline-block h-8 w-8 sm:h-9 sm:w-9 rounded-full ring-2 ring-white dark:ring-[#242526] object-cover bg-gray-200 dark:bg-gray-700 shrink-0 hover:z-10 transition-transform hover:scale-105"
                        />
                      </Link>
                    </ProfileHoverCard>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {canModerate && onOpenManage && (
              <Button
                size="none"
                onClick={() => onOpenManage("MOBILE_HUB")}
                className="lg:hidden bg-[#e02f21] hover:bg-[#c92518] text-white px-3.5 py-1.5 text-sm font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck size={15} />
                <span>Manage</span>
                {pendingManageCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-white text-[#e02f21] text-[11px] font-extrabold leading-tight">
                    {pendingManageCount}
                  </span>
                )}
              </Button>
            )}

            {isMember && (
              <Button
                size="none"
                onClick={handleInvite}
                className="bg-[#e02f21] hover:bg-[#c92518] text-white px-3.5 py-1.5 text-sm font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={15} />
                <span>Invite</span>
              </Button>
            )}

            <Button
              size="none"
              onClick={handleShare}
              variant="secondary"
              className="px-3.5 py-1.5 text-sm font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 size={15} />
              <span>Share</span>
            </Button>

            <Button
              size="none"
              onClick={() =>
                isMember || isPendingApproval ? setConfirmLeave(true) : handleAction()
              }
              disabled={group.isBannedFromGroup || group.status === "ARCHIVED" || (
                group.discoverability === "HIDDEN" && !isMember && !isPendingApproval && !group.myPendingInvite
              )}
              loading={loading}
              variant={isMember || isPendingApproval || group.isBannedFromGroup ? "secondary" : "primary"}
              className="px-3.5 py-1.5 text-sm font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              {group.isBannedFromGroup ? (
                <span>Banned from group</span>
              ) : isMember ? (
                <>
                  <Check size={15} className="text-emerald-500" />
                  <span>Joined</span>
                  <ChevronDown size={14} className="text-gray-500 ml-0.5" />
                </>
              ) : isPendingApproval ? (
                <span>Pending approval</span>
              ) : group.discoverability === "HIDDEN" && !group.myPendingInvite ? (
                <span>Invitation required</span>
              ) : (
                <span>Join Group</span>
              )}
            </Button>

            <button
              type="button"
              aria-label="Group options"
              onClick={() => setShowOptions(true)}
              className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-[#3a3b3c] dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition cursor-pointer"
            >
              <MoreHorizontal size={17} />
            </button>
          </div>
        </div>

        {pendingPostCount > 0 && (
          <div className="mt-4 flex w-full items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900/60 dark:bg-amber-950/30">
            <span role="status" className="inline-flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
              <Clock3 size={17} aria-hidden="true" />
              {pendingPostLabel}
            </span>
            <Link
              to={canModerate ? getManagePath(group.slug, "PENDING_POSTS") : `/group/${group.slug}/pending-posts`}
              aria-label="View pending posts"
              className="shrink-0 rounded-lg bg-white px-4 py-1.5 text-sm font-bold text-amber-900 hover:bg-amber-100 dark:bg-amber-900/50 dark:text-amber-100 dark:hover:bg-amber-900"
            >
              View
            </Link>
          </div>
        )}

        {/* 3. Navigation Tabs */}
        {(() => {
          const allGroupTabs = [
            { id: "DISCUSSION", label: "Discussion" },
            { id: "FEATURED", label: "Featured" },
            { id: "COMMUNITY", label: "Community" },
            { id: "ABOUT", label: "About" },
            { id: "MEMBERS", label: "Members" },
            ...(!onOpenManage && isAdmin
              ? [{ id: "SETTINGS", label: "Settings" }]
              : []),
          ];

          let visibleCount = allGroupTabs.length;
          if (windowWidth < 540) {
            visibleCount = 2;
          } else if (windowWidth < 768) {
            visibleCount = 3;
          } else if (windowWidth < 960) {
            visibleCount = 4;
          }

          const visibleTabs = allGroupTabs.slice(0, visibleCount);
          const overflowTabs = allGroupTabs.slice(visibleCount);
          const isOverflowActive = overflowTabs.some((t) => t.id === activeTab);
          const activeOverflowTab = overflowTabs.find((t) => t.id === activeTab);

          return (
            <div className="flex items-center justify-between border-t border-gray-100 dark:border-gray-800 mt-6 pt-1 text-sm sm:text-base font-bold relative">
              <div
                className="flex items-center gap-1 sm:gap-2"
                role="tablist"
                aria-label="Group sections"
              >
                {visibleTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(tab.id);
                      setShowMoreDropdown(false);
                    }}
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    className={`px-3 sm:px-4 py-3.5 border-b-3 transition cursor-pointer whitespace-nowrap ${
                      activeTab === tab.id
                        ? "border-[#e02f21] text-[#e02f21]"
                        : "border-transparent text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#3a3b3c] rounded-t-lg"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}

                {/* More ▾ Dropdown */}
                {overflowTabs.length > 0 && (
                  <div ref={moreDropdownRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setShowMoreDropdown((prev) => !prev)}
                      role="tab"
                      aria-expanded={showMoreDropdown}
                      className={`px-3 sm:px-4 py-3.5 border-b-3 transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        isOverflowActive
                          ? "border-[#e02f21] text-[#e02f21]"
                          : "border-transparent text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#3a3b3c] rounded-t-lg"
                      }`}
                    >
                      <span>{isOverflowActive ? activeOverflowTab?.label : "More"}</span>
                      <ChevronDown
                        size={15}
                        className={`transition-transform duration-200 ${
                          showMoreDropdown ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {showMoreDropdown && (
                      <div className="absolute top-full left-0 sm:left-auto sm:right-0 mt-1 min-w-[200px] bg-white dark:bg-[#242526] rounded-2xl shadow-xl border border-gray-100 dark:border-gray-800 p-2 z-50 animate-in fade-in zoom-in-95 duration-100">
                        {overflowTabs.map((tab) => {
                          const isSelected = activeTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => {
                                onSelectTab(tab.id);
                                setShowMoreDropdown(false);
                              }}
                              className={`w-full text-left px-4 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer flex items-center justify-between ${
                                isSelected
                                  ? "bg-red-50 dark:bg-red-950/40 text-[#e02f21] font-bold"
                                  : "text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-[#3a3b3c]"
                              }`}
                            >
                              <span>{tab.label}</span>
                              {isSelected && (
                                <Check size={16} className="text-[#e02f21]" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowSearch((value) => !value)}
                  className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 transition cursor-pointer"
                  title="Search this group"
                >
                  <Search size={18} />
                </button>
              </div>
            </div>
          );
        })()}
        {showSearch && (
          <input
            autoFocus
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            type="search"
            aria-label="Search this group"
            placeholder="Search recipes and conversations in this group"
            className="mt-3 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#18191a] px-4 py-3 text-sm"
          />
        )}
      </div>
      <Modal
        isOpen={showOptions}
        onClose={() => setShowOptions(false)}
        title="Group options"
        maxWidth="max-w-sm"
      >
        <div className="p-3 space-y-1">
          {[
            { tab: "ABOUT", label: "About this group" },
            { tab: "MEMBERS", label: "See group members" },
          ].map((item) => (
            <button
              key={item.tab}
              type="button"
              className="w-full rounded-xl p-3 text-left text-sm font-semibold hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
              onClick={() => {
                onSelectTab(item.tab);
                setShowOptions(false);
              }}
            >
              {item.label}
            </button>
          ))}
          {canModerate && onOpenManage && (
            <button
              type="button"
              className="w-full rounded-xl p-3 text-left text-sm font-semibold hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
              onClick={() => {
                setShowOptions(false);
                onOpenManage(isAdmin ? "SETTINGS" : "OVERVIEW");
              }}
            >
              {isAdmin ? "Manage group settings" : "Open admin tools"}
            </button>
          )}
          {!isAdmin && (
            <button
              type="button"
              className="w-full rounded-xl p-3 text-left text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2.5 transition cursor-pointer"
              onClick={() => {
                setShowOptions(false);
                setIsReportModalOpen(true);
              }}
            >
              <Flag size={16} />
              <span>Report group</span>
            </button>
          )}
        </div>
      </Modal>
      <Modal
        isOpen={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        title={isPendingApproval ? "Cancel join request?" : "Leave this group?"}
        maxWidth="max-w-sm"
      >
        <div className="p-5">
          <p className="text-sm text-gray-500">
            {isPendingApproval
              ? `Withdraw your pending request to join ${group.name}?`
              : `You’ll stop seeing ${group.name} in your groups feed. You can join again later.`}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmLeave(false)}>
              {isPendingApproval ? "Keep request" : "Stay"}
            </Button>
            <Button
              loading={loading}
              onClick={async () => {
                await handleAction();
                setConfirmLeave(false);
              }}
            >
              {isPendingApproval ? "Cancel request" : "Leave group"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Report Group Modal */}
      <ReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        targetType="GROUP"
        targetId={group.id}
        targetAuthorName={group.name}
        onLeaveGroup={handleAction}
      />

      {/* Invite Member Modal */}
      <InviteMemberModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        group={group}
      />
    </div>
  );
};

export default GroupHeader;
