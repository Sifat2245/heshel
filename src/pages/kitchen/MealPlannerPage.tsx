import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, ShoppingBasket, Trash2, Copy, Check, Sun, Moon, Coffee, Pencil } from "lucide-react";
import Button from "../../components/ui/Button";
import { SkeletonRows } from "../../components/ui/Skeleton";
import { useToast } from "../../context/ToastContext";
import { mealSlotLabels, mealSlots, type MealSlot, type MealWeek } from "../../features/kitchen/api/meal-planner.api";
import KitchenLayout from "../../features/kitchen/components/KitchenLayout";
import PlanRecipeModal from "../../features/kitchen/components/PlanRecipeModal";
import { formatMealDate, mealWeekStart, shiftDate } from "../../features/kitchen/model/meal-planner-dates";
import { localDate } from "../../features/kitchen/model/recipe-utils";
import { useMealPlannerActions, useMealWeek } from "../../features/kitchen/model/useMealPlanner";

const slotIcons = { BREAKFAST: Coffee, LUNCH: Sun, DINNER: Moon };

export default function MealPlannerPage() {
  const [selectedDate, setSelectedDate] = useState(localDate);
  const [picker, setPicker] = useState<{ slot: MealSlot; editId?: string } | null>(null);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState("");
  const { notify } = useToast();
  const start = mealWeekStart(selectedDate);
  const days = Array.from({ length: 7 }, (_, index) => shiftDate(start, index));
  const { week, loading, error: weekError, retry, demo, pendingSlots, syncingIngredients } = useMealWeek(start);
  const actions = useMealPlannerActions();
  const meals = week?.meals ?? [];
  const legacyCount = actions.importable.meals.length + actions.importable.items.length;
  const current = meals.find((meal) => meal.id === picker?.editId);
  const canEdit = Boolean(week);
  const recipeCount = new Set(meals.flatMap(({ recipe }) => recipe ? [recipe.id] : [])).size;

  async function perform(work: () => Promise<void>) {
    try {
      await work();
    } catch (failure) {
      notify.error(failure instanceof Error ? failure.message : "Couldn’t update the meal planner.");
    }
  }

  return (
    <KitchenLayout
      title="Meal planner"
      description="Plan meals for the week and build your shopping list."
      storageLabel={demo ? "Saved on this device" : "Saved to your account"}
      action={<Button icon={Plus} disabled={!canEdit} onClick={() => setPicker({ slot: "DINNER" })}>Plan a meal</Button>}
    >
      {(legacyCount > 0 || actions.unlinkedItems > 0 || importNotice) && (
        <div className="kitchen-panel flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="space-y-1 text-sm">
            {legacyCount > 0 && <p>Import meals from this device into their original dates. Import manual shopping items into the displayed week.</p>}
            {actions.unlinkedItems > 0 && <p>To include ingredients previously added from recipe posts, add them again from those posts.</p>}
            {importNotice && <p role="status">{importNotice}</p>}
          </div>
          {legacyCount > 0 && <Button variant="secondary" size="sm" disabled={!canEdit} loading={importing} onClick={() => {
            setImporting(true);
            void perform(async () => {
              const { imported, skipped } = await actions.importDevice(start);
              setImportNotice(`Imported ${imported} ${imported === 1 ? "entry" : "entries"}.${skipped ? ` ${skipped} stayed on this device because recipes were unavailable or slots were occupied.` : ""}`);
            }).finally(() => setImporting(false));
          }}>Import from this device</Button>}
        </div>
      )}
      {weekError && (
        <div role="alert" className="kitchen-panel flex flex-wrap items-center gap-3 p-4">
          <p>Couldn’t load this week.</p>
          <Button variant="secondary" size="sm" onClick={() => void retry()}>Try again</Button>
        </div>
      )}
      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,23rem)]">
        <section className="kitchen-panel min-w-0 space-y-5 p-3 sm:p-6" aria-label="Meal calendar">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold">
              {formatMealDate(start, { month: "short", day: "numeric" })} – {formatMealDate(days[6], { month: "short", day: "numeric", year: "numeric" })}
            </h2>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="none" className="size-9" aria-label="Previous week" onClick={() => setSelectedDate(shiftDate(start, -7))}><ChevronLeft size={18} /></Button>
              <Button variant="ghost" size="sm" onClick={() => setSelectedDate(localDate())}>Today</Button>
              <Button variant="ghost" size="none" className="size-9" aria-label="Next week" onClick={() => setSelectedDate(shiftDate(start, 7))}><ChevronRight size={18} /></Button>
            </div>
          </div>
          {week && <p className="text-sm text-gray-600 dark:text-gray-300">
            {meals.length} {meals.length === 1 ? "meal" : "meals"} this week · {recipeCount} {recipeCount === 1 ? "recipe" : "different recipes"}
          </p>}
          <div className="grid grid-cols-7 gap-0.5 sm:gap-1" role="group" aria-label="Choose a day">
            {days.map((date) => (
              <button type="button" key={date} aria-pressed={selectedDate === date}
                aria-label={formatMealDate(date, { dateStyle: "full" })} onClick={() => setSelectedDate(date)}
                className={`min-w-0 rounded-lg py-2 text-center sm:rounded-xl sm:py-3 ${selectedDate === date ? "bg-[#e02f21] text-white" : "hover:bg-gray-100 dark:hover:bg-gray-800"}`}>
                <span className="block text-[11px] sm:text-xs">{formatMealDate(date, { weekday: "short" })}</span>
                <span className="block text-base font-bold sm:text-lg">{Number(date.slice(-2))}</span>
                <span className={`mx-auto mt-1 block size-1.5 rounded-full ${meals.some((meal) => meal.date === date) ? selectedDate === date ? "bg-white" : "bg-[#e02f21]" : "bg-transparent"}`} />
              </button>
            ))}
          </div>
          <div className="space-y-3 border-t border-gray-100 pt-4 dark:border-gray-700">
            <h3 className="text-[17px] font-semibold">{formatMealDate(selectedDate, { weekday: "long", month: "short", day: "numeric" })}</h3>
            {loading ? <SkeletonRows label="Loading meals" /> : week && mealSlots.map((slot) => {
              const name = mealSlotLabels[slot];
              const Icon = slotIcons[slot];
              const meal = meals.find((item) => item.date === selectedDate && item.slot === slot);
              const savingSlot = pendingSlots.has(selectedDate + "/" + slot);
              return (
                <div key={slot} className="rounded-xl border border-gray-200 p-3 sm:p-4 dark:border-gray-700">
                  <div className="mb-2 flex items-center justify-between gap-1">
                    <h4 className="flex items-center gap-2 text-sm font-semibold text-gray-600 dark:text-gray-300"><Icon size={16} aria-hidden="true" />{name}</h4>
                    {meal && <Button variant="ghost" size="none" className="size-8" aria-label={`Remove ${name.toLowerCase()} from plan`}
                      disabled={savingSlot} onClick={() => void perform(() => actions.removeMeal(meal))}><Trash2 size={16} /></Button>}
                  </div>
                  {meal ? (
                    <div className="flex items-center gap-3">
                      {meal.recipe?.image && <img src={meal.recipe.image} alt="" className="size-14 shrink-0 rounded-lg object-cover" />}
                      <div className="min-w-0">
                        {meal.recipe
                          ? <Link className="break-words font-semibold hover:underline" to={`/post/${meal.recipe.id}`}>{meal.recipe.title || "Untitled recipe"}</Link>
                          : <p className="font-semibold">Recipe unavailable</p>}
                        <p className="text-sm text-gray-600 dark:text-gray-300">Serves {meal.servings}</p>
                        <button type="button" disabled={savingSlot} className="text-sm font-semibold text-[#e02f21] disabled:opacity-50"
                          onClick={() => setPicker({ slot, editId: meal.id })}>Change meal</button>
                      </div>
                    </div>
                  ) : (
                    <Button size="sm" variant="outline" className="w-full" icon={Plus} disabled={savingSlot} onClick={() => setPicker({ slot })}>
                      Plan {name.toLowerCase()}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
        {loading ? <div className="kitchen-panel self-start p-4"><SkeletonRows label="Loading shopping list" /></div> : week && (
          <ShoppingList key={start} week={week} syncingIngredients={syncingIngredients} perform={perform} actions={actions} />
        )}
      </div>
      {picker && <PlanRecipeModal
        editing={current} date={selectedDate} slot={picker.slot}
        onClose={() => setPicker(null)} onSaved={setSelectedDate}
      />}
    </KitchenLayout>
  );
}

function ShoppingList({ week, syncingIngredients, perform, actions }: {
  week: MealWeek;
  syncingIngredients: boolean;
  perform: (work: () => Promise<void>) => Promise<void>;
  actions: ReturnType<typeof useMealPlannerActions>;
}) {
  const { notify } = useToast();
  const [{ text, editing }, setDraft] = useState<{ text: string; editing?: string }>({ text: "" });
  const remaining = week.shopping.filter((item) => !item.checked);
  function save(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    setDraft({ text: "" });
    void perform(async () => {
      try {
        await actions.saveItem(week.weekStart, text, editing);
      } catch (failure) {
        setDraft((draft) => draft.text || draft.editing ? draft : { text, editing });
        throw failure;
      }
    });
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(remaining.map(({ text, sources }) => `• ${text}${sources.length ? ` (${sources.join(", ")})` : ""}`).join("\n"));
      notify.success("Shopping list copied");
    } catch {
      notify.error("Couldn’t copy the shopping list.");
    }
  }

  return (
    <aside className="kitchen-panel min-w-0 space-y-4 self-start p-3 sm:p-5" aria-label="Shopping list">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold"><ShoppingBasket size={20} className="text-[#e02f21]" />Shopping list</h2>
        <Button variant="ghost" size="none" className="size-9" aria-label="Copy shopping list" disabled={!remaining.length}
          onClick={() => void copy()}><Copy size={17} /></Button>
      </div>
      {syncingIngredients && <p role="status" className="text-sm text-gray-600 dark:text-gray-300">Updating recipe ingredients…</p>}
      <form onSubmit={save} className="flex flex-wrap gap-2">
        <input aria-label={editing ? "Edit shopping item" : "Extra shopping item"} placeholder="Add something else" value={text} maxLength={120}
          onChange={(event) => setDraft({ text: event.target.value, editing })} className="kitchen-input min-w-[7rem] flex-1" />
        <Button type="submit" size="sm" icon={editing ? Check : Plus} disabled={!text.trim()}>{editing ? "Save" : "Add"}</Button>
        {editing && <Button variant="ghost" size="sm" onClick={() => setDraft({ text: "" })}>Cancel</Button>}
      </form>
      {week.shopping.length ? (
        <ul className="divide-y divide-gray-100 dark:divide-gray-700">
          {week.shopping.map((item) => (
            <li key={item.key} className="flex items-start gap-1 py-2.5">
              <label className="flex min-w-0 flex-1 items-start gap-2">
                <input type="checkbox" checked={item.checked} onChange={(event) => {
                  const checked = event.target.checked;
                  void perform(() => actions.check(week.weekStart, item.key, checked));
                }} className="mt-1 size-4 shrink-0 accent-[#e02f21]" />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className={`block text-[15px] ${item.checked ? "text-gray-500 line-through" : ""}`}>{item.text}</span>
                  {item.sources.length > 0 && <span className="block text-xs text-gray-600 dark:text-gray-300">{item.sources.join(" • ")}</span>}
                </span>
              </label>
              {item.id && <>
                <Button variant="ghost" size="none" className="size-8 shrink-0" aria-label={`Edit ${item.text}`}
                  onClick={() => setDraft({ text: item.text, editing: item.id ?? undefined })}><Pencil size={15} /></Button>
                <Button variant="ghost" size="none" className="size-8 shrink-0" aria-label={`Remove ${item.text}`} onClick={() => {
                  const id = item.id!;
                  if (editing === id) setDraft({ text: "" });
                  void perform(() => actions.removeItem(week.weekStart, id));
                }}><Trash2 size={15} /></Button>
              </>}
            </li>
          ))}
        </ul>
      ) : <p className="py-4 text-center text-sm text-gray-600 dark:text-gray-300">Plan a meal or add an item to start the list.</p>}
      {week.shopping.length > 0 && <p className="text-xs text-gray-600 dark:text-gray-300">{week.shopping.length - remaining.length} of {week.shopping.length} picked up · {remaining.length} left</p>}
      {week.addedRecipes.length > 0 && (
        <div className="space-y-1 border-t border-gray-100 pt-3 dark:border-gray-700">
          <h3 className="text-sm font-semibold">Ingredients added from recipes</h3>
          <ul>
            {week.addedRecipes.map(({ recipe, servings }) => (
              <li key={recipe.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 break-words">{recipe.title || "Recipe"} · serves {servings}</span>
                <Button variant="ghost" size="none" className="size-8 shrink-0" aria-label={`Remove extra ingredients for ${recipe.title || "recipe"}`}
                  onClick={() => void perform(() => actions.shoppingRecipe(week.weekStart, recipe, null))}><Trash2 size={15} /></Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
