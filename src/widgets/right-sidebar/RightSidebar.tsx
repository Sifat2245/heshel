import { useId, useState, type FormEvent } from "react";
import { SlidersHorizontal } from "lucide-react";
import Button from "../../components/ui/Button";
import {
  emptyFeedFilters,
  feedCookingTimes,
  feedFilterKeys,
  feedPostTypes,
  feedSources,
  type FeedFilters,
} from "../../features/posts/model/feed-filters";
import { recipeCuisines } from "../../features/posts/model/recipe-cuisines";

export interface RightSidebarProps {
  value: FeedFilters;
  onApply: (value: FeedFilters) => void;
  onReset: () => void;
  inDialog?: boolean;
}

const foodTags = [
  "KacchiBiryani", "Ilish", "BeefBhuna", "QuickMeal", "ChickenRoast",
  "Sweets", "HealthyDiet", "Spicy", "TeaTimeSnacks", "Pitha", "Khichuri",
];

const fieldClass = "mt-1 block h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-sm font-normal dark:border-gray-700 dark:bg-[#18191a]";
const cuisineOptions = [{ value: "", label: "All cuisines" }, ...recipeCuisines];

export default function RightSidebar({ value, onApply, onReset, inDialog = false }: RightSidebarProps) {
  const [draft, setDraft] = useState(value);
  const tagsId = useId();
  const changed = feedFilterKeys.some((key) => draft[key] !== value[key]);
  const canClear = Object.values(value).some(Boolean) || Object.values(draft).some(Boolean);
  const cuisines = draft.cuisine && !cuisineOptions.some(({ value }) => value === draft.cuisine)
    ? [...cuisineOptions, { value: draft.cuisine, label: draft.cuisine }]
    : cuisineOptions;

  function select(key: keyof FeedFilters, option: string) {
    setDraft((current) => {
      const next = { ...current, [key]: option };
      if (key === "type" && option !== "RECIPE") {
        next.cuisine = "";
        next.maxTime = "";
      } else if ((key === "cuisine" || key === "maxTime") && option) {
        next.type = "RECIPE";
      }
      return next;
    });
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply({ ...draft, tag: draft.tag.trim().replace(/^#+/, "").trim() });
  }

  return (
    <form aria-label={inDialog ? undefined : "Feed filters"} onSubmit={apply}
      className={inDialog ? "p-3" : "rounded-2xl border border-gray-200 bg-white p-3.5 dark:border-gray-800 dark:bg-[#242526]"}>
      {!inDialog && (
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          <SlidersHorizontal size={17} aria-hidden /> Feed filters
        </h2>
      )}
      <div className={`grid gap-x-3 gap-y-2 ${inDialog ? "grid-cols-2" : "grid-cols-1"}`}>
        <FilterSelect label="Post type" value={draft.type} items={feedPostTypes} onChange={(type) => select("type", type)} />
        <FilterSelect label="From" value={draft.filter} items={feedSources} onChange={(filter) => select("filter", filter)} />
        <FilterSelect
          label="Cuisine" value={draft.cuisine} items={cuisines}
          onChange={(cuisine) => select("cuisine", cuisine)}
        />
        <FilterSelect label="Cooking time" value={draft.maxTime} items={feedCookingTimes} onChange={(maxTime) => select("maxTime", maxTime)} />
        <label className={`min-w-0 text-sm font-medium ${inDialog ? "col-span-2" : ""}`}>
          Food tag
          <input
            type="text" value={draft.tag} list={tagsId} maxLength={64}
            autoComplete="off" placeholder="e.g. Ilish"
            onChange={(event) => select("tag", event.target.value)} className={fieldClass}
          />
          <datalist id={tagsId}>
            {foodTags.map((tag) => <option key={tag} value={tag} />)}
          </datalist>
        </label>
      </div>
      <div className="mt-2 flex items-center justify-end gap-2">
        {canClear && (
          <Button size="sm" variant="ghost" onClick={() => { setDraft(emptyFeedFilters); onReset(); }}>Clear</Button>
        )}
        <Button type="submit" size="sm" className={inDialog ? "" : "flex-1"} disabled={!changed}>Apply filters</Button>
      </div>
    </form>
  );
}

function FilterSelect({ label, value, items, onChange }: {
  label: string; value: string; items: { value: string; label: string }[]; onChange: (value: string) => void;
}) {
  return (
    <label className="min-w-0 text-sm font-medium">
      {label}
      <select className={fieldClass} value={value} onChange={(event) => onChange(event.target.value)}>
        {items.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
    </label>
  );
}
