import React, { useState } from "react";
import { Plus, ArrowUp, ArrowDown, Pencil, Trash2 } from "lucide-react";
import Button from "../../../../../components/ui/Button";
import { useToast } from "../../../../../context/ToastContext";
import AddGroupRuleModal from "./AddGroupRuleModal";
import groupsApi from "../../../api/groups.api";
import type { Group, GroupRule, GroupRuleSet } from "../../../types/group.types";

interface GroupRulesPanelProps {
  group: Group;
  isAdmin: boolean;
  token?: string | null;
  onUpdated?: () => void;
}

export const GroupRulesPanel: React.FC<GroupRulesPanelProps> = ({
  group,
  isAdmin,
  token,
  onUpdated,
}) => {
  const { notify } = useToast();
  const [saved, setSaved] = useState<GroupRuleSet | null>(null);
  const [editing, setEditing] = useState<GroupRule | "NEW" | null>(null);
  const [saving, setSaving] = useState(false);
  const current = saved && saved.rulesVersion >= (group.rulesVersion ?? 0)
    ? saved : { rulesVersion: group.rulesVersion ?? 0, rules: group.rules ?? [] };
  const { rules } = current;
  const canEdit = isAdmin && group.status !== "ARCHIVED";
  const editingRule = editing === "NEW" ? null : editing;

  async function saveRules(next: Pick<GroupRule, "title" | "body">[]) {
    if (!canEdit || saving) return false;
    setSaving(true);
    try {
      setSaved(await groupsApi.updateRules(group.id, current.rulesVersion, next, token));
      onUpdated?.();
      notify.success("Group rules saved.");
      return true;
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Couldn’t save group rules.");
      onUpdated?.();
      return false;
    } finally {
      setSaving(false);
    }
  }

  const moveRule = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= rules.length) return;
    const copy = [...rules];
    const [item] = copy.splice(index, 1);
    copy.splice(nextIndex, 0, item);
    void saveRules(copy);
  };

  return (
    <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 sm:p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-lg text-gray-900 dark:text-white">
            Community guidelines ({rules.length})
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Shown in About and when someone joins the group.
          </p>
        </div>
        {canEdit && (
          <Button
            size="sm"
            icon={Plus}
            disabled={saving || rules.length >= 20}
            onClick={() => setEditing("NEW")}
            className="cursor-pointer"
          >
            Add rule
          </Button>
        )}
      </div>

      <div className="space-y-3">
        {!rules.length && <p className="text-sm text-gray-500 dark:text-gray-400">No group rules have been added yet.</p>}
        {rules.map((rule, idx) => (
          <div
            key={rule.id}
            className="p-4 rounded-xl border border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-[#18191a]/60 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0">
              <span className="w-7 h-7 rounded-full bg-red-50 dark:bg-red-950/40 text-[#e02f21] text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-gray-900 dark:text-white">
                  {rule.title}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">
                  {rule.body}
                </p>
              </div>
            </div>

            {canEdit && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={saving || idx === 0}
                  onClick={() => moveRule(idx, -1)}
                  aria-label="Move rule up"
                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-200/70 dark:hover:bg-gray-800 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  disabled={saving || idx === rules.length - 1}
                  onClick={() => moveRule(idx, 1)}
                  aria-label="Move rule down"
                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-200/70 dark:hover:bg-gray-800 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown size={15} />
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditing(rule)}
                  aria-label="Edit rule"
                  className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200/70 dark:hover:bg-gray-800 disabled:opacity-30 cursor-pointer"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveRules(rules.filter((r) => r.id !== rule.id))}
                  aria-label="Delete rule"
                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {editing !== null && (
        <AddGroupRuleModal
          key={editingRule?.id || "new"}
          isOpen
          rule={editingRule}
          saving={saving}
          onClose={() => setEditing(null)}
          onSave={async (title, body) => {
            if (editing === "NEW") return saveRules([...rules, { title, body }]);
            if (!rules.some((rule) => rule.id === editing.id)) {
              notify.error("The rules changed. Close this form and reopen the rule to edit it.");
              return false;
            }
            return saveRules(rules.map((rule) => rule.id === editing.id ? { title, body } : rule));
          }}
        />
      )}
    </div>
  );
};

export default GroupRulesPanel;

