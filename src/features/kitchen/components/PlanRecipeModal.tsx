import { useRef, useState, type FormEvent } from "react";
import { CalendarDays, Check, Clock, Search } from "lucide-react";
import Modal from "../../../components/ui/Modal";
import Button from "../../../components/ui/Button";
import { SkeletonRows } from "../../../components/ui/Skeleton";
import { useToast } from "../../../context/ToastContext";
import { mealSlotLabels, mealSlots, type MealSlot, type PlannedMeal } from "../api/meal-planner.api";
import { mealWeekStart } from "../model/meal-planner-dates";
import { localDate, recipeTime, type Recipe } from "../model/recipe-utils";
import { useMealPlannerActions, useMealWeek, usePlannerRecipes } from "../model/useMealPlanner";

export default function PlanRecipeModal({
  initialRecipe, initialServings, editing, date = localDate(), slot = "DINNER", allowSearch = true, onClose, onSaved,
}: {
  initialRecipe?: Recipe;
  initialServings?: number;
  editing?: PlannedMeal;
  date?: string;
  slot?: MealSlot;
  allowSearch?: boolean;
  onClose: () => void;
  onSaved?: (date: string) => void;
}) {
  const { notify } = useToast();
  const actions = useMealPlannerActions();
  const [selected, setSelected] = useState(initialRecipe ?? editing?.recipe ?? null);
  const [search, setSearch] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);
  const [mealDate, setMealDate] = useState(date);
  const [mealSlot, setMealSlot] = useState(slot);
  const [servings, setServings] = useState(() => Math.min(24, Math.max(1,
    initialServings ?? editing?.servings ?? initialRecipe?.servings ?? 2,
  )));
  const [confirmation, setConfirmation] = useState("");
  const submitted = useRef(false);
  const choices = usePlannerRecipes(search, savedOnly, !selected);
  const destination = useMealWeek(selected && mealDate && /^\d{4}-\d{2}-\d{2}$/.test(mealDate) ? mealWeekStart(mealDate) : null);
  const replacing = destination.week?.meals.find((meal) => meal.date === mealDate && meal.slot === mealSlot && meal.id !== editing?.id);
  const replacementKey = replacing ? `${replacing.id}:${replacing.revision}:${selected?.id}:${servings}` : "";

  const savingSlot = destination.pendingSlots.has(mealDate + "/" + mealSlot);
  const unavailable = destination.loading || (destination.error && !destination.week);
  const canSave = Boolean(selected && mealDate && Number.isInteger(servings) && servings >= 1 && servings <= 24
    && !unavailable && !savingSlot && (!replacing || confirmation === replacementKey));

  function save(event: FormEvent) {
    event.preventDefault();
    if (!selected || !canSave || submitted.current) return;
    submitted.current = true;
    void actions.saveMeal({
      date: mealDate, slot: mealSlot, servings,
      entryId: editing?.id, entryRevision: editing?.revision,
      replaceId: replacing?.id, replaceRevision: replacing?.revision,
    }, selected, editing).then(
      () => notify.success(editing ? "Meal updated" : "Meal planned"),
      (failure) => notify.error(failure instanceof Error ? failure.message : "Couldn’t save the meal."),
    );
    onSaved?.(mealDate);
    onClose();
  }

  return (
    <Modal isOpen onClose={onClose} title={editing ? "Edit meal" : "Plan a meal"} maxWidth="max-w-lg">
      {!selected ? (
        <div className="space-y-4 p-4 sm:p-6">
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute left-3 top-3 text-gray-500" aria-hidden="true" />
            <input autoFocus aria-label="Find a recipe to plan" placeholder="Search recipes" className="kitchen-input w-full pl-10!"
              value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={savedOnly} onChange={(event) => setSavedOnly(event.target.checked)} className="size-4 accent-[#e02f21]" />
            Saved recipes only
          </label>
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {choices.loading ? <SkeletonRows label="Loading recipes" thumbnail /> : choices.recipes.map((recipe) => (
              <button type="button" key={recipe.id} onClick={() => {
                setSelected(recipe);
                setServings(Math.min(24, Math.max(1, recipe.servings || 2)));
                setConfirmation("");
              }} className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800">
                {recipe.image
                  ? <img src={recipe.image} alt="" loading="lazy" className="size-14 shrink-0 rounded-lg object-cover" />
                  : <CalendarDays size={24} aria-hidden="true" className="m-4 shrink-0 text-[#e02f21]" />}
                <span className="min-w-0">
                  <span className="block break-words font-semibold">{recipe.title || "Untitled recipe"}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-gray-600 dark:text-gray-300">
                    {recipeTime(recipe) > 0 && <><Clock size={14} />{recipeTime(recipe)} min · </>}{recipe.author?.name}
                  </span>
                </span>
              </button>
            ))}
            {choices.error && (
              <div role="alert" className="flex flex-wrap items-center gap-2 p-2 text-sm">
                <span>Couldn’t load recipes.</span>
                <Button variant="secondary" size="sm" onClick={() => void (choices.nextError ? choices.more() : choices.retry())}>Try again</Button>
              </div>
            )}
            {!choices.loading && !choices.error && choices.recipes.length === 0 && (
              <p className="py-6 text-center text-sm text-gray-600 dark:text-gray-300">No recipes found.</p>
            )}
            {!choices.loading && !choices.error && choices.hasMore && (
              <Button variant="secondary" size="sm" className="w-full" loading={choices.fetchingMore} onClick={() => void choices.more()}>More recipes</Button>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={save} className="space-y-4 p-4 sm:p-6">
          <div className="flex items-center gap-3 rounded-xl bg-gray-50 p-3 dark:bg-gray-800">
            {selected.image && <img src={selected.image} alt="" className="size-14 shrink-0 rounded-lg object-cover" />}
            <div className="min-w-0">
              <p className="break-words font-semibold">{selected.title || "Untitled recipe"}</p>
              {allowSearch && <button type="button" onClick={() => { setSelected(null); setConfirmation(""); }} className="text-sm font-semibold text-[#e02f21]">Choose another recipe</button>}
            </div>
          </div>
          <label className="block text-sm font-semibold">
            Day
            <input type="date" required value={mealDate} onChange={(event) => setMealDate(event.target.value)} className="kitchen-input mt-1 block w-full" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="min-w-0 text-sm font-semibold">
              Meal
              <select aria-label="Meal" value={mealSlot} onChange={(event) => setMealSlot(event.target.value as MealSlot)} className="kitchen-input mt-1 block w-full">
                {mealSlots.map((value) => <option key={value} value={value}>{mealSlotLabels[value]}</option>)}
              </select>
            </label>
            <label className="min-w-0 text-sm font-semibold">
              Servings
              <input type="number" min={1} max={24} required value={servings || ""}
                onChange={(event) => setServings(Number(event.target.value))} className="kitchen-input mt-1 block w-full" />
            </label>
          </div>
          {destination.loading && <p role="status" className="text-sm text-gray-600 dark:text-gray-300">Checking this meal slot…</p>}
          {destination.error && !destination.week && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              Couldn’t check this meal slot. <button type="button" className="font-semibold underline" onClick={() => void destination.retry()}>Try again</button>
            </p>
          )}
          {replacing && (
            <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
              <input type="checkbox" checked={confirmation === replacementKey} className="mt-0.5 size-4 shrink-0 accent-[#e02f21]"
                onChange={(event) => setConfirmation(event.target.checked ? replacementKey : "")} />
              <span>Replace {replacing.recipe?.title || "the unavailable recipe"} planned for {mealSlotLabels[mealSlot].toLowerCase()}.</span>
            </label>
          )}
          {savingSlot && <p role="status" className="text-sm text-gray-600 dark:text-gray-300">Saving changes to this meal slot…</p>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-700">
            <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" icon={Check} size="sm" disabled={!canSave}>
              {replacing ? "Replace meal" : editing ? "Save changes" : "Plan this meal"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
