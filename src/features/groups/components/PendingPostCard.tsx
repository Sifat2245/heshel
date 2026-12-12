import type { ReactNode } from "react";
import { Link } from "react-router";
import Avatar from "../../../components/ui/Avatar";
import { recipeSteps } from "../../kitchen/model/recipe-utils";
import type { PendingGroupPost } from "../types/group.types";

export default function PendingPostCard({ post, headerAction, children }: {
  post: PendingGroupPost;
  headerAction?: ReactNode;
  children?: ReactNode;
}) {
  const steps = recipeSteps(post);
  return (
    <article className="space-y-3 rounded-xl border border-gray-200 p-4 text-base dark:border-gray-700">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={post.author.image} alt="" size="sm" />
          <div className="min-w-0">
            <p className="break-words font-semibold">{post.author.name}</p>
            <time dateTime={post.createdAt} className="text-timestamp text-gray-500 dark:text-gray-400">
              {new Date(post.createdAt).toLocaleString()}
            </time>
          </div>
        </div>
        {headerAction}
      </div>
      {post.isEdit && (
        <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">Edit awaiting approval</p>
      )}
      {post.title && <h3 className="break-words text-lg font-semibold">{post.title}</h3>}
      {post.caption && (
        <p className="whitespace-pre-wrap break-words leading-relaxed text-gray-800 dark:text-gray-200">{post.caption}</p>
      )}
      {post.postType === "REPOST" && (post.originalPostId ? (
        <Link to={`/post/${post.originalPostId}`} className="text-sm font-semibold text-[#e02f21] dark:text-red-400">View original post</Link>
      ) : (
        <p className="text-sm text-gray-500 dark:text-gray-400">Original post unavailable.</p>
      ))}
      {(post.images.length ? post.images : post.image ? [post.image] : []).map((image, index) => (
        <img key={index} src={image} alt="Submitted post attachment" loading="lazy" className="max-h-80 w-full rounded-lg object-contain" />
      ))}
      {post.poll && (
        <div className="rounded-lg bg-gray-50 p-3 dark:bg-[#3a3b3c]">
          <p className="break-words font-semibold sm:text-lg">{post.poll.question}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {post.poll.options.map(({ text }, index) => <li key={index}>{text}</li>)}
          </ul>
        </div>
      )}
      {(post.ingredients.length > 0 || steps.length > 0) && (
        <details className="rounded-lg bg-gray-50 p-3 dark:bg-[#3a3b3c]">
          <summary className="cursor-pointer font-semibold">Recipe details</summary>
          {post.ingredients.length > 0 && (
            <ul aria-label="Ingredients" className="mt-2 list-disc space-y-1 pl-5">
              {post.ingredients.map((ingredient, index) => <li key={index}>{ingredient}</li>)}
            </ul>
          )}
          {steps.length > 0 && (
            <ol aria-label="Instructions" className="mt-2 list-decimal space-y-1 pl-5">
              {steps.map((step, index) => <li key={index}><strong>{step.title}</strong> {step.details}</li>)}
            </ol>
          )}
        </details>
      )}
      {children}
    </article>
  );
}
