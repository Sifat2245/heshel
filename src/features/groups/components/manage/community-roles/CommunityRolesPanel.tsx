import React from "react";
import GroupMembersTab from "../../GroupMembersTab";
import LeadershipInvitations from "./LeadershipInvitations";

interface CommunityRolesPanelProps {
  group: any;
  isAdmin: boolean;
  token?: string | null;
  onMembersChanged?: () => void;
}

export const CommunityRolesPanel: React.FC<CommunityRolesPanelProps> = ({
  group,
  isAdmin,
  token,
  onMembersChanged,
}) => {
  return (
    <div className="space-y-4">
      {isAdmin && <LeadershipInvitations key={group.id} groupId={group.id} token={token} />}
      <GroupMembersTab group={group} onMembersChanged={onMembersChanged} />
    </div>
  );
};

export default CommunityRolesPanel;

