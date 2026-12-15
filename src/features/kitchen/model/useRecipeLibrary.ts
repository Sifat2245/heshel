import { useMemo } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../../context/AuthContext";
import { useSession } from "../../../lib/auth-client";
import { isDemoMode } from "../../../lib/demo/demo-store";
import { recipeApi, type Library } from "../api/recipe-library.api";
import { kitchenId, rememberRecipe, useKitchen, type KitchenState } from "./kitchen-store";
import type { Recipe } from "./recipe-utils";

export function useKitchenViewer() {
  const { data: session } = useSession();
  const { user } = useAuth();
  const demo = isDemoMode();
  const actor = session?.user || user;
  const token = session?.session?.token;
  return { actor, demo, token, key: [demo ? "demo" : "account", actor?.id ?? "guest"], api: recipeApi(token) };
}

function localLibrary(state: KitchenState): Library {
  const { collections } = state;
  const recipeIds = state.bookmarks ?? [...new Set(collections.flatMap((collection) => collection.recipeIds))];
  return {
    cookbooks: collections.map(({ id, name }) => ({ id, name })),
    bookmarks: recipeIds.map((recipeId) => ({
      recipeId,
      cookbookIds: collections.filter((collection) => collection.recipeIds.includes(recipeId)).map(({ id }) => id),
    })),
  };
}

export function useRecipeLibrary(enabled = true) {
  const { actor, api, demo, key } = useKitchenViewer();
  const { state } = useKitchen();
  const local = useMemo(() => demo ? localLibrary(state) : undefined, [demo, state]);
  const query = useQuery({
    queryKey: ["recipeLibrary", ...key],
    queryFn: () => api.library(),
    enabled: enabled && Boolean(actor) && !demo,
    staleTime: 60_000,
  });
  const library = demo ? local : query.data;
  const bookmarks = useMemo(() => new Map(library?.bookmarks.map((bookmark) => [
    bookmark.recipeId, bookmark.cookbookIds,
  ])), [library]);
  return { library, bookmarks, query };
}

export function useSavedRecipes(cookbookId: string | null, search: string) {
  const { actor, api, demo, key } = useKitchenViewer();
  const { state } = useKitchen();
  const query = useInfiniteQuery({
    queryKey: ["savedRecipes", ...key, cookbookId, search],
    queryFn: async ({ pageParam, signal }) => {
      // Strict Mode can discard the initial subscription before the request starts.
      await Promise.resolve();
      signal.throwIfAborted();
      return api.saved(cookbookId, search, pageParam, signal);
    },
    initialPageParam: null as string | null,
    getNextPageParam: ({ endCursor }) => endCursor || undefined,
    enabled: Boolean(actor) && !demo,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const items = demo
    ? localLibrary(state).bookmarks.filter(({ cookbookIds }) => !cookbookId || cookbookIds.includes(cookbookId))
      .map(({ recipeId }) => ({ recipeId, recipe: state.recipes.find((recipe) => recipe.id === recipeId) || null }))
      .filter(({ recipe }) => !search || Boolean(recipe && [recipe.title, recipe.cuisine, recipe.author?.name]
        .some((value) => value?.toLowerCase().includes(search.toLowerCase()))))
    : query.data?.pages.flatMap(({ nodes }) => nodes) ?? [];
  return { items, query, demo };
}

export function useRecipeLibraryActions() {
  const { actor, api, demo, key } = useKitchenViewer();
  const { state, update } = useKitchen();
  const cache = useQueryClient();
  const libraryKey = ["recipeLibrary", ...key];
  const importable = !demo && Boolean(actor) && !state.libraryImported
    ? state.collections.filter(({ id, recipeIds }) => id !== "saved" || recipeIds.length > 0)
    : [];

  async function refresh() {
    await Promise.all([
      cache.invalidateQueries({ queryKey: libraryKey }),
      cache.invalidateQueries({ queryKey: ["savedRecipes", ...key] }),
    ]);
  }

  function writeLocalCookbook(input: string, id: string = kitchenId()) {
    const name = input.trim().replace(/\s+/g, " ");
    if (!name || name.length > 45) throw new Error("Enter a cookbook name between 1 and 45 characters.");
    update((current) => {
      if (current.collections.some((item) => item.id !== id && item.name.toLowerCase() === name.toLowerCase())) {
        throw new Error("You already have a cookbook with this name.");
      }
      const cookbook = current.collections.find((item) => item.id === id);
      if (cookbook) cookbook.name = name;
      else current.collections.push({ id, name, recipeIds: [] });
    });
    return { id, name };
  }

  return {
    importable,
    async saveCookbook(name: string, id?: string) {
      if (demo) return writeLocalCookbook(name, id);
      const cookbook = id ? await api.renameCookbook(id, name) : await api.createCookbook(name);
      await cache.cancelQueries({ queryKey: libraryKey, exact: true });
      cache.setQueryData<Library>(libraryKey, (library) => library && ({
        ...library,
        cookbooks: library.cookbooks.some((item) => item.id === cookbook.id)
          ? library.cookbooks.map((item) => item.id === cookbook.id ? cookbook : item)
          : [cookbook, ...library.cookbooks],
      }));
      void cache.invalidateQueries({ queryKey: libraryKey, exact: true });
      return cookbook;
    },
    async deleteCookbook(id: string) {
      if (demo) {
        update((current) => {
          current.bookmarks = localLibrary(current).bookmarks.map(({ recipeId }) => recipeId);
          current.collections = current.collections.filter((cookbook) => cookbook.id !== id);
        });
      } else {
        await api.deleteCookbook(id);
        await refresh();
      }
    },
    async saveBookmark(recipe: Recipe, cookbookIds: string[]) {
      if (demo) {
        update((current) => {
          const previous = localLibrary(current).bookmarks.map(({ recipeId }) => recipeId);
          current.bookmarks = [...new Set([...previous, recipe.id])];
          rememberRecipe(current, recipe);
          for (const cookbook of current.collections) {
            cookbook.recipeIds = cookbook.recipeIds.filter((id) => id !== recipe.id);
            if (cookbookIds.includes(cookbook.id)) cookbook.recipeIds.push(recipe.id);
          }
        });
      } else {
        await api.saveBookmark(recipe.id, cookbookIds);
        await refresh();
      }
    },
    async removeBookmark(recipeId: string) {
      if (demo) {
        update((current) => {
          current.bookmarks = localLibrary(current).bookmarks.map((item) => item.recipeId).filter((id) => id !== recipeId);
          for (const cookbook of current.collections) {
            cookbook.recipeIds = cookbook.recipeIds.filter((id) => id !== recipeId);
          }
        });
      } else {
        await api.removeBookmark(recipeId);
        await refresh();
      }
    },
    async importBookmarks() {
      let skipped = 0;
      try {
        for (const { name, recipeIds } of importable) {
          const ids = [...new Set(recipeIds)];
          if (!ids.length) await api.importBookmarks(name, []);
          for (let index = 0; index < ids.length; index += 100) {
            const batch = ids.slice(index, index + 100);
            skipped += batch.length - await api.importBookmarks(name, batch);
          }
        }
        update((current) => { current.libraryImported = true; });
      } finally {
        await refresh();
      }
      return skipped;
    },
  };
}
