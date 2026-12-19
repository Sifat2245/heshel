import { SkeletonRows } from "../../../components/ui/Skeleton";
import React, { useState } from "react";
import { useToast } from "../../../context/ToastContext";
import Avatar from "../../../components/ui/Avatar";
import Button from "../../../components/ui/Button";
import Modal from "../../../components/ui/Modal";
import { useBlockedUsersQuery } from "../../friends/hooks/useFriendsQueries";
import { useUserBlocking } from "../../friends/hooks/useUserBlocking";
import { BlockedUser } from "../../friends/types/friends.types";
import {
  ShieldAlert,
  UserX,
  Search,
  UserCheck,
  Calendar,
} from "lucide-react";

export const SettingsBlockingTab: React.FC = () => {
  const { notify } = useToast();

  const { data: blockedUsers = [], isLoading, isFetching, error, refetch } = useBlockedUsersQuery();
  const { unblockUser } = useUserBlocking();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUserToUnblock, setSelectedUserToUnblock] =
    useState<BlockedUser | null>(null);
  const [isUnblocking, setIsUnblocking] = useState(false);

  const filteredUsers = blockedUsers.filter((user) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      user.name.toLowerCase().includes(q) ||
      (user.username && user.username.toLowerCase().includes(q))
    );
  });

  const handleConfirmUnblock = async () => {
    if (!selectedUserToUnblock || isUnblocking) return;
    setIsUnblocking(true);
    try {
      await unblockUser(selectedUserToUnblock.id);
      notify.success(`Unblocked ${selectedUserToUnblock.name}`);
      setSelectedUserToUnblock(null);
    } catch (err: any) {
      notify.error(err.message || "Failed to unblock user");
    } finally {
      setIsUnblocking(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return null;
    try {
      return new Date(dateString).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Card */}
      <div className="bg-white dark:bg-[#242526] rounded-2xl p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-[#e02f21]">
            <UserX size={22} />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-gray-900 dark:text-white">
              Blocking
            </h2>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              Manage people you have blocked across your Heshel account.
            </p>
          </div>
        </div>

        {/* Informational Alert Box */}
        <div className="p-4 bg-gray-50 dark:bg-[#18191a] rounded-xl border border-gray-200/80 dark:border-gray-800 text-xs sm:text-sm text-gray-600 dark:text-gray-300 leading-relaxed flex items-start gap-3">
          <ShieldAlert size={18} className="text-[#e02f21] shrink-0 mt-0.5" />
          <p>
            Blocking hides your profiles, posts and comments from each other while you’re signed in.
            It also removes your friendship, follows and pending friend requests.
          </p>
        </div>
      </div>

      {/* 2. Blocked People List Section */}
      <div className="bg-white dark:bg-[#242526] rounded-2xl p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-extrabold text-base sm:text-lg text-gray-900 dark:text-white flex items-center gap-2">
            <span>Blocked Users</span>
            {!isLoading && !error && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 font-bold">
                {blockedUsers.length}
              </span>
            )}
          </h3>

          {/* Search within blocked users */}
          {blockedUsers.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search blocked users"
                placeholder="Search blocked users…"
                className="w-full pl-9 pr-3 py-2 bg-gray-50 dark:bg-[#18191a] border border-gray-200 dark:border-gray-700 rounded-xl text-base text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#e02f21]"
              />
            </div>
          )}
        </div>

        {/* Content State */}
        {isLoading ? (
          <SkeletonRows label="Loading blocked users" action />
        ) : error ? (
          <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl bg-red-50 p-4 text-sm dark:bg-red-950/30">
            <p role="status">Couldn’t load blocked users.</p>
            <Button variant="secondary" size="sm" disabled={isFetching} onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : blockedUsers.length === 0 ? (
          /* Empty State */
          <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-xs">
              <UserCheck size={28} />
            </div>
            <div>
              <h4 className="font-bold text-base text-gray-900 dark:text-white">
                You haven't blocked anyone
              </h4>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 max-w-sm mt-1 leading-relaxed">
                When you block people, they will appear here. You can unblock
                them at any time to allow them to interact with you again.
              </p>
            </div>
          </div>
        ) : filteredUsers.length === 0 ? (
          /* No search results */
          <div className="py-8 text-center text-gray-500 text-sm font-medium">
            No blocked users matching "{searchQuery}"
          </div>
        ) : (
          /* List of Blocked Users */
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {filteredUsers.map((user) => {
              const blockedDate = formatDate(user.blockedAt);
              return (
                <div
                  key={user.id}
                  className="py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={user.image}
                      alt={user.name}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-sm sm:text-base text-gray-900 dark:text-white truncate">
                        {user.name}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 flex-wrap">
                        {user.username && (
                          <span>@{user.username}</span>
                        )}
                        {blockedDate && (
                          <>
                            {user.username && <span>•</span>}
                            <span className="flex items-center gap-1 text-gray-400">
                              <Calendar size={12} />
                              <span>Blocked {blockedDate}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Unblock ${user.name}`}
                    onClick={() => setSelectedUserToUnblock(user)}
                    className="shrink-0 rounded-xl px-4 py-2 font-bold text-xs sm:text-sm shadow-xs cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-700"
                  >
                    Unblock
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        isOpen={Boolean(selectedUserToUnblock)}
        onClose={() => { if (!isUnblocking) setSelectedUserToUnblock(null); }}
        title={selectedUserToUnblock ? `Unblock ${selectedUserToUnblock.name}?` : undefined}
        maxWidth="max-w-md"
        showClose={!isUnblocking}
      >
        <div className="space-y-4 p-5 sm:p-6">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Your usual visibility settings will apply again. To become friends or follow each other,
            you’ll need to reconnect.
          </p>
          <div className="flex flex-wrap justify-end gap-2.5">
            <Button variant="secondary" disabled={isUnblocking} onClick={() => setSelectedUserToUnblock(null)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={isUnblocking} loading={isUnblocking} onClick={handleConfirmUnblock}>
              Confirm unblock
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default SettingsBlockingTab;

