import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { reviewPhotoUrl, type Review, type ReviewInput } from "../api/recipe-library.api";
import { kitchenId, useKitchen } from "./kitchen-store";
import { useKitchenViewer } from "./useRecipeLibrary";

export function useRecipeReviews(recipeId: string) {
  const { actor, api, demo, key } = useKitchenViewer();
  const { state } = useKitchen();
  const query = useInfiniteQuery({
    queryKey: ["recipeReviews", ...key, recipeId],
    queryFn: ({ pageParam, signal }) => api.reviews(recipeId, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: ({ endCursor }) => endCursor || undefined,
    enabled: !demo,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const pages = query.data?.pages;
  const reviews: Review[] = demo ? state.reviews.filter((review) => review.recipeId === recipeId).map((review) => ({
    ...review, updatedAt: review.createdAt, hasPhoto: Boolean(review.image),
  })) : pages?.flatMap(({ nodes }) => nodes) ?? [];
  return {
    query,
    reviews,
    total: demo ? reviews.length : pages?.[0]?.totalCount,
    own: demo ? reviews.find((review) => review.author.id === actor?.id) : pages?.[0]?.viewerReview,
    demo,
  };
}

export function useReviewPhoto(recipeId: string, reviewId: string, enabled: boolean) {
  const { api, demo, key } = useKitchenViewer();
  return useQuery({
    queryKey: ["recipeReviewPhoto", ...key, recipeId, reviewId],
    queryFn: ({ signal }) => api.photo(reviewId, signal),
    enabled: enabled && !demo,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

export function useRecipeReviewActions(recipeId: string) {
  const { actor, api, demo, key } = useKitchenViewer();
  const { state, update } = useKitchen();
  const cache = useQueryClient();
  const legacy = !demo && actor ? state.reviews.find((review) => review.recipeId === recipeId && review.author.id === actor.id) : undefined;

  async function refresh() {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["recipeReviews", ...key, recipeId] }),
      cache.invalidateQueries({ queryKey: ["recipeReviewPhoto", ...key, recipeId] }),
    ]);
  }

  return {
    legacy,
    async save(input: ReviewInput) {
      if (!actor) throw new Error("Sign in to write a review.");
      if (demo) {
        update((current) => {
          const index = current.reviews.findIndex((review) => review.recipeId === recipeId && review.author.id === actor.id);
          const existing = current.reviews[index];
          const review = {
            id: existing?.id ?? kitchenId(),
            recipeId,
            author: { id: actor.id, name: actor.name, image: actor.image },
            rating: input.rating,
            text: input.text,
            image: input.photo ? reviewPhotoUrl(input.photo) : input.photo === null ? undefined : existing?.image,
            createdAt: existing?.createdAt ?? new Date().toISOString(),
          };
          if (existing) current.reviews[index] = review;
          else current.reviews.unshift(review);
        });
      } else {
        await api.saveReview(recipeId, input);
        await refresh();
      }
    },
    async remove() {
      if (!actor) throw new Error("Sign in to remove your review.");
      if (demo) {
        update((current) => {
          current.reviews = current.reviews.filter((review) => review.recipeId !== recipeId || review.author.id !== actor.id);
        });
      } else {
        await api.deleteReview(recipeId);
        await refresh();
      }
    },
  };
}
