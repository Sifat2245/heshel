import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { BookOpen, Bookmark, Pencil, Plus, Search } from "lucide-react";
import KitchenLayout from "../../features/kitchen/components/KitchenLayout";
import RecipeCard from "../../features/kitchen/components/RecipeCard";
import SaveRecipeModal from "../../features/kitchen/components/SaveRecipeModal";
import { useRecipeLibrary, useRecipeLibraryActions, useSavedRecipes } from "../../features/kitchen/model/useRecipeLibrary";
import type { Cookbook } from "../../features/kitchen/api/recipe-library.api";
import type { Recipe } from "../../features/kitchen/model/recipe-utils";
import Modal from "../../components/ui/Modal";
import Button from "../../components/ui/Button";
import { useToast } from "../../context/ToastContext";

export default function CookbookPage() {
  const { library, query: libraryQuery } = useRecipeLibrary();
  const { notify } = useToast();
  const [params, setParams] = useSearchParams();
  const active = params.get("cookbook");
  const searchInput = params.get("q")?.slice(0, 120) ?? "";
  const [search, setSearch] = useState(() => searchInput.trim());
  const [saving, setSaving] = useState<Recipe | null>(null);
  const [editing, setEditing] = useState<Cookbook | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const actions = useRecipeLibraryActions();
  const activeCookbook = library?.cookbooks.find(({ id }) => id === active);
  const cookbookId = library ? activeCookbook?.id ?? null : active;
  const { items, query, demo } = useSavedRecipes(cookbookId, search);
  const cookbookCounts = new Map<string, number>();
  for (const bookmark of library?.bookmarks ?? []) {
    for (const id of bookmark.cookbookIds) cookbookCounts.set(id, (cookbookCounts.get(id) ?? 0) + 1);
  }

  useEffect(() => {
    const delay = window.setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(delay);
  }, [searchInput]);

  function updateParam(key: "cookbook" | "q", value: string | null, replace = false) {
    if ((params.get(key) || null) === (value || null)) return;
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace, preventScrollReset: true });
  }

  async function importBookmarks() {
    setImporting(true);
    try {
      const skipped = await actions.importBookmarks();
      notify.success(skipped ? "Cookbooks imported. Unavailable recipes were skipped." : "Cookbooks and saved recipes imported");
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Couldn’t import your cookbooks.");
    } finally {
      setImporting(false);
    }
  }

  async function removeUnavailable(recipeId: string) {
    setRemoving(recipeId);
    try {
      await actions.removeBookmark(recipeId);
      notify.success("Recipe removed from your library");
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Couldn’t remove this bookmark.");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <KitchenLayout
      title="Recipe library"
      description="Find your saved recipes and organize them into private cookbooks."
      storageLabel={demo ? "Saved on this device" : null}
      action={<Button icon={Plus} onClick={() => setEditing({ id: "", name: "" })}>New cookbook</Button>}
    >
      {actions.importable.length > 0 && (
        <div className="kitchen-panel p-4 flex flex-wrap items-center justify-between gap-3">
          <p>You have cookbooks saved on this device.</p>
          <Button variant="secondary" size="sm" loading={importing} onClick={importBookmarks}>Import cookbooks</Button>
        </div>
      )}
      {libraryQuery.isError && !library && (
        <div role="alert" className="kitchen-panel p-4 flex flex-wrap items-center gap-3">
          <span>Couldn’t load your cookbooks.</span>
          <Button size="sm" variant="secondary" onClick={() => void libraryQuery.refetch()}>Try again</Button>
        </div>
      )}
      <section aria-label="Your cookbooks">
        {!library && libraryQuery.isLoading ? (
          <div role="status" aria-label="Loading cookbooks" className="h-24 animate-pulse rounded-2xl bg-gray-200 dark:bg-gray-800" />
        ) : library && (
          <>
            <label className="block xl:hidden">
              <span className="block font-semibold mb-1.5">Cookbook</span>
              <select className="kitchen-input w-full" value={cookbookId ?? ""} onChange={(event) => updateParam("cookbook", event.target.value || null)}>
                <option value="">All saved ({library.bookmarks.length})</option>
                {library.cookbooks.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <div className="hidden gap-3 xl:grid xl:grid-cols-3">
              <CollectionTile name="All saved" count={library.bookmarks.length} selected={!activeCookbook} icon={Bookmark} onClick={() => updateParam("cookbook", null)} />
              {library.cookbooks.map(({ id, name }) => (
                <CollectionTile key={id} name={name} count={cookbookCounts.get(id) ?? 0} selected={activeCookbook?.id === id} icon={BookOpen} onClick={() => updateParam("cookbook", id)} />
              ))}
            </div>
          </>
        )}
      </section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-lg font-bold break-words min-w-0">{activeCookbook?.name ?? "All saved recipes"}</h2>
          {activeCookbook && (
            <Button variant="ghost" size="sm" icon={Pencil} aria-label="Edit cookbook" title="Edit cookbook" onClick={() => setEditing(activeCookbook)}>
              <span className="hidden sm:inline">Edit cookbook</span>
            </Button>
          )}
        </div>
        <label className="relative w-full sm:w-64">
          <Search size={17} className="absolute left-3 top-3 text-gray-400" aria-hidden />
          <input type="search" aria-label="Search saved recipes" placeholder="Search saved recipes" maxLength={120}
            value={searchInput} onChange={(event) => updateParam("q", event.target.value, true)} className="kitchen-input w-full pl-10!" />
        </label>
      </div>
      {!demo && query.isError && (!items.length || query.isRefetchError) ? (
        <div role="alert" className="kitchen-panel p-6 text-center">
          <p>Couldn’t load your saved recipes.</p>
          <Button variant="secondary" className="mt-3" onClick={() => void query.refetch()}>Try again</Button>
        </div>
      ) : !demo && query.isLoading ? (
        <div role="status" aria-label="Loading saved recipes" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((item) => <div key={item} className="h-72 animate-pulse rounded-2xl bg-gray-200 dark:bg-gray-800" />)}
        </div>
      ) : items.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map(({ recipeId, recipe }) => recipe ? (
            <RecipeCard key={recipeId} recipe={recipe} saved onSave={() => setSaving(recipe)} />
          ) : (
            <div key={recipeId} className="kitchen-panel flex flex-col items-start justify-between gap-3 p-4">
              <div>
                <h3 className="font-semibold">Recipe unavailable</h3>
                <p className="text-sm mt-1 text-gray-500 dark:text-gray-400">This recipe may have been removed or its visibility may have changed.</p>
              </div>
              <Button size="sm" variant="danger" disabled={Boolean(removing)} loading={removing === recipeId} onClick={() => void removeUnavailable(recipeId)}>
                Unsave recipe
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <div className="kitchen-panel text-center px-5 py-12">
          <BookOpen size={32} aria-hidden className="mx-auto mb-3 text-gray-400" />
          <h3 className="text-lg font-bold">{search ? "No matching recipes" : "No saved recipes here yet"}</h3>
          {search ? <p className="mt-2 text-gray-500 dark:text-gray-400">Search by recipe name, cook, or cuisine.</p>
            : <Link to="/?type=RECIPE" className="inline-block mt-3 font-semibold text-[#e02f21]">Explore recipes</Link>}
        </div>
      )}
      {query.hasNextPage && (
        <div className="text-center">
          <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            {query.isFetchNextPageError ? "Retry loading recipes" : "Show more recipes"}
          </Button>
        </div>
      )}
      {saving && <SaveRecipeModal recipe={saving} onClose={() => setSaving(null)} />}
      {editing && (
        <EditCookbook
          cookbook={editing}
          onClose={() => setEditing(null)}
          onSaved={(id) => { updateParam("cookbook", id, id === null); setEditing(null); }}
        />
      )}
    </KitchenLayout>
  );
}

function CollectionTile({ name, count, selected, icon: Icon, onClick }: {
  name: string; count: number; selected: boolean; icon: typeof BookOpen; onClick: () => void;
}) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick}
      className={`kitchen-panel p-4 min-w-0 flex items-center gap-3 text-left hover:shadow-sm ${selected ? "ring-2 ring-[#e02f21]" : ""}`}>
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-red-50 dark:bg-red-950/40 text-[#e02f21]">
        <Icon size={23} aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block font-bold break-words">{name}</span>
        <span className="block text-sm text-gray-500 dark:text-gray-400">{count} {count === 1 ? "recipe" : "recipes"}</span>
      </span>
    </button>
  );
}

