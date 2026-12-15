import { useEffect, useMemo, useState } from "react";
import { CombinedGraphQLErrors } from "@apollo/client/errors";
import { useInfiniteQuery, useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { mealPlannerApi, mealSlotLabels, mealSlots, type LegacyMeals, type MealInput, type MealSlot, type MealWeek, type PlannedMeal } from "../api/meal-planner.api";
import { kitchenId, rememberRecipe, shoppingItems, useKitchen, type KitchenState } from "./kitchen-store";
import { mealWeekStart, shiftDate } from "./meal-planner-dates";
import { ingredientText, localDate, scaleIngredient, type Recipe } from "./recipe-utils";
import { useKitchenViewer } from "./useRecipeLibrary";

const defaultZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const slotFromLabel = (name: string) => mealSlots.find((slot) => mealSlotLabels[slot] === name || slot === name);
const currentWeek = () => mealWeekStart(localDate());

type WeekChange = {
  start: string;
  apply: (week: MealWeek) => MealWeek;
  slots?: string[];
  reload?: boolean;
};
type PlannerWrite = { changes: WeekChange[]; send: () => Promise<unknown> };
const mealSlotKey = (date: string, slot: MealSlot) => date + "/" + slot;
const weekKey = (viewer: string[], start: string | null) => ["mealPlanWeek", ...viewer, start];
const writeKey = (viewer: string[]) => ["mealPlannerWrite", ...viewer];

function usePlannerWrite(viewer: string[]) {
  const client = useQueryClient();
  return useMutation<void, Error, PlannerWrite>({
    mutationKey: writeKey(viewer),
    scope: { id: JSON.stringify(writeKey(viewer)) },
    mutationFn: async ({ send, changes }) => {
      await send();
      await Promise.all(changes.map(async (change) => {
        const queryKey = weekKey(viewer, change.start);
        const query = client.getQueryCache().find<MealWeek>({ queryKey });
        // Let a read already in flight settle before committing the confirmed change.
        if (query?.state.fetchStatus === "fetching") await query.promise?.catch(() => {});
        if (change.reload) {
          await client.invalidateQueries({ queryKey, exact: true, refetchType: "all" }, { cancelRefetch: false });
        } else {
          client.setQueryData<MealWeek>(queryKey, (week) => week && change.apply(week));
        }
      }));
    },
    onError: (error, { changes }) => {
      if (!CombinedGraphQLErrors.is(error) || !error.errors.some(({ extensions }) =>
        extensions?.code === "MEAL_PLAN_CONFLICT" || extensions?.code === "MEAL_SLOT_OCCUPIED" || extensions?.code === "NOT_FOUND")) return;
      for (const { start } of changes) {
        void client.invalidateQueries({ queryKey: weekKey(viewer, start), exact: true }, { cancelRefetch: false });
      }
    },
  });
}

function demoWeek(state: KitchenState, start: string): MealWeek {
  const dates = Array.from({ length: 7 }, (_, index) => shiftDate(start, index));
  const meals = state.meals.flatMap(({ id, date, slot, servings, revision, recipeId }) => {
    const value = slotFromLabel(slot);
    return value && dates.includes(date) ? [{
      id, date, slot: value, servings, revision: revision ?? 1,
      recipe: state.recipes.find((recipe) => recipe.id === recipeId) ?? null,
    }] : [];
  });
  const extras = state.shopping.filter((item) => (item.weekStart ?? currentWeek()) === start);
  const shopping = shoppingItems({ ...state, shopping: extras }, dates).map((item) => ({
    id: extras.some(({ id }) => id === item.id) ? item.id : null,
    key: item.id,
    text: item.text,
    sources: item.source ? [item.source] : [],
    kind: extras.some(({ id }) => id === item.id) ? "MANUAL" as const : "GENERATED" as const,
    checked: state.checkedShopping.includes(item.id),
  }));
  return { weekStart: start, timeZone: null, meals, shopping, addedRecipes: [] };
}

export function useMealWeek(start: string | null) {
  const { actor, demo, token, key } = useKitchenViewer();
  const { state } = useKitchen();
  const query = useQuery({
    queryKey: weekKey(key, start),
    enabled: Boolean(actor && start) && !demo,
    queryFn: () => mealPlannerApi(token).week(start!),
    staleTime: 20_000,
  });
  const pending = useMutationState({
    filters: { mutationKey: writeKey(key), exact: true, status: "pending" },
    select: (mutation) => (mutation.state.variables as PlannerWrite).changes,
  });
  const changes = pending.flat().filter((change) => change.start === start);
  const week = changes.reduce((current, change) => current && change.apply(current), query.data);
  const local = useMemo(() => demo && start ? demoWeek(state, start) : undefined, [demo, start, state]);
  return {
    demo, week: demo ? local : week, loading: Boolean(start) && !demo && query.isPending,
    error: !demo && query.isError, retry: query.refetch,
    pendingSlots: new Set(changes.flatMap(({ slots }) => slots ?? [])),
    syncingIngredients: changes.some(({ reload }) => reload),
  };
}

export function usePlannerRecipes(search: string, savedOnly: boolean, enabled: boolean) {
  const { actor, demo, token, key } = useKitchenViewer();
  const { state } = useKitchen();
  const [term, setTerm] = useState(search.trim());
  useEffect(() => {
    const id = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(id);
  }, [search]);
  const query = useInfiniteQuery({
    queryKey: ["mealPlannerRecipes", ...key, term, savedOnly],
    enabled: Boolean(actor) && !demo && enabled,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => mealPlannerApi(token).recipes(term, savedOnly, pageParam),
    getNextPageParam: ({ endCursor }) => endCursor || undefined,
    staleTime: 30_000,
  });
  const local = useMemo(() => {
    if (!demo) return [];
    const saved = new Set(state.bookmarks ?? state.collections.flatMap(({ recipeIds }) => recipeIds));
    return state.recipes.filter((recipe) => (!savedOnly || saved.has(recipe.id))
      && [recipe.title, recipe.cuisine, recipe.author?.name].some((value) => value?.toLowerCase().includes(term.toLowerCase())));
  }, [demo, savedOnly, state, term]);
  return {
    recipes: demo ? local : query.data?.pages.flatMap(({ nodes }) => nodes) ?? [],
    loading: !demo && (query.isPending || term !== search.trim()),
    error: !demo && query.isError,
    nextError: query.isFetchNextPageError,
    hasMore: !demo && query.hasNextPage,
    fetchingMore: query.isFetchingNextPage,
    more: query.fetchNextPage,
    retry: query.refetch,
  };
}

function deviceEntries(state: KitchenState): LegacyMeals {
  const meals = state.meals.flatMap(({ date, slot, recipeId, servings, id }) => {
    const value = slotFromLabel(slot);
    return value && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isInteger(servings) && servings >= 1 && servings <= 24
      ? [{ localId: id, date, slot: value, recipeId, servings }] : [];
  });
  const items = state.shopping.filter((item) => !item.source && item.text.trim() && Array.from(item.text.trim()).length <= 120)
    .map(({ id, text }) => ({ localId: id, text, checked: state.checkedShopping.includes(id) }));
  return { meals, items };
}

export function useMealPlannerActions() {
  const { token, key, demo, actor } = useKitchenViewer();
  const { state, update } = useKitchen();
  const client = useQueryClient();
  const api = mealPlannerApi(token);
  const { mutateAsync: commit } = usePlannerWrite(key);
  const importable = useMemo(() => !demo && actor ? deviceEntries(state) : { meals: [], items: [] }, [demo, actor, state]);
  const unlinkedItems = !demo ? state.shopping.filter((item) => Boolean(item.source)).length : 0;

  async function refresh() {
    await client.invalidateQueries({ queryKey: ["mealPlanWeek", ...key] }, { cancelRefetch: false });
  }

  return {
    importable,
    unlinkedItems,
    refresh,
    async saveMeal(input: Omit<MealInput, "timeZone" | "recipeId">, recipe: Recipe, previous?: PlannedMeal) {
      if (!demo) {
        const start = mealWeekStart(input.date);
        const previousStart = previous && mealWeekStart(previous.date);
        const targetSlot = mealSlotKey(input.date, input.slot);
        const oldSlot = previous && mealSlotKey(previous.date, previous.slot);
        const optimistic: PlannedMeal = {
          id: previous?.id ?? kitchenId(), date: input.date, slot: input.slot, servings: input.servings,
          revision: previous ? previous.revision + 1 : 1, recipe,
        };
        const changes: WeekChange[] = [{
          start,
          apply: (week) => ({
            ...week,
            meals: [...week.meals.filter((meal) => meal.id !== previous?.id && mealSlotKey(meal.date, meal.slot) !== targetSlot), optimistic],
          }),
          slots: oldSlot && previousStart === start ? [oldSlot, targetSlot] : [targetSlot],
          reload: true,
        }];
        if (previous && previousStart && oldSlot && previousStart !== start) {
          changes.push({
            start: previousStart, slots: [oldSlot], reload: true,
            apply: (week) => ({ ...week, meals: week.meals.filter(({ id }) => id !== previous.id) }),
          });
        }
        await commit({ changes, send: () => api.saveMeal({ ...input, recipeId: recipe.id, timeZone: defaultZone() }) });
        return;
      }
      update((current) => {
        const slot = mealSlotLabels[input.slot];
        const editing = current.meals.find(({ id }) => id === input.entryId);
        const destination = current.meals.find((meal) => meal.date === input.date && slotFromLabel(meal.slot) === input.slot && meal.id !== editing?.id);
        if (input.entryId && (!editing || (editing.revision ?? 1) !== input.entryRevision)) throw new Error("This meal changed. Try again.");
        if (destination && destination.id !== input.replaceId) throw new Error("That meal slot already has a recipe.");
        rememberRecipe(current, recipe);
        if (!destination && editing?.date === input.date && editing.slot === slot
          && editing.servings === input.servings && editing.recipeId === recipe.id) return;
        current.meals = current.meals.filter(({ id }) => id !== editing?.id && id !== destination?.id);
        current.checkedShopping = current.checkedShopping.filter((entry) => ![editing, destination].some((meal) => meal && entry.startsWith(meal.id + ":")));
        current.meals.push({ id: editing?.id ?? kitchenId(), date: input.date, slot, recipeId: recipe.id,
          servings: input.servings, revision: (editing?.revision ?? 1) + 1 });
      });
    },
    async removeMeal(meal: PlannedMeal) {
      if (!demo) {
        await commit({
          changes: [{
            start: mealWeekStart(meal.date), slots: [mealSlotKey(meal.date, meal.slot)], reload: true,
            apply: (week) => ({ ...week, meals: week.meals.filter(({ id }) => id !== meal.id) }),
          }],
          send: () => api.removeMeal(meal.id, meal.revision),
        });
        return;
      }
      update((current) => {
        current.meals = current.meals.filter(({ id }) => id !== meal.id);
        current.checkedShopping = current.checkedShopping.filter((key) => !key.startsWith(meal.id + ":"));
      });
    },
    async saveItem(start: string, text: string, id?: string) {
      const name = text.trim().replace(/\s+/gu, " ");
      if (!name) return;
      if (!demo) {
        const createId = id ? undefined : kitchenId();
        await commit({
          changes: [{
            start,
            apply: (week) => {
              const shopping = id
                ? week.shopping.map((item) => item.id === id && item.text !== name ? { ...item, text: name, checked: false } : item)
                : week.shopping.some((item) => item.id === createId)
                  ? week.shopping
                  : [...week.shopping, { id: createId!, key: "manual:" + createId, kind: "MANUAL" as const, text: name, checked: false, sources: [] }];
              return { ...week, shopping };
            },
          }],
          send: () => api.saveItem({ id, createId, weekStart: start, timeZone: defaultZone(), text: name }),
        });
        return;
      }
      update((current) => {
        const item = current.shopping.find((row) => row.id === id);
        if (item) {
          if (item.text !== name) current.checkedShopping = current.checkedShopping.filter((key) => key !== id);
          item.text = name;
        } else current.shopping.push({ id: kitchenId(), text: name, weekStart: start });
      });
    },
    async removeItem(start: string, id: string) {
      if (!demo) {
        await commit({
          changes: [{ start, apply: (week) => ({ ...week, shopping: week.shopping.filter((item) => item.id !== id) }) }],
          send: () => api.removeItem(id),
        });
        return;
      }
      update((current) => {
        current.shopping = current.shopping.filter((item) => item.id !== id);
        current.checkedShopping = current.checkedShopping.filter((key) => key !== id);
      });
    },
    async check(start: string, row: string, checked: boolean) {
      if (!demo) {
        await commit({
          changes: [{ start, apply: (week) => ({
            ...week, shopping: week.shopping.map((item) => item.key === row ? { ...item, checked } : item),
          }) }],
          send: () => api.check(start, row, checked),
        });
        return;
      }
      update((current) => {
        current.checkedShopping = current.checkedShopping.filter((key) => key !== row);
        if (checked) current.checkedShopping.push(row);
      });
    },
    async shoppingRecipe(start: string, recipe: Recipe, servings: number | null) {
      if (!demo) {
        await commit({
          changes: [{
            start, reload: true,
            apply: (week) => ({
              ...week,
              addedRecipes: [
                ...week.addedRecipes.filter((item) => item.recipe.id !== recipe.id),
                ...(servings === null ? [] : [{ recipe, servings }]),
              ],
            }),
          }],
          send: () => api.shoppingRecipe({ weekStart: start, timeZone: defaultZone(), recipeId: recipe.id, servings }),
        });
        return;
      }
      update((current) => {
        const old = new Set(current.shopping.filter((row) => row.recipeId === recipe.id && row.weekStart === start).map(({ id }) => id));
        current.shopping = current.shopping.filter(({ id }) => !old.has(id));
        current.checkedShopping = current.checkedShopping.filter((key) => !old.has(key));
        if (servings === null) return;
        for (const ingredient of recipe.ingredients ?? []) {
          current.shopping.push({ id: kitchenId(), weekStart: start, recipeId: recipe.id,
            source: `${recipe.title || "Recipe"} · serves ${servings}`,
            text: scaleIngredient(ingredientText(ingredient), servings / (recipe.servings || 2)) });
        }
      });
    },
    async importDevice(start: string) {
      const requests = [
        ...importable.meals.map((meal) => ({ meal })),
        ...importable.items.map((item) => ({ item })),
      ];
      let imported = 0;
      try {
        for (let index = 0; index < requests.length; index += 40) {
          const batch = requests.slice(index, index + 40);
          const result = await api.import({
            timeZone: defaultZone(), weekStart: start,
            meals: batch.flatMap((entry) => "meal" in entry ? [entry.meal] : []),
            items: batch.flatMap((entry) => "item" in entry ? [entry.item] : []),
          });
          const meals = new Set(result.mealIds);
          const items = new Set(result.itemIds);
          imported += meals.size + items.size;
          update((current) => {
            current.meals = current.meals.filter((meal) => !meals.has(meal.id));
            current.shopping = current.shopping.filter((item) => !items.has(item.id));
            current.checkedShopping = current.checkedShopping.filter((key) =>
              !items.has(key) && !result.mealIds.some((id) => key.startsWith(id + ":")));
          });
        }
      } finally {
        if (imported) await refresh();
      }
      return { imported, skipped: requests.length - imported };
    },
  };
}
