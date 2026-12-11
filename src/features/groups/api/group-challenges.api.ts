import { gql } from "@apollo/client";
import { apolloClient } from "../../../lib/graphql/client";
import type { Challenge } from "../../community/model/community-domain";

const GROUP_CHALLENGES = gql`
  query GetGroupChallenges($groupId: ID!) {
    groupChallenges(groupId: $groupId) {
      id authorId title description rules createdAt endsAt closed participants
      people { id name image }
      entries { userId recipeId recipe { id title image } }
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

export type ChallengeAction = "JOIN" | "LEAVE" | "CLOSE" | "REOPEN" | "DELETE" | "SUBMIT_RECIPE";
type ChallengeInput = Pick<Challenge, "title" | "description" | "rules" | "endsAt">;

function challengeContext(token?: string | null, signal?: AbortSignal) {
  return {
    ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
    ...(signal ? { fetchOptions: { signal } } : {}),
  };
}

export const groupChallengesApi = {
  async list(groupId: string, token?: string | null, signal?: AbortSignal) {
    const { data } = await apolloClient.query<{ groupChallenges: Challenge[] }>({
      query: GROUP_CHALLENGES,
      variables: { groupId },
      fetchPolicy: "no-cache",
      errorPolicy: "none",
      context: challengeContext(token, signal),
    });
    return data.groupChallenges;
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
};
