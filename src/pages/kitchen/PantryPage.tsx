import { useEffect, useRef, useState, type FormEvent } from "react";
import { Carrot, Check, Pencil, Plus, Search, X } from "lucide-react";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import KitchenLayout from "../../features/kitchen/components/KitchenLayout";
import RecipeCard from "../../features/kitchen/components/RecipeCard";
import SaveRecipeModal from "../../features/kitchen/components/SaveRecipeModal";
import type { PantryItem, PantryMatchMode } from "../../features/kitchen/api/pantry.api";
import { pantryIngredientKey, type Recipe } from "../../features/kitchen/model/recipe-utils";
import { usePantry } from "../../features/kitchen/model/usePantry";
import { useKitchenViewer, useRecipeLibrary } from "../../features/kitchen/model/useRecipeLibrary";

const suggestions = ["Potato", "Garlic", "Tomato", "Onion", "Rice", "Pasta", "Carrot", "Chickpeas", "Flour", "Eggs", "Milk", "Olive oil", "Salt"];
const matchModes: { value: PantryMatchMode; label: string }[] = [
  { value: "ALL", label: "All matches" },
  { value: "READY", label: "Ready to cook" },
  { value: "FEW_MISSING", label: "Missing 1–2 ingredients" },
];
const grid = "grid gap-4 sm:grid-cols-2 xl:grid-cols-3";
const chipAction = "grid size-8 shrink-0 place-items-center rounded-full hover:bg-emerald-100 dark:hover:bg-emerald-900";

function QueryError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="kitchen-panel flex flex-wrap items-center gap-3 p-4">
      <p>{message}</p>
      <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>
    </div>
  );
}

export default function PantryPage() {
  const { actor, demo } = useKitchenViewer();
  return <Pantry key={actor?.id} demo={demo} />;
}

