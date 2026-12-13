import { useState } from "react";
import Button from "../../../components/ui/Button";
import { reviewPhotoUrl, type Review } from "../api/recipe-library.api";
import { useReviewPhoto } from "../model/useRecipeReviews";

export default function ReviewPhoto({ review }: { review: Review }) {
  const [expanded, setExpanded] = useState(false);
  const photo = useReviewPhoto(review.recipeId, review.id, expanded && review.hasPhoto && !review.image);
  if (!review.hasPhoto) return null;

  const source = review.image || (photo.data && !photo.isError ? reviewPhotoUrl(photo.data) : null);
  return (
    <div className="mt-3">
      {expanded && source && (
        <img src={source} alt={`Dish cooked by ${review.author.name || "a community member"}`}
          className="mb-2 max-h-64 max-w-full rounded-lg object-contain" />
      )}
      {expanded && (photo.isError || photo.data === null) && (
        <p role="status" className="text-sm text-gray-500 dark:text-gray-400">This photo is unavailable.</p>
      )}
      <Button size="sm" variant="secondary" loading={expanded && !source && photo.isLoading} onClick={() => {
        if (!expanded && photo.isError) void photo.refetch();
        setExpanded((show) => !show);
      }}>
        {expanded ? "Hide photo" : "View photo"}
      </Button>
    </div>
  );
}
