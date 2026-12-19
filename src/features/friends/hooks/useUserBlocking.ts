import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "../../../lib/auth-client";
import { GROUP_FEED_POSTS_QUERY_KEY, GROUP_POSTS_QUERY_KEY } from "../../groups/hooks/group-query-keys";
import { FEED_QUERY_KEY } from "../../posts/hooks/useFeedQueries";
import { POST_DETAILS_QUERY_KEY, POST_PREVIEW_QUERY_KEY } from "../../posts/hooks/usePostPreview";
import { PROFILE_QUERY_KEY } from "../../profile/hooks/useProfileQueries";
import { SEARCH_ALL_QUERY_KEY } from "../../search/hooks/useSearchQueries";
import { friendsApi } from "../api/friends.api";
import { BLOCKED_USERS_QUERY_KEY, useInvalidateFriendsQueries } from "./useFriendsQueries";
import type { BlockedUser } from "../types/friends.types";

const visibleData = new Set([
  FEED_QUERY_KEY, GROUP_FEED_POSTS_QUERY_KEY, GROUP_POSTS_QUERY_KEY, PROFILE_QUERY_KEY,
  SEARCH_ALL_QUERY_KEY, POST_DETAILS_QUERY_KEY,
]);

export function useUserBlocking() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const { invalidateAllFriendsData } = useInvalidateFriendsQueries();

  const changeBlock = async (id: string, blocking: boolean) => {
    if (!session) throw new Error("Sign in to manage blocking.");
    const accountId = session.user.id;
    const token = session.session?.token;
    if (blocking) {
      await friendsApi.blockUser(id, accountId, token);
    } else {
      await friendsApi.unblockUser(id, accountId, token);
      queryClient.setQueryData<BlockedUser[]>([BLOCKED_USERS_QUERY_KEY, accountId],
        (users) => users?.filter((user) => user.id !== id));
    }

    invalidateAllFriendsData(id);
    queryClient.removeQueries({ queryKey: [POST_PREVIEW_QUERY_KEY], predicate: ({ queryKey }) => queryKey[2] === accountId });
    // Discard cached visibility data so a blocked profile, post, or comment cannot reappear from cache.
    void queryClient.resetQueries({ predicate: ({ queryKey }) => visibleData.has(String(queryKey[0])) });
  };

  return {
    blockUser: (id: string) => changeBlock(id, true),
    unblockUser: (id: string) => changeBlock(id, false),
  };
}
