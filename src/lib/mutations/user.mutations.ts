import { gql } from '@apollo/client';

export const TOGGLE_FOLLOW_MUTATION = gql`
  mutation ToggleFollow($targetUserId: ID!) {
    toggleFollow(targetUserId: $targetUserId) {
      isFollowing
      followersCount
    }
  }
`;

export const BLOCK_USER_MUTATION = gql`
  mutation BlockUser($userId: ID!, $accountId: ID!) {
    blockUser(userId: $userId, accountId: $accountId)
  }
`;

export const UNBLOCK_USER_MUTATION = gql`
  mutation UnblockUser($userId: ID!, $accountId: ID!) {
    unblockUser(userId: $userId, accountId: $accountId)
  }
`;

