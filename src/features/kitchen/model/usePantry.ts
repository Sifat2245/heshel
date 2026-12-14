import { useMemo, useSyncExternalStore } from "react";
import { CombinedGraphQLErrors } from "@apollo/client/errors";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { readDemo } from "../../../lib/demo/demo-store";
import { readSocial, socialScope, subscribeSocial } from "../../community/model/social-store";
import { canViewPost, matchesPost } from "../../posts/model/post-policy";
import { pantryApi, type PantryItem, type PantryMatchMode, type PantryRecipeMatch } from "../api/pantry.api";
import { useKitchen } from "./kitchen-store";
import { ingredientText, pantryIngredientKey, recipeTime, type Recipe } from "./recipe-utils";
import { useKitchenViewer } from "./useRecipeLibrary";

const emptyPantry: PantryItem[] = [];
const sortItems = (items: PantryItem[]) => items.sort((a, b) => a.name.localeCompare(b.name));

function demoMatches(recipes: Recipe[], names: string[], maxTime: number | null, mode: PantryMatchMode) {
  const keys = new Set(names.map(pantryIngredientKey).filter(Boolean));
  const matches: PantryRecipeMatch[] = [];
  for (const recipe of recipes) {
    const time = recipeTime(recipe);
    if (maxTime && (time <= 0 || time > maxTime)) continue;
    const ingredients = (recipe.ingredients ?? []).map(ingredientText).filter(Boolean);
    const missing = ingredients.filter((ingredient) => !keys.has(pantryIngredientKey(ingredient)));
    const matchedCount = ingredients.length - missing.length;
    if (!matchedCount || mode === "READY" && missing.length > 0
      || mode === "FEW_MISSING" && (missing.length < 1 || missing.length > 2)) continue;
    matches.push({ recipe, missing, matchedCount, totalCount: ingredients.length });
  }
  return matches.sort((a, b) => a.missing.length - b.missing.length || b.matchedCount - a.matchedCount
    || a.recipe.id.localeCompare(b.recipe.id));
}

export function usePantry(maxTime: number | null, mode: PantryMatchMode) {
  const { actor, demo, key, token } = useKitchenViewer();
  const { state, update } = useKitchen();
  const cache = useQueryClient();
  const api = pantryApi(token);
  const demoSocial = useSyncExternalStore(subscribeSocial, () => demo ? readSocial(socialScope(actor?.id)) : null);
  const itemsKey = ["pantryItems", ...key];
  const itemsQuery = useQuery({
    enabled: Boolean(actor) && !demo,
    queryKey: itemsKey,
    queryFn: ({ signal }) => api.items(signal),
    staleTime: 30_000,
  });
  const localItems = useMemo(() => demo
    ? sortItems(state.pantry.map((name) => ({ id: name, name })))
    : emptyPantry, [demo, state.pantry]);
  const items = demo ? localItems : itemsQuery.data ?? emptyPantry;
  const names = useMemo(() => items.map(({ name }) => name).sort(), [items]);
  const matchesKey = ["pantryRecipeMatches", ...key, names, maxTime, mode];
  const matchesQuery = useInfiniteQuery({
    enabled: Boolean(actor) && !demo && items.length > 0,
    queryKey: matchesKey,
    queryFn: ({ pageParam, signal }) => api.matches(maxTime, mode, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: ({ endCursor }) => endCursor ?? undefined,
    staleTime: 30_000,
    gcTime: 2 * 60_000,
    retry: false,
  });
  const sampleMatches = useMemo(() => {
    if (!demoSocial || !names.length) return [];
    const viewer = { id: actor?.id, friendIds: readDemo().friends };
    const recipes = [...new Map([...state.recipes, ...demoSocial.posts].map((post) => [post.id, post])).values()]
      .filter((post) => matchesPost(post, { type: "RECIPE" }) && canViewPost(post, viewer));
    return demoMatches(recipes, names, maxTime, mode);
  }, [actor?.id, demoSocial, state.recipes, names, maxTime, mode]);
  const importable = !demo && Boolean(actor) ? state.pantry : [];

  async function saveItems(changed: PantryItem[], removedId?: string) {
    await cache.cancelQueries({ queryKey: itemsKey, exact: true });
    cache.setQueryData<PantryItem[]>(itemsKey, (current) => {
      const next = new Map((current ?? []).map((item) => [item.id, item]));
      if (removedId) next.delete(removedId);
      for (const item of changed) next.set(item.id, item);
      return sortItems([...next.values()]);
    });
  }

  return {
    items,
    itemsLoading: !demo && itemsQuery.isPending,
    itemsError: !demo && itemsQuery.isError,
    retryItems: () => itemsQuery.refetch(),
    importable,
    matches: demo ? sampleMatches : [
      ...new Map(matchesQuery.data?.pages.flatMap(({ nodes }) => nodes.map((node) => [node.recipe.id, node]))).values(),
    ],
    matchesQuery,
    retryMatches: async () => {
      const { error } = matchesQuery;
      if (CombinedGraphQLErrors.is(error) && error.errors.some(({ extensions }) => extensions?.code === "PANTRY_PAGE_EXPIRED")) {
        await itemsQuery.refetch();
        await cache.resetQueries({ queryKey: matchesKey, exact: true });
      } else if (matchesQuery.isFetchNextPageError) {
        await matchesQuery.fetchNextPage({ cancelRefetch: false });
      } else {
        await matchesQuery.refetch();
      }
    },

    async add(inputs: string[]) {
      const names = inputs.map((name) => name.trim().replace(/\s+/g, " "));
      if (!names.length || names.some((name) => !name || Array.from(name).length > 80)) {
        throw new Error("Enter ingredient names between 1 and 80 characters.");
      }
      if (demo) {
        update((current) => {
          const unique = new Map(current.pantry.map((name) => [pantryIngredientKey(name), name]));
          for (const name of names) {
            const key = pantryIngredientKey(name);
            if (!key) throw new Error("Enter an ingredient name.");
            if (!unique.has(key)) unique.set(key, name);
          }
          current.pantry = [...unique.values()];
        });
        return;
      }
      await saveItems(await api.add(names));
    },
    async rename(id: string, input: string) {
      const name = input.trim().replace(/\s+/g, " ");
      if (!name || Array.from(name).length > 80) throw new Error("Enter an ingredient name between 1 and 80 characters.");
      if (demo) {
        update((current) => {
          const key = pantryIngredientKey(name);
          if (!key) throw new Error("Enter an ingredient name.");
          if (current.pantry.some((item) => item !== id && pantryIngredientKey(item) === key)) {
            throw new Error("This ingredient is already in your pantry.");
          }
          current.pantry = current.pantry.map((item) => item === id ? name : item);
        });
        return;
      }
      await saveItems([await api.rename(id, name)]);
    },
    async remove(id: string) {
      if (demo) {
        update((current) => { current.pantry = current.pantry.filter((name) => name !== id); });
        return;
      }
      await api.remove(id);
      await saveItems([], id);
    },
    async importItems() {
      const valid = importable.filter((name) => pantryIngredientKey(name));
      for (let start = 0; start < valid.length; start += 100) {
        const batch = valid.slice(start, start + 100);
        await saveItems(await api.add(batch));
        const imported = new Set(batch);
        update((current) => { current.pantry = current.pantry.filter((name) => !imported.has(name)); });
      }
      return { imported: valid.length, skipped: importable.length - valid.length };
    },
  };
}
