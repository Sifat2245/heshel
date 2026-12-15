import { gql } from "@apollo/client";
import { kitchenRequests, type Page } from "./recipe-library.api";
import type { Recipe } from "../model/recipe-utils";

export const mealSlots = ["BREAKFAST", "LUNCH", "DINNER"] as const;
export type MealSlot = typeof mealSlots[number];
export const mealSlotLabels = { BREAKFAST: "Breakfast", LUNCH: "Lunch", DINNER: "Dinner" } as const;
export type PlannedMeal = {
  id: string;
  date: string;
  slot: MealSlot;
  servings: number;
  revision: number;
  recipe: Recipe | null;
};
export type ShoppingRow = {
  id: string | null;
  key: string;
  text: string;
  checked: boolean;
  kind: "GENERATED" | "MANUAL";
  sources: string[];
};
export type MealWeek = {
  weekStart: string;
  timeZone: string | null;
  meals: PlannedMeal[];
  shopping: ShoppingRow[];
  addedRecipes: { recipe: Recipe; servings: number }[];
};
export type MealInput = {
  date: string;
  slot: MealSlot;
  recipeId: string;
  servings: number;
  timeZone: string;
  entryId?: string;
  entryRevision?: number;
  replaceId?: string;
  replaceRevision?: number;
};
export type LegacyMeals = {
  meals: (Omit<MealInput, "timeZone"> & { localId: string })[];
  items: { localId: string; text: string; checked: boolean }[];
};

const RECIPE = gql`
  fragment PlannerRecipeDetails on PlannerRecipe {
    id title image cuisine preparationTime servings author { id name image }
  }
`;
const WEEK = gql`
  ${RECIPE}
  query MealPlanWeek($weekStart: String!) {
    mealPlanWeek(weekStart: $weekStart) {
      weekStart timeZone
      meals { id date slot servings revision recipe { ...PlannerRecipeDetails } }
      shopping { id key text checked kind sources }
      addedRecipes { recipe { ...PlannerRecipeDetails } servings }
    }
  }
`;
const RECIPES = gql`
  ${RECIPE}
  query MealPlannerRecipes($search: String, $savedOnly: Boolean, $after: String) {
    mealPlannerRecipes(search: $search, savedOnly: $savedOnly, after: $after) {
      endCursor nodes { ...PlannerRecipeDetails }
    }
  }
`;
const SAVE = gql`
  mutation SavePlannedMeal($input: SaveMealInput!) { savePlannedMeal(input: $input) }
`;
const REMOVE = gql`
  mutation RemovePlannedMeal($id: ID!, $revision: Int!) { removePlannedMeal(id: $id, revision: $revision) }
`;
const SAVE_ITEM = gql`
  mutation SaveMealShoppingItem($input: MealShoppingItemInput!) { saveMealShoppingItem(input: $input) }
`;
const REMOVE_ITEM = gql`
  mutation RemoveMealShoppingItem($id: ID!) { removeMealShoppingItem(id: $id) }
`;
const CHECK = gql`
  mutation SetMealShoppingCheck($weekStart: String!, $key: String!, $checked: Boolean!) {
    setMealShoppingCheck(weekStart: $weekStart, key: $key, checked: $checked)
  }
`;
const SHOP_RECIPE = gql`
  mutation SetMealShoppingRecipe($input: MealShoppingRecipeInput!) { setMealShoppingRecipe(input: $input) }
`;
const IMPORT = gql`
  mutation ImportDeviceMealPlan($input: MealPlanImportInput!) { importDeviceMealPlan(input: $input) { mealIds itemIds } }
`;

export function mealPlannerApi(token?: string | null) {
  const { query, mutate } = kitchenRequests(token);
  return {
    week: (weekStart: string, signal?: AbortSignal) =>
      query<MealWeek>(WEEK, "mealPlanWeek", { weekStart }, signal),
    recipes: (search: string, savedOnly: boolean, after: string | null, signal?: AbortSignal) =>
      query<Page<Recipe>>(RECIPES, "mealPlannerRecipes", { search, savedOnly, after }, signal),
    saveMeal: (input: MealInput) => mutate<boolean>(SAVE, "savePlannedMeal", { input }),
    removeMeal: (id: string, revision: number) => mutate<boolean>(REMOVE, "removePlannedMeal", { id, revision }),
    saveItem: (input: { id?: string; createId?: string; weekStart: string; timeZone: string; text: string }) =>
      mutate<boolean>(SAVE_ITEM, "saveMealShoppingItem", { input }),
    removeItem: (id: string) => mutate<boolean>(REMOVE_ITEM, "removeMealShoppingItem", { id }),
    check: (weekStart: string, key: string, checked: boolean) =>
      mutate<boolean>(CHECK, "setMealShoppingCheck", { weekStart, key, checked }),
    shoppingRecipe: (input: { recipeId: string; weekStart: string; timeZone: string; servings: number | null }) =>
      mutate<boolean>(SHOP_RECIPE, "setMealShoppingRecipe", { input }),
    import: (input: LegacyMeals & { weekStart: string; timeZone: string }) =>
      mutate<{ mealIds: string[]; itemIds: string[] }>(IMPORT, "importDeviceMealPlan", { input }),
  };
}