function EditCookbook({ cookbook, onClose, onSaved }: {
  cookbook: Cookbook; onClose: () => void; onSaved: (id: string | null) => void;
}) {
  const { notify } = useToast();
  const actions = useRecipeLibraryActions();
  const [name, setName] = useState(cookbook.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (confirmDelete) {
        await actions.deleteCookbook(cookbook.id);
        notify.success("Cookbook deleted");
        onSaved(null);
      } else {
        const saved = await actions.saveCookbook(name, cookbook.id || undefined);
        notify.success(cookbook.id ? "Cookbook renamed" : "Cookbook created");
        onSaved(saved.id);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn’t update your cookbook.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={confirmDelete ? "Delete cookbook?" : cookbook.id ? "Edit cookbook" : "New cookbook"} maxWidth="max-w-md">
      <form onSubmit={submit} className="p-5 sm:p-6 space-y-5">
        {confirmDelete ? (
          <p className="break-words">Delete “{cookbook.name}”? Its recipes will stay in All saved.</p>
        ) : (
          <label className="block font-semibold">
            Cookbook name
            <input autoFocus required value={name} onChange={(event) => setName(event.target.value)} maxLength={45}
              placeholder="e.g. Sunday lunches" className="kitchen-input mt-2 w-full" />
          </label>
        )}
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {cookbook.id && !confirmDelete && (
            <Button variant="danger" className="mr-auto" size="sm" onClick={() => setConfirmDelete(true)} disabled={busy}>Delete</Button>
          )}
          <Button variant="secondary" size="sm" disabled={busy} onClick={confirmDelete ? () => setConfirmDelete(false) : onClose}>
            {confirmDelete ? "Back" : "Cancel"}
          </Button>
          <Button type="submit" size="sm" variant={confirmDelete ? "danger" : "primary"} loading={busy} disabled={!confirmDelete && !name.trim()}>
            {confirmDelete ? "Delete cookbook" : "Save cookbook"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
