import { useState } from "react";
import Button from "../../../components/ui/Button";
import Modal from "../../../components/ui/Modal";
import type { GroupRuleSet, GroupRulesAcceptance } from "../types/group.types";

interface GroupJoinRulesModalProps extends GroupRuleSet {
  groupName: string;
  awaitsApproval: boolean;
  joining: boolean;
  onClose: () => void;
  onConfirm: (acceptance?: GroupRulesAcceptance) => Promise<void>;
}

export default function GroupJoinRulesModal({
  groupName, rules, rulesVersion, awaitsApproval, joining, onClose, onConfirm,
}: GroupJoinRulesModalProps) {
  const [accepted, setAccepted] = useState(false);
  const hasRules = rules.length > 0;
  const canConfirm = !hasRules || accepted;
  return (
    <Modal
      isOpen
      title={hasRules ? "Review the group rules" : "Join group"}
      subtitle={groupName}
      maxWidth="max-w-lg"
      onClose={() => { if (!joining) onClose(); }}
    >
      <form className="space-y-4 p-5" onSubmit={(event) => {
        event.preventDefault();
        if (!joining && canConfirm) {
          void onConfirm(hasRules ? { version: rulesVersion, ruleIds: rules.map(({ id }) => id) } : undefined);
        }
      }}>
        {hasRules && (
          <>
            <ul role="list" className="space-y-2">
              {rules.map((rule) => (
                <li key={rule.id} className="rounded-xl border border-gray-200 p-3 text-sm dark:border-gray-700">
                  <p className="break-words font-bold">{rule.title}</p>
                  <p className="whitespace-pre-wrap break-words text-gray-600 dark:text-gray-300">{rule.body}</p>
                </li>
              ))}
            </ul>
            <label className="flex cursor-pointer items-start gap-3 text-sm font-semibold">
              <input
                type="checkbox"
                checked={accepted}
                disabled={joining}
                onChange={(event) => setAccepted(event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#e02f21]"
              />
              I agree to the group rules.
            </label>
          </>
        )}
        {awaitsApproval && (
          <p className="text-sm text-gray-600 dark:text-gray-300">An admin or moderator will review your request before you become a member.</p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={joining} onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={joining} disabled={!canConfirm}>
            {awaitsApproval ? "Send join request" : "Join group"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
