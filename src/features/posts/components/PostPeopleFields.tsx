import { useRef, useState } from "react";
import CommentMentionInput, { type MentionCandidate } from "./CommentMentionInput";
import EmojiPicker from "./EmojiPicker";

interface PostPeopleFieldsProps {
  caption: string;
  onCaptionChange: (value: string) => void;
  onMention: (person: MentionCandidate) => void;
  taggedPeople: MentionCandidate[];
  onTagsChange: (people: MentionCandidate[]) => void;
  currentUserId?: string;
  rows: number;
  placeholder: string;
}

export default function PostPeopleFields({
  caption, onCaptionChange, onMention, taggedPeople, onTagsChange,
  currentUserId, rows, placeholder,
}: PostPeopleFieldsProps) {
  const captionRef = useRef<HTMLTextAreaElement>(null);
  const tagRef = useRef<HTMLInputElement>(null);
  const [tagPickerOpen, setTagPickerOpen] = useState(false);
  const [tagQuery, setTagQuery] = useState("@");

  return (
    <div className="space-y-2">
      <CommentMentionInput
        value={caption}
        onChange={onCaptionChange}
        onSelectMention={onMention}
        currentUserId={currentUserId}
        candidates={[]}
        inputRef={captionRef}
        rows={rows}
        preferUsername
        label="Post caption"
        placeholder={placeholder}
      />
      {taggedPeople.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {taggedPeople.map((person) => (
            <button
              key={person.id}
              type="button"
              aria-label={`Remove tag for ${person.name}`}
              onClick={() => onTagsChange(taggedPeople.filter((tag) => tag.id !== person.id))}
              className="rounded-full bg-gray-100 dark:bg-[#3a3b3c] px-3 py-1 text-xs font-medium"
            >
              {person.name} ×
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        {tagPickerOpen ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <CommentMentionInput
              value={tagQuery}
              onChange={(value) => setTagQuery(value.startsWith("@") ? value : `@${value}`)}
              onSelectMention={(person) => {
                if (taggedPeople.length < 25 && !taggedPeople.some((tag) => tag.id === person.id)) {
                  onTagsChange([...taggedPeople, person]);
                }
                setTagPickerOpen(false);
              }}
              currentUserId={currentUserId}
              candidates={[]}
              inputRef={tagRef}
              label="Find people to tag"
              selectionOnly
            />
            <button
              type="button"
              onClick={() => setTagPickerOpen(false)}
              className="text-sm font-medium text-gray-600 hover:underline dark:text-gray-300"
            >
              Done
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setTagQuery("@");
              setTagPickerOpen(true);
              requestAnimationFrame(() => tagRef.current?.focus());
            }}
            className="text-sm font-semibold text-[#e02f21] hover:underline"
          >
            Tag people
          </button>
        )}
        <EmojiPicker inputRef={captionRef} value={caption} onChange={onCaptionChange} align="end" />
      </div>
    </div>
  );
}
