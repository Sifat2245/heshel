import { gql } from "@apollo/client";
import type { DocumentNode } from "graphql";
import { apolloClient } from "../../../lib/graphql/client";
import type { Recipe } from "../model/recipe-utils";

export type Cookbook = { id: string; name: string };
export type Bookmark = { recipeId: string; cookbookIds: string[] };
export type Library = { cookbooks: Cookbook[]; bookmarks: Bookmark[] };
export type SavedRecipeItem = { recipeId: string; recipe: Recipe | null };
export type Page<T> = { nodes: T[]; endCursor: string | null };
export type Review = {
  id: string;
  recipeId: string;
  author: NonNullable<Recipe["author"]>;
  rating: number;
  text: string;
  hasPhoto: boolean;
  createdAt: string;
  updatedAt: string;
  image?: string;
};
export type ReviewPage = Page<Review> & { totalCount: number | null; viewerReview: Review | null };
export type ReviewPhoto = { mimeType: string; base64: string };
export type ReviewInput = { rating: number; text: string; photo?: ReviewPhoto | null };

const LIBRARY = gql`
  query RecipeLibrary {
    recipeLibrary {
      cookbooks { id name }
      bookmarks { recipeId cookbookIds }
    }
  }
`;
const SAVED = gql`
  query SavedRecipes($cookbookId: ID, $search: String, $after: String) {
    savedRecipes(cookbookId: $cookbookId, search: $search, after: $after) {
      endCursor
      nodes { recipeId recipe { id title image cuisine preparationTime author { id name image } } }
    }
  }
`;
const CREATE_COOKBOOK = gql`
  mutation CreateCookbook($name: String!) { createCookbook(name: $name) { id name } }
`;
const RENAME_COOKBOOK = gql`
  mutation RenameCookbook($id: ID!, $name: String!) { renameCookbook(id: $id, name: $name) { id name } }
`;
const DELETE_COOKBOOK = gql`
  mutation DeleteCookbook($id: ID!) { deleteCookbook(id: $id) }
`;
const SAVE_BOOKMARK = gql`
  mutation SaveRecipeBookmark($recipeId: ID!, $cookbookIds: [ID!]!) {
    saveRecipeBookmark(recipeId: $recipeId, cookbookIds: $cookbookIds) { recipeId cookbookIds }
  }
`;
const REMOVE_BOOKMARK = gql`
  mutation RemoveRecipeBookmark($recipeId: ID!) { removeRecipeBookmark(recipeId: $recipeId) }
`;
const IMPORT_BOOKMARKS = gql`
  mutation ImportRecipeBookmarks($cookbookName: String!, $recipeIds: [ID!]!) {
    importRecipeBookmarks(cookbookName: $cookbookName, recipeIds: $recipeIds)
  }
`;
const REVIEW_FIELDS = gql`
  fragment CookedReviewFields on RecipeReview {
    id recipeId rating text hasPhoto createdAt updatedAt
    author { id name image }
  }
`;
const REVIEWS = gql`
  ${REVIEW_FIELDS}
  query RecipeReviews($recipeId: ID!, $after: ID) {
    recipeReviews(recipeId: $recipeId, after: $after) {
      totalCount endCursor
      nodes { ...CookedReviewFields }
      viewerReview { ...CookedReviewFields }
    }
  }
`;
const REVIEW_PHOTO = gql`
  query RecipeReviewPhoto($reviewId: ID!) { recipeReviewPhoto(reviewId: $reviewId) { mimeType base64 } }
`;
const SAVE_REVIEW = gql`
  ${REVIEW_FIELDS}
  mutation SaveRecipeReview($recipeId: ID!, $input: RecipeReviewInput!) {
    saveRecipeReview(recipeId: $recipeId, input: $input) { ...CookedReviewFields }
  }
`;
const DELETE_REVIEW = gql`
  mutation DeleteRecipeReview($recipeId: ID!) { deleteRecipeReview(recipeId: $recipeId) }
`;

function requestContext(token?: string | null, signal?: AbortSignal) {
  return {
    ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
    ...(signal ? { fetchOptions: { signal } } : {}),
    queryDeduplication: false,
  };
}

export function kitchenRequests(token?: string | null) {
  async function query<T>(document: DocumentNode, field: string, variables?: Record<string, unknown>, signal?: AbortSignal) {
    const { data } = await apolloClient.query<Record<string, T>>({
      query: document, variables, context: requestContext(token, signal),
      fetchPolicy: "no-cache", errorPolicy: "none",
    });
    return data[field];
  }
  async function mutate<T>(document: DocumentNode, field: string, variables: Record<string, unknown>) {
    const { data } = await apolloClient.mutate<Record<string, T>>({
      mutation: document, variables, context: requestContext(token),
      fetchPolicy: "no-cache", errorPolicy: "none",
    });
    return data![field];
  }

  return { query, mutate };
}

export function recipeApi(token?: string | null) {
  const { query, mutate } = kitchenRequests(token);
  return {
    library: (signal?: AbortSignal) => query<Library>(LIBRARY, "recipeLibrary", undefined, signal),
    saved: (cookbookId: string | null, search: string, after: string | null, signal?: AbortSignal) =>
      query<Page<SavedRecipeItem>>(SAVED, "savedRecipes", { cookbookId, search, after }, signal),
    createCookbook: (name: string) => mutate<Cookbook>(CREATE_COOKBOOK, "createCookbook", { name }),
    renameCookbook: (id: string, name: string) => mutate<Cookbook>(RENAME_COOKBOOK, "renameCookbook", { id, name }),
    deleteCookbook: (id: string) => mutate<boolean>(DELETE_COOKBOOK, "deleteCookbook", { id }),
    saveBookmark: (recipeId: string, cookbookIds: string[]) =>
      mutate<Bookmark>(SAVE_BOOKMARK, "saveRecipeBookmark", { recipeId, cookbookIds }),
    removeBookmark: (recipeId: string) => mutate<boolean>(REMOVE_BOOKMARK, "removeRecipeBookmark", { recipeId }),
    importBookmarks: (cookbookName: string, recipeIds: string[]) =>
      mutate<number>(IMPORT_BOOKMARKS, "importRecipeBookmarks", { cookbookName, recipeIds }),
    reviews: (recipeId: string, after: string | null, signal?: AbortSignal) =>
      query<ReviewPage>(REVIEWS, "recipeReviews", { recipeId, after }, signal),
    photo: (reviewId: string, signal?: AbortSignal) => query<ReviewPhoto | null>(REVIEW_PHOTO, "recipeReviewPhoto", { reviewId }, signal),
    saveReview: (recipeId: string, input: ReviewInput) => mutate<Review>(SAVE_REVIEW, "saveRecipeReview", { recipeId, input }),
    deleteReview: (recipeId: string) => mutate<boolean>(DELETE_REVIEW, "deleteRecipeReview", { recipeId }),
  };
}

export const reviewPhotoUrl = ({ mimeType, base64 }: ReviewPhoto) => `data:${mimeType};base64,${base64}`;
