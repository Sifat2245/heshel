import React, { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { GROUP_LEADERSHIP_INVITATIONS_QUERY_KEY } from "../../../hooks/group-query-keys";
import { ArchiveRestore, Crown, PauseCircle, AlertTriangle, X } from "lucide-react";
import Button from "../../../../../components/ui/Button";
import Modal from "../../../../../components/ui/Modal";
import { useToast } from "../../../../../context/ToastContext";
import { useAuth } from "../../../../../context/AuthContext";
import groupsApi from "../../../api/groups.api";
import { useInvalidateGroupQueries } from "../../../hooks/useGroupQueries";
import { useInvalidateFeedQueries } from "../../../../posts/hooks/useFeedQueries";
import type { GroupMember } from "../../../types/group.types";
import OwnershipMemberPicker from "./OwnershipMemberPicker";

interface OwnershipLifecycleCardProps {
  group: any;
  token?: string | null;
  onUpdated?: () => void;
}

export const OwnershipLifecycleCard: React.FC<OwnershipLifecycleCardProps> = ({
  group,
  token,
  onUpdated,
}) => {
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { invalidateAllGroups, invalidateGroupPosts, invalidateGroupFeed } = useInvalidateGroupQueries();
  const { invalidateFeed } = useInvalidateFeedQueries();

  const [selectedCandidate, setSelectedCandidate] = useState<GroupMember | null>(null);
  const [transferring, setTransferring] = useState(false);
  const [confirmTransferModal, setConfirmTransferModal] = useState(false);

  const [confirmPauseModal, setConfirmPauseModal] = useState(false);
  const [confirmDeleteModal, setConfirmDeleteModal] = useState(false);
  const [updatingLifecycle, setUpdatingLifecycle] = useState(false);

  const effectiveOwnerId = group.ownerId || group.createdById;
  const isOwner = Boolean(user?.id && user.id === effectiveOwnerId);
  const isPaused = group.status === "PAUSED";
  const isArchived = group.status === "ARCHIVED";
  const resume = isPaused || isArchived;
  const lifecycleLabel = isArchived ? "Unarchive group" : isPaused ? "Resume group" : "Pause group";

  const handleTransferOwnership = async () => {
    if (!isOwner || isArchived || !selectedCandidate) return;
    setTransferring(true);
    try {
      await groupsApi.inviteLeadership(
        group.id,
        selectedCandidate.userId,
        "OWNER",
        token || null
      );
      void queryClient.invalidateQueries({ queryKey: [GROUP_LEADERSHIP_INVITATIONS_QUERY_KEY, group.id] });
      notify.success("Ownership invitation sent.");
      setSelectedCandidate(null);
      setConfirmTransferModal(false);
      onUpdated?.();
    } catch (err: any) {
      notify.error(err?.message || "Could not send the ownership invitation.");
    } finally {
      setTransferring(false);
    }
  };

  const handleLifecycle = async (action: "PAUSE" | "RESUME" | "ARCHIVE") => {
    setUpdatingLifecycle(true);
    try {
      await groupsApi.updateGroupLifecycle(group.id, action, token || null);
      invalidateAllGroups();
      invalidateGroupPosts(group.id);
      invalidateGroupFeed();
      invalidateFeed();
      onUpdated?.();
      if (action === "PAUSE") {
        notify.info("Group paused. New posts are temporarily frozen.");
        setConfirmPauseModal(false);
      } else if (action === "RESUME") {
        notify.success(isArchived ? "Group unarchived." : "Group resumed and active again.");
        setConfirmPauseModal(false);
      } else {
        notify.info("Group archived.");
        setConfirmDeleteModal(false);
        navigate("/groups");
      }
    } catch (err: any) {
      notify.error(err?.message || "Failed to update group status.");
    } finally {
      setUpdatingLifecycle(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 sm:p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-5">
      <div className="flex items-center gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
        <Crown size={18} className="text-[#e02f21]" />
        <h2 className="font-bold text-lg text-gray-900 dark:text-white">
          Ownership & group status
        </h2>
      </div>

      {/* Transfer Ownership */}
      <div className="space-y-2">
        <h3 className="text-sm font-bold text-gray-900 dark:text-white">
          Transfer group ownership
        </h3>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Current owner:{" "}
          <span className="font-semibold text-gray-800 dark:text-gray-200">
            {group.owner?.name || group.createdBy?.name || "Group owner"}
          </span>
          . {isArchived
            ? "Unarchive the group before transferring ownership."
            : "Only the current owner can transfer ownership to another active member."}
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <OwnershipMemberPicker
            groupId={group.id}
            ownerId={effectiveOwnerId}
            disabled={!isOwner || isArchived}
            selected={selectedCandidate}
            onSelect={setSelectedCandidate}
          />
          <Button
            type="button"
            variant="secondary"
            disabled={!isOwner || isArchived || !selectedCandidate || transferring}
            onClick={() => setConfirmTransferModal(true)}
            className="shrink-0 cursor-pointer"
          >
            Transfer ownership
          </Button>
        </div>
        {isOwner && (
          <Link to={`/group/${group.slug}/manage/roles`} className="inline-block text-sm font-semibold text-[#e02f21] hover:underline">
            View pending leadership invitations
          </Link>
        )}
      </div>

      {/* Group status action */}
      <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row gap-3 justify-between items-start sm:items-center">
        <div>
          <p className="font-bold text-sm text-gray-900 dark:text-white">
            {lifecycleLabel}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {isArchived
              ? "Reopen the group to members and allow new posts."
              : isPaused
                ? "Allow members to publish new posts again."
                : "Temporarily freeze new posts while keeping existing recipes readable."}
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          icon={isArchived ? ArchiveRestore : PauseCircle}
          onClick={() => setConfirmPauseModal(true)}
          className="shrink-0 cursor-pointer"
        >
          {lifecycleLabel}
        </Button>
      </div>

      {/* Archive / Delete Group */}
      {isOwner && !isArchived && (
        <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row gap-3 justify-between items-start sm:items-center">
          <div>
            <p className="font-bold text-sm text-red-600 dark:text-red-400">
              Archive group
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Only the current group owner can archive this group and close new
              participation.
            </p>
          </div>
          <Button
            type="button"
            variant="danger"
            icon={AlertTriangle}
            onClick={() => setConfirmDeleteModal(true)}
            className="shrink-0 cursor-pointer"
          >
            Archive group
          </Button>
        </div>
      )}

      {/* Confirm Transfer Ownership Modal */}
      <Modal
        isOpen={confirmTransferModal}
        onClose={() => setConfirmTransferModal(false)}
        title="Invite this member to take ownership?"
        maxWidth="max-w-sm"
      >
        <div className="p-5 space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
            <strong>{selectedCandidate?.user?.name || "This member"}</strong>{" "}
            will become the owner of <strong>{group.name}</strong> if they accept.
            You’ll become an admin when the transfer is complete.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={transferring}
              onClick={() => setConfirmTransferModal(false)}
            >
              Cancel
            </Button>
            <Button
              loading={transferring}
              onClick={handleTransferOwnership}
            >
              Send invitation
            </Button>
          </div>
        </div>
      </Modal>

      {/* Confirm Pause / Resume Modal */}
      <Modal
        isOpen={confirmPauseModal}
        onClose={() => setConfirmPauseModal(false)}
        title={isArchived ? "Unarchive this group?" : isPaused ? "Resume this group?" : "Pause this group?"}
        maxWidth="max-w-sm"
      >
        <div className="p-5 space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
            {isArchived
              ? "Members will regain access and can publish new posts under the group’s existing settings."
              : isPaused
                ? "Members will be able to publish new posts again."
                : "While paused, members can still read existing posts but cannot publish new posts."}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={updatingLifecycle}
              onClick={() => setConfirmPauseModal(false)}
            >
              Cancel
            </Button>
            <Button
              loading={updatingLifecycle}
              onClick={() => handleLifecycle(resume ? "RESUME" : "PAUSE")}
            >
              {lifecycleLabel}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Confirm Archive Modal */}
      <Modal
        isOpen={confirmDeleteModal}
        onClose={() => setConfirmDeleteModal(false)}
        title="Archive this group?"
        maxWidth="max-w-sm"
      >
        <div className="p-5 space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
            Archiving <strong>{group.name}</strong> removes it from active
            discovery and prevents new posts or membership changes.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={updatingLifecycle}
              onClick={() => setConfirmDeleteModal(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={X}
              loading={updatingLifecycle}
              onClick={() => handleLifecycle("ARCHIVE")}
            >
              Archive group
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default OwnershipLifecycleCard;

