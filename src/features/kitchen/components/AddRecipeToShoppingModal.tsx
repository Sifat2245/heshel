import { useRef, useState, type FormEvent } from "react";
import Button from "../../../components/ui/Button";
import Modal from "../../../components/ui/Modal";
import { useToast } from "../../../context/ToastContext";
import { formatMealDate, mealWeekStart, shiftDate } from "../model/meal-planner-dates";
import { localDate, type Recipe } from "../model/recipe-utils";
import { useMealPlannerActions } from "../model/useMealPlanner";

export default function AddRecipeToShoppingModal({ recipe, servings, onClose }: {
  recipe: Recipe;
  servings: number;
  onClose: () => void;
}) {
  const actions = useMealPlannerActions();
  const { notify } = useToast();
  const [date, setDate] = useState(localDate);
  const submitted = useRef(false);
  const start = /^\d{4}-\d{2}-\d{2}$/.test(date) ? mealWeekStart(date) : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!start || submitted.current) return;
    submitted.current = true;
    void actions.shoppingRecipe(start, recipe, servings).then(
      () => notify.success("Ingredients added to your shopping list"),
      (failure) => notify.error(failure instanceof Error ? failure.message : "Couldn’t add these ingredients."),
    );
    onClose();
  }

  return (
    <Modal isOpen onClose={onClose} title="Add ingredients to shopping list" maxWidth="max-w-sm">
      <form onSubmit={submit} className="space-y-4 p-4 sm:p-5">
        <p className="break-words font-semibold">{recipe.title || "Recipe"} · serves {servings}</p>
        <label className="block text-sm font-semibold">
          Choose a day in the shopping week
          <input type="date" required value={date} className="kitchen-input mt-1 block w-full"
            onChange={(event) => setDate(event.target.value)} />
        </label>
        {start && <p className="text-sm text-gray-600 dark:text-gray-300">
          {formatMealDate(start, { month: "short", day: "numeric" })} – {formatMealDate(shiftDate(start, 6), { month: "short", day: "numeric", year: "numeric" })}
        </p>}
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button size="sm" type="submit" disabled={!start}>Add ingredients</Button>
        </div>
      </form>
    </Modal>
  );
}
