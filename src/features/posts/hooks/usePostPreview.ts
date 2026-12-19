import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSession } from "../../../lib/auth-client";
import type { Post } from "../types/post.types";

export const POST_DETAILS_QUERY_KEY = "post";
export const POST_PREVIEW_QUERY_KEY = "post-preview";
export const postDetailsKey = (id: string) => [POST_DETAILS_QUERY_KEY, id] as const;
export const postPreviewKey = (id: string, viewerId: string) => [POST_PREVIEW_QUERY_KEY, id, viewerId] as const;

export function forgetPost(queryClient: QueryClient, id: string) {
  queryClient.removeQueries({ queryKey: postDetailsKey(id) });
  queryClient.removeQueries({ queryKey: [POST_PREVIEW_QUERY_KEY, id] });
}

export function usePostPreview() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const viewerId = session?.user?.id;

  return (post: Pick<Post, "id">) => {
    if (viewerId) queryClient.setQueryData(postPreviewKey(post.id, viewerId), post);
  };
}
