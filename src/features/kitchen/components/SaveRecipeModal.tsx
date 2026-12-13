import { useState, type FormEvent } from "react";
import { BookOpen, Check, Plus } from "lucide-react";
import Modal from "../../../components/ui/Modal";
import Button from "../../../components/ui/Button";
import { useToast } from "../../../context/ToastContext";
import { useRecipeLibrary, useRecipeLibraryActions } from "../model/useRecipeLibrary";
import type { Cookbook } from "../api/recipe-library.api";
import type { Recipe } from "../model/recipe-utils";

export default function SaveRecipeModal({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const { library, bookmarks, query } = useRecipeLibrary();

  return (
    <Modal isOpen onClose={onClose} title="Save recipe" subtitle={recipe.title} maxWidth="max-w-md">
      {library ? (
        <BookmarkForm
          key={recipe.id}
          recipe={recipe}
          cookbooks={library.cookbooks}
          initialSelection={bookmarks.get(recipe.id)}
          onClose={onClose}
        />
      ) : (
        <div className="p-5 sm:p-6">
          {query.isError ? (
            <div role="alert">
              <p>Couldn’t load your cookbooks.</p>
              <Button variant="secondary" className="mt-3" onClick={() => void query.refetch()}>Try again</Button>
            </div>
          ) : (
            <div role="status" aria-label="Loading cookbooks" className="space-y-3 animate-pulse">
              <div className="h-14 rounded-xl bg-gray-100 dark:bg-gray-800" />
              <div className="h-10 w-40 rounded-xl bg-gray-100 dark:bg-gray-800" />
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function BookmarkForm({ recipe, cookbooks, initialSelection, onClose }: {
  recipe: Recipe;
  cookbooks: Cookbook[];
  initialSelection?: string[];
  onClose: () => void;
}) {
  const actions = useRecipeLibraryActions();
  const { notify } = useToast();
  const [selected, setSelected] = useState(initialSelection ?? []);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<"create" | "save" | "remove" | null>(null);
  const [error, setError] = useState("");

  async function perform(action: NonNullable<typeof busy>, work: () => Promise<void>) {
    setBusy(action);
    setError("");
    try {
      await work();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn’t update your recipe library.");
    } finally {
      setBusy(null);
    }
  }

  function createCookbook(event: FormEvent) {
    event.preventDefault();
    void perform("create", async () => {
      const cookbook = await actions.saveCookbook(name);
      setSelected((ids) => [...ids, cookbook.id]);
      setName("");
      setCreating(false);
    });
  }

  function saveBookmark() {
    void perform("save", async () => {
      await actions.saveBookmark(recipe, selected.filter((id) => cookbooks.some((cookbook) => cookbook.id === id)));
      notify.success(initialSelection ? "Bookmark updated" : "Recipe saved");
      onClose();
    });
  }

  function removeBookmark() {
    void perform("remove", async () => {
      await actions.removeBookmark(recipe.id);
      notify.success("Recipe removed from your library");
      onClose();
    });
  }

  return (
    <div className="p-5 sm:p-6 space-y-4">
      <p className="text-sm text-gray-600 dark:text-gray-300">
        Choose any cookbooks for this recipe. You can also keep it just in All saved.
      </p>
      <div className="max-h-60 overflow-y-auto space-y-2">
        {cookbooks.map(({ id, name: cookbookName }) => (
          <label key={id} className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 dark:border-gray-700 cursor-pointer has-checked:border-red-300 dark:has-checked:border-red-800">
            <BookOpen size={20} className="shrink-0 text-[#e02f21]" />
            <span className="flex-1 min-w-0 font-semibold break-words">{cookbookName}</span>
            <input
              type="checkbox"
              className="h-4 w-4 shrink-0 accent-[#e02f21]"
              checked={selected.includes(id)}
              disabled={Boolean(busy)}
              onChange={(event) => {
                const checked = event.target.checked;
                setSelected((ids) => checked ? [...ids, id] : ids.filter((value) => value !== id));
              }}
            />
          </label>
        ))}
      </div>
      {creating ? (
        <form onSubmit={createCookbook} className="flex flex-wrap gap-2">
          <input
            autoFocus required maxLength={45} aria-label="New cookbook name" value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Cookbook name"
            className="kitchen-input min-w-0 flex-1"
          />
          <Button type="submit" size="sm" loading={busy === "create"} disabled={Boolean(busy) || !name.trim()}>Create</Button>
          <Button size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => setCreating(false)}>Cancel</Button>
        </form>
      ) : (
        <Button variant="ghost" size="sm" icon={Plus} disabled={Boolean(busy)} onClick={() => setCreating(true)}>
          New cookbook
        </Button>
      )}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 pt-4 border-t border-gray-100 dark:border-gray-700">
        {initialSelection && (
          <Button variant="danger" size="sm" className="mr-auto" loading={busy === "remove"} disabled={Boolean(busy)} onClick={removeBookmark}>
            Unsave recipe
          </Button>
        )}
        <Button variant="secondary" size="sm" disabled={Boolean(busy)} onClick={onClose}>Cancel</Button>
        <Button icon={Check} size="sm" loading={busy === "save"} disabled={Boolean(busy)} onClick={saveBookmark}>
          {initialSelection ? "Save changes" : "Save recipe"}
        </Button>
      </div>
    </div>
  );
}
