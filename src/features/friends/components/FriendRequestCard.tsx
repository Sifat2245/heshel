import React from "react";
import { Link } from "react-router";
import { Users } from "lucide-react";
import Button from "../../../components/ui/Button";
import defaultUserAvatar from "../../../assets/user-image.png";

const FriendRequestCard = ({
  request,
  onConfirm,
  onDelete,
  isProcessing = false,
  processingAction = null,
}: {
  request: any;
  onConfirm: (id: string) => void;
  onDelete: (id: string) => void;
  isProcessing?: boolean;
  processingAction?: "confirm" | "delete" | null;
}) => {
  const profileId = request.userId || request.senderId || request.sender?.id || request.id;
  const senderName = request.name || request.sender?.name || "Chef";
  const senderImage = request.image ?? request.sender?.image ?? null;
  const senderCity = request.city ?? request.sender?.city ?? null;
  const mutuals = request.mutualFriends ?? request.mutualFriendsCount ?? request.mutualCount ?? 0;

  return (
    <div className="bg-white dark:bg-[#242526] rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-800 shadow-xs hover:shadow-md transition flex flex-col">
      {/* Top Photo */}
      <Link
        to={`/profile/${profileId}`}
        className="block aspect-square w-full bg-gray-100 dark:bg-gray-800 relative overflow-hidden group"
      >
        <img
          src={senderImage || defaultUserAvatar}
          alt={senderName}
          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
        />
      </Link>

      {/* Card Info & Actions */}
      <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between space-y-3">
        <div>
          <Link
            to={`/profile/${profileId}`}
            className="text-base font-semibold text-gray-900 dark:text-white hover:underline truncate block"
          >
            {senderName}
          </Link>

          {/* Mutual Friends or Location indicator */}
          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 truncate">
            {mutuals > 0 ? (
              <span className="flex items-center gap-1.5 truncate">
                <Users size={14} className="text-gray-400 shrink-0" />
                <span className="truncate">
                  {mutuals} mutual {mutuals === 1 ? "friend" : "friends"}
                </span>
              </span>
            ) : senderCity ? (
              <span className="truncate">{senderCity}</span>
            ) : (
              <span>Sent you a friend request</span>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 pt-1">
          <Button
            type="button"
            size="none"
            onClick={() => onConfirm(request.id)}
            disabled={isProcessing}
            loading={isProcessing && processingAction === "confirm"}
            className="min-h-10 w-full gap-1.5 px-2 hover:bg-[#c92518]"
          >
            Confirm
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="none"
            onClick={() => onDelete(request.id)}
            disabled={isProcessing}
            loading={isProcessing && processingAction === "delete"}
            className="min-h-10 w-full gap-1.5 px-2 dark:bg-[#3a3b3c]"
          >
            Delete
          </Button>
        </div>
      </div>
    </div>
  );
};

export default FriendRequestCard;
