import { Star } from "lucide-react";
import { Link } from "react-router";
import Avatar from "../../../components/ui/Avatar";
import Button from "../../../components/ui/Button";
import type { useRecipeReviews } from "../model/useRecipeReviews";
import ReviewPhoto from "./ReviewPhoto";

export default function RecipeReviews({ data, onReview }: {
  data: ReturnType<typeof useRecipeReviews>;
  onReview?: () => void;
}) {
  const { demo, own, query, reviews, total } = data;
  const loading = !demo && query.isPending;
  const failed = !demo && query.isError && (!query.data || query.isRefetchError);
  return (
    <section className="border-t border-gray-100 dark:border-gray-700 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h3 className="text-lg font-semibold">
          From other kitchens {total != null && <span className="font-normal text-gray-500">({total})</span>}
        </h3>
        {onReview && !loading && !failed && (
          <Button size="sm" variant="ghost" className="text-[#e02f21]!" onClick={onReview}>
            {own ? "Edit your review" : "Add your experience"}
          </Button>
        )}
      </div>
      {loading ? (
        <div role="status" aria-label="Loading recipe reviews" className="h-24 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
      ) : failed ? (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <span>Couldn’t load reviews.</span>
          <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>Try again</Button>
        </div>
      ) : !reviews.length ? (
        <p className="rounded-xl bg-gray-50 dark:bg-[#18191a] p-4 text-gray-500 dark:text-gray-400">No cooking reviews yet.</p>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => (
            <article key={review.id} className="rounded-xl border border-gray-200 dark:border-gray-700 p-4">
              <div className="flex gap-2.5 items-center">
                <Avatar src={review.author.image} alt={review.author.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <Link to={`/profile/${review.author.id}`} className="font-semibold hover:underline break-words">{review.author.name}</Link>
                  <div className="flex gap-0.5 mt-1 text-amber-500" role="img" aria-label={`${review.rating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((value) => <Star key={value} size={13} fill={value <= review.rating ? "currentColor" : "none"} aria-hidden />)}
                  </div>
                </div>
                <time className="shrink-0 text-sm text-gray-500 dark:text-gray-400" dateTime={review.createdAt}>
                  {new Date(review.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                </time>
              </div>
              <p className="mt-3 whitespace-pre-wrap break-words">{review.text}</p>
              <ReviewPhoto review={review} />
            </article>
          ))}
          {query.hasNextPage && (
            <Button size="sm" variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
              {query.isFetchNextPageError ? "Retry loading reviews" : "Show more reviews"}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
