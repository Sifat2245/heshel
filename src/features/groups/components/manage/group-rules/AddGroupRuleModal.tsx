import React, { useState } from "react";
import { Check } from "lucide-react";
import Modal from "../../../../../components/ui/Modal";
import Button from "../../../../../components/ui/Button";

interface AddGroupRuleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (title: string, body: string) => Promise<boolean>;
  rule?: { title: string; body: string } | null;
  saving: boolean;
}

export const AddGroupRuleModal: React.FC<AddGroupRuleModalProps> = ({
  isOpen,
  onClose,
  onSave,
  rule,
  saving,
}) => {
  const [title, setTitle] = useState(rule?.title ?? "");
  const [body, setBody] = useState(rule?.body ?? "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !title.trim() || !body.trim()) return;
    if (await onSave(title.trim(), body.trim())) onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={() => { if (!saving) onClose(); }} title={rule ? "Edit group rule" : "Add group rule"} maxWidth="max-w-md">
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div>
          <label htmlFor="group-rule-title" className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">
            Rule title
          </label>
          <input
            type="text"
            id="group-rule-title"
            maxLength={120}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. No spam or self-promotion"
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#3a3b3c] text-sm dark:text-white"
          />
        </div>
        <div>
          <label htmlFor="group-rule-body" className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">
            Details
          </label>
          <textarea
            rows={3}
            id="group-rule-body"
            maxLength={1500}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Explain what members should follow..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#3a3b3c] text-sm dark:text-white resize-y"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" icon={Check} loading={saving}>
            Save rule
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default AddGroupRuleModal;

