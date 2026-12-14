import { gql } from "@apollo/client";
import { kitchenRequests, type Page } from "./recipe-library.api";
import type { Recipe } from "../model/recipe-utils";

export type PantryItem = { id: string; name: string };
export type PantryMatchMode = "ALL" | "READY" | "FEW_MISSING";
export type PantryRecipeMatch = {
  recipe: Recipe;
  missing: string[];
  matchedCount: number;
  totalCount: number;
};

const ITEMS = gql`
  query PantryItems { pantryItems { id name } }
`;
const MATCHES = gql`
  query PantryRecipeMatches($maxTime: Int, $mode: PantryMatchMode!, $after: String) {
    pantryRecipeMatches(maxTime: $maxTime, mode: $mode, after: $after) {
      endCursor
      nodes {
        matchedCount
        totalCount
        missing
        recipe { id title image cuisine preparationTime author { id name image } }
      }
    }
  }
`;
const ADD = gql`
  mutation AddPantryItems($names: [String!]!) { addPantryItems(names: $names) { id name } }
`;
const RENAME = gql`
  mutation RenamePantryItem($id: ID!, $name: String!) { renamePantryItem(id: $id, name: $name) { id name } }
`;
const REMOVE = gql`
  mutation RemovePantryItem($id: ID!) { removePantryItem(id: $id) }
`;

export function pantryApi(token?: string | null) {
  const { query, mutate } = kitchenRequests(token);
  return {
    items: (signal?: AbortSignal) => query<PantryItem[]>(ITEMS, "pantryItems", undefined, signal),
    matches: (maxTime: number | null, mode: PantryMatchMode, after: string | null, signal?: AbortSignal) =>
      query<Page<PantryRecipeMatch>>(MATCHES, "pantryRecipeMatches", { maxTime, mode, after }, signal),
    add: (names: string[]) => mutate<PantryItem[]>(ADD, "addPantryItems", { names }),
    rename: (id: string, name: string) => mutate<PantryItem>(RENAME, "renamePantryItem", { id, name }),
    remove: (id: string) => mutate<boolean>(REMOVE, "removePantryItem", { id }),
  };
}