function Pantry({ demo }: { demo: boolean }) {
  const [input, setInput] = useState("");
  const [maxTime, setMaxTime] = useState<number | null>(null);
  const [mode, setMode] = useState<PantryMatchMode>("ALL");
  const [saving, setSaving] = useState<Recipe | null>(null);
  const [editing, setEditing] = useState<PantryItem | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const sentinel = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);

  const pantry = usePantry(maxTime, mode);
  const { items, itemsLoading, itemsError, matchesQuery, matches } = pantry;
  const { bookmarks } = useRecipeLibrary(matches.length > 0);
  const { fetchNextPage, hasNextPage, isFetching, isFetchNextPageError, isError } = matchesQuery;
  const singleMatch = matches.length === 1 && !hasNextPage;
  const showFilters = items.length > 0;
  const canWrite = !itemsLoading && (!itemsError || showFilters) && !busy;
  const ingredientKeys = new Set(items.map(({ name }) => pantryIngredientKey(name)));
  const availableSuggestions = suggestions.filter((name) => !ingredientKeys.has(pantryIngredientKey(name)));
  const canPrefetch = Boolean(hasNextPage && !isFetching && !isError);

  useEffect(() => {
    if (!canPrefetch || !sentinel.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void fetchNextPage({ cancelRefetch: false });
    }, { rootMargin: "0px 0px 350px 0px" });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [canPrefetch, fetchNextPage]);

  async function perform(action: string, work: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(action);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn’t update your pantry.");
    } finally {
      setBusy("");
      inFlight.current = false;
    }
  }

  function add(value: string, fromInput = false) {
    const names = value.split(/[,\n]/).map((name) => name.trim()).filter(Boolean);
    if (!canWrite || !names.length) return;
    void perform(fromInput ? "add" : value, async () => {
      await pantry.add(names);
      if (fromInput) setInput("");
    });
  }

  function handleEdit(event: FormEvent) {
    event.preventDefault();
    if (!editing?.name.trim() || busy) return;
    void perform("edit", async () => {
      await pantry.rename(editing.id, editing.name);
      setEditing(null);
    });
  }

  function clearFilters() {
    setMode("ALL");
    setMaxTime(null);
  }

  function importIngredients() {
    void perform("import", async () => {
      const { imported, skipped } = await pantry.importItems();
      setNotice(skipped
        ? `${imported ? "Pantry updated. " : ""}${skipped} device ${skipped === 1 ? "entry needs" : "entries need"} an ingredient name before import.`
        : "Your device ingredients are now in your pantry.");
    });
  }

  return (
    <KitchenLayout
      title="A little inspiration from your pantry"
      description="Add the ingredients you have and find recipes you can make with them."
      storageLabel={demo ? "Saved on this device" : "Saved to your account"}
    >
      <section aria-labelledby="pantry-ingredients" className="kitchen-panel space-y-4 p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
            <Carrot size={24} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[17px] leading-6 font-semibold" id="pantry-ingredients">What’s in your kitchen?</h2>
            <p className="text-sm text-gray-600 dark:text-gray-300" id="pantry-entry-help">Separate multiple ingredients with commas.</p>
          </div>
        </div>

        {Boolean(pantry.importable.length) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-50 p-3 dark:bg-gray-800">
            <p className="text-sm">You have ingredients saved on this device.</p>
            <Button variant="secondary" size="sm" disabled={!canWrite} loading={busy === "import"} onClick={importIngredients}>
              Import ingredients
            </Button>
          </div>
        )}

        <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); add(input, true); }}>
          <div className="relative min-w-[8rem] flex-1">
            <Search size={17} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-500" aria-hidden="true" />
            <input
              className="kitchen-input w-full pl-9!"
              aria-label="Pantry ingredients"
              aria-describedby="pantry-entry-help"
              placeholder="e.g. potato, garlic, চাল"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              readOnly={busy === "add"}
              maxLength={500}
            />
          </div>
          <Button type="submit" size="sm" icon={Plus} loading={busy === "add"} disabled={!canWrite || !input.trim()}>Add</Button>
        </form>

        {error && !editing && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        {notice && <p role="status" className="text-sm text-gray-600 dark:text-gray-300">{notice}</p>}

        {itemsLoading ? (
          <div role="status" aria-label="Loading pantry ingredients" className="flex flex-wrap gap-2">
            {[1, 2, 3].map((n) => <div key={n} className="h-9 w-24 rounded-full bg-gray-200 motion-safe:animate-pulse dark:bg-gray-700" />)}
          </div>
        ) : Boolean(items.length) && (
          <ul aria-label="Ingredients in your pantry" className="flex flex-wrap gap-2">
            {items.map(({ id, name }) => (
              <li key={id} className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-2xl bg-emerald-50 py-1 pr-1 pl-3 text-[15px] leading-5 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100">
                <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
                <button type="button" className={chipAction} aria-label={`Edit ${name}`} disabled={!canWrite} onClick={() => { setError(""); setEditing({ id, name }); }}>
                  <Pencil size={15} aria-hidden="true" />
                </button>
                <button type="button" className={chipAction} aria-label={`Remove ${name}`} disabled={!canWrite} onClick={() => void perform(id, () => pantry.remove(id))}>
                  <X size={17} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {itemsError && <QueryError message="Couldn’t load your pantry." onRetry={() => void pantry.retryItems()} />}

        {!itemsLoading && Boolean(availableSuggestions.length) && (
          <div className="space-y-2 border-t border-gray-100 pt-3 dark:border-gray-700">
            <p className="text-sm font-semibold text-gray-600 dark:text-gray-300">Common ingredients</p>
            <div className="flex flex-wrap gap-2">
              {availableSuggestions.map((name) => (
                <button key={name} type="button" disabled={!canWrite} onClick={() => add(name)} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-gray-200 px-3 text-sm text-gray-700 enabled:hover:border-[#e02f21] enabled:hover:text-[#e02f21] disabled:opacity-60 dark:border-gray-700 dark:text-gray-200">
                  <Plus size={14} aria-hidden="true" />{name}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {(!itemsLoading && (!itemsError || showFilters)) && (
        <section aria-labelledby="pantry-recipes" className="space-y-4">
          <h2 id="pantry-recipes" className="text-[17px] leading-6 font-semibold">Cook with what you have</h2>
          {showFilters && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Ingredient match" className="flex flex-wrap gap-2">
                {matchModes.map(({ value, label }) => (
                  <Button key={value} size="sm" variant={mode === value ? "primary" : "outline"} aria-pressed={mode === value} onClick={() => setMode(value)}>
                    {label}
                  </Button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                Cooking time
                <select className="kitchen-input" value={maxTime ?? ""} onChange={(event) => setMaxTime(Number(event.target.value) || null)}>
                  <option value="">Any time</option>
                  {[15, 30, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} min or less</option>)}
                </select>
              </label>
            </div>
          )}

          {showFilters && !demo && matchesQuery.isPending ? (
            <div role="status" aria-label="Loading recipe matches" className={grid}>
              {[1, 2, 3].map((n) => <div key={n} className="h-72 rounded-2xl bg-gray-200 motion-safe:animate-pulse dark:bg-gray-800" />)}
            </div>
          ) : showFilters && isError && !matches.length ? (
            <QueryError message="Couldn’t load recipe matches." onRetry={() => void pantry.retryMatches()} />
          ) : matches.length ? (
            <>
              <p className="text-sm text-gray-600 dark:text-gray-300">Matches use ingredient names. Check the quantities in the full recipe before cooking.</p>
              <div className={singleMatch ? "@container" : grid}>
                {matches.map(({ recipe, missing, matchedCount, totalCount }) => (
                  <RecipeCard key={recipe.id} recipe={recipe} saved={bookmarks.has(recipe.id)} onSave={() => setSaving(recipe)} wide={singleMatch}>
                    <div className="space-y-1.5 border-t border-gray-100 pt-3 dark:border-gray-700">
                      <p className={missing.length ? "text-sm font-semibold" : "flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400"}>
                        {missing.length ? `${matchedCount} of ${totalCount} ingredients in your pantry` : <><Check size={16} aria-hidden="true" /> All ingredients in your pantry</>}
                      </p>
                      {missing.length > 0 && <p className="text-sm text-gray-600 [overflow-wrap:anywhere] dark:text-gray-300">Still need {missing.join(", ")}</p>}
                    </div>
                  </RecipeCard>
                ))}
              </div>
              {isError ? (
                <QueryError message={isFetchNextPageError ? "Couldn’t load more recipe matches." : "Couldn’t refresh recipe matches."} onRetry={() => void pantry.retryMatches()} />
              ) : (
                <>
                  {matchesQuery.isFetchingNextPage && <p role="status" className="py-2 text-center text-sm text-gray-600 dark:text-gray-300">Finding more matches…</p>}
                  {hasNextPage && <div ref={sentinel} className="h-px" aria-hidden="true" />}
                  {hasNextPage && typeof IntersectionObserver === "undefined" && (
                    <Button variant="secondary" loading={matchesQuery.isFetchingNextPage} onClick={() => void fetchNextPage()}>Show more recipes</Button>
                  )}
                </>
              )}
            </>
          ) : (
            <div className="kitchen-panel p-8 text-center sm:py-12">
              <Carrot size={32} className="mx-auto mb-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <p className="text-[17px] font-semibold">{showFilters ? "No recipes match yet" : "Start with an ingredient"}</p>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                {showFilters ? "Add another ingredient or change your filters." : "Add something from your kitchen to find recipe matches."}
              </p>
              {showFilters && (mode !== "ALL" || maxTime !== null) && (
                <Button variant="secondary" size="sm" className="mt-4" onClick={clearFilters}>Clear filters</Button>
              )}
            </div>
          )}
        </section>
      )}

      {editing && (
        <Modal isOpen title="Edit ingredient" maxWidth="max-w-sm" onClose={() => { if (!busy) { setEditing(null); setError(""); } }}>
          <form onSubmit={handleEdit} className="space-y-4 p-5 sm:p-6">
            <label className="block space-y-1.5 text-sm font-medium">
              Ingredient name
              <input
                className="kitchen-input block w-full"
                value={editing.name}
                autoFocus
                maxLength={80}
                readOnly={busy === "edit"}
                onChange={(event) => setEditing({ id: editing.id, name: event.target.value })}
              />
            </label>
            {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" size="sm" disabled={Boolean(busy)} onClick={() => { setEditing(null); setError(""); }}>Cancel</Button>
              <Button type="submit" size="sm" loading={busy === "edit"} disabled={!editing.name.trim()}>Save</Button>
            </div>
          </form>
        </Modal>
      )}
      {saving && <SaveRecipeModal recipe={saving} onClose={() => setSaving(null)} />}
    </KitchenLayout>
  );
}
