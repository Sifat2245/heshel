import { Link, useLocation } from "react-router";
import { Play } from "lucide-react";
import { isPostVideo, postMedia } from "../model/post-media";
import { usePostPreview } from "../hooks/usePostPreview";
import { postViewLink } from "../model/post-location";

interface Props {
  post: {
    id: string;
    title?: string;
    image?: string | null;
    images?: string[] | null;
    preparationTime?: number;
    servings?: number;
  };
  showNutrition?: boolean;
  compact?: boolean;
}

export default function PostMediaGrid({ post, showNutrition, compact }: Props) {
  const location = useLocation();
  const rememberPost = usePostPreview();
  const media = postMedia(post);
  if (!media.length) return null;
  const single = media.length === 1;
  const three = media.length === 3;

  return (
    <div className={`relative overflow-hidden bg-gray-100 dark:bg-black/20 ${compact ? "rounded-xl" : ""}`}>
      <div className={single ? "" : "grid grid-cols-2 gap-1"}>
        {media.slice(0, 4).map((src, index) => {
          const video = isPostVideo(src);
          const extra = index === 3 ? media.length - 4 : 0;
          const alt = single && post.title ? post.title : `${video ? "Video" : "Photo"} ${index + 1}`;
          const height = single
            ? compact ? "max-h-96" : "max-h-[560px]"
            : three && index === 0
              ? "row-span-2 min-h-64"
              : media.length === 2 ? "h-52 sm:h-72" : "h-36 sm:h-48";

          return (
            <Link
              key={`${index}:${src}`}
              {...postViewLink(location, post.id, { mediaIndex: index })}
              onClick={() => rememberPost(post)}
              aria-label={`View ${alt}${extra > 0 ? ` and ${extra} more` : ""}`}
              className={`relative block w-full overflow-hidden ${height}`}
            >
              {video ? (
                <>
                  <video src={src} muted playsInline preload="metadata" aria-hidden="true" className="size-full max-h-[inherit] object-cover" />
                  <span aria-hidden="true" className="absolute inset-0 grid place-items-center">
                    <Play size={42} className="rounded-full bg-black/65 p-2 text-white" />
                  </span>
                </>
              ) : (
                <img src={src} alt={alt} loading="lazy" className="size-full max-h-[inherit] object-cover transition hover:opacity-90" />
              )}
              {extra > 0 && (
                <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-black/55 text-2xl font-bold text-white">+{extra}</span>
              )}
            </Link>
          );
        })}
      </div>
      {showNutrition && Boolean(post.preparationTime || post.servings) && (
        <div className="pointer-events-none absolute left-3 top-3 flex gap-2 rounded-full bg-black/70 px-2.5 py-1 text-xs font-semibold text-white">
          {post.preparationTime && <span>⏱️ {post.preparationTime}m</span>}
          {post.servings && <span>🍽️ Serves {post.servings}</span>}
        </div>
      )}
    </div>
  );
}
