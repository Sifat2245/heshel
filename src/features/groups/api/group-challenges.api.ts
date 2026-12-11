import { gql } from "@apollo/client";
import { apolloClient } from "../../../lib/graphql/client";
import type { Challenge } from "../../community/model/community-domain";

const GROUP_CHALLENGES = gql`
  query GetGroupChallengePage($groupId: ID!, $filter: GroupChallengeFilter!, $after: ID) {
    groupChallengePage(groupId: $groupId, filter: $filter, after: $after) {
      endCursor
      nodes {
        id authorId title description rules createdAt endsAt closed participants
        people { id name image }
        entries { id userId recipeId recipe { id title image } }
      }
    }
  }
`;

const SAVE_GROUP_CHALLENGE = gql`
  mutation SaveGroupChallenge($groupId: ID!, $challengeId: ID, $input: GroupChallengeInput!) {
    saveGroupChallenge(groupId: $groupId, challengeId: $challengeId, input: $input)
  }
`;

const ACT_ON_GROUP_CHALLENGE = gql`
  mutation ActOnGroupChallenge($groupId: ID!, $challengeId: ID!, $action: GroupChallengeAction!, $recipeId: ID) {
    actOnGroupChallenge(groupId: $groupId, challengeId: $challengeId, action: $action, recipeId: $recipeId)
  }
`;
const REMOVE_GROUP_CHALLENGE_ENTRY = gql`
  mutation RemoveGroupChallengeEntry($groupId: ID!, $challengeId: ID!, $entryId: ID!) {
    removeGroupChallengeEntry(groupId: $groupId, challengeId: $challengeId, entryId: $entryId)
  }
`;

export type ChallengeFilter = "ALL" | "OPEN" | "CLOSED";
export type ChallengeAction = "JOIN" | "LEAVE" | "CLOSE" | "REOPEN" | "DELETE" | "SUBMIT_RECIPE";
type ChallengeInput = Pick<Challenge, "title" | "description" | "rules" | "endsAt">;

function challengeContext(token?: string | null, signal?: AbortSignal) {
  return {
    ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
    ...(signal ? { fetchOptions: { signal } } : {}),
  };
}

export const groupChallengesApi = {
  async list(groupId: string, filter: ChallengeFilter, after: string | null, token?: string | null, signal?: AbortSignal) {
    const { data } = await apolloClient.query<{ groupChallengePage: { nodes: Challenge[]; endCursor: string | null } }>({
      query: GROUP_CHALLENGES,
      variables: { groupId, filter, after },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: challengeContext(token, signal),
    });
    return data.groupChallengePage;
  },

  async save(groupId: string, challengeId: string | undefined, input: ChallengeInput, token?: string | null) {
    await apolloClient.mutate({
      mutation: SAVE_GROUP_CHALLENGE,
      variables: { groupId, challengeId, input },
      context: challengeContext(token),
    });
  },

  async act(groupId: string, challengeId: string, action: ChallengeAction, token?: string | null, recipeId?: string) {
    await apolloClient.mutate({
      mutation: ACT_ON_GROUP_CHALLENGE,
      variables: { groupId, challengeId, action, recipeId },
      context: challengeContext(token),
    });
  },

  async removeEntry(groupId: string, challengeId: string, entryId: string, token?: string | null) {
    await apolloClient.mutate({
      mutation: REMOVE_GROUP_CHALLENGE_ENTRY,
      variables: { groupId, challengeId, entryId },
      context: challengeContext(token),
    });
  },
};
