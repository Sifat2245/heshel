import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSession } from "../../../lib/auth-client";
import type { Post } from "../types/post.types";

export const postDetailsKey = (id: string) => ["post", id] as const;
export const postPreviewKey = (id: string, viewerId: string) => ["post-preview", id, viewerId] as const;

export function forgetPost(queryClient: QueryClient, id: string) {
  queryClient.removeQueries({ queryKey: postDetailsKey(id) });
  queryClient.removeQueries({ queryKey: ["post-preview", id] });
}

export function usePostPreview() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const viewerId = session?.user?.id;

  return (post: Pick<Post, "id">) => {
    if (viewerId) queryClient.setQueryData(postPreviewKey(post.id, viewerId), post);
  };
}
