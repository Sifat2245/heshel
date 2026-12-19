import { gql } from '@apollo/client';
import { COMMENT_FIELDS, POST_FRAGMENT } from '../graphql/queries';

export const CREATE_POST_MUTATION = gql`
  ${POST_FRAGMENT}
  mutation CreatePost($input: CreatePostInput!) {
    createPost(input: $input) {
      ...PostFields
    }
  }
`;

export const UPDATE_POST_MUTATION = gql`
  ${POST_FRAGMENT}
  mutation UpdatePost($id: ID!, $input: UpdatePostInput!) {
    updatePost(id: $id, input: $input) {
      ...PostFields
      hasPendingEdit
    }
  }
`;

export const REPOST_MUTATION = gql`
  ${POST_FRAGMENT}
  mutation RepostPost($originalPostId: ID!, $caption: String, $audience: PostAudience) {
    repostPost(originalPostId: $originalPostId, caption: $caption, audience: $audience) {
      ...PostFields
    }
  }
`;

export const SET_POST_REACTION_MUTATION = gql`
  mutation SetPostReaction($postId: ID!, $reaction: PostReaction) {
    setPostReaction(postId: $postId, reaction: $reaction) {
      myReaction
      total
      counts { type count }
    }
  }
`;

export const TOGGLE_COMMENT_LIKE_MUTATION = gql`
  mutation ToggleCommentLike($commentId: ID!) {
    toggleCommentLike(commentId: $commentId) {
      liked
      likeCount
    }
  }
`;

export const TOGGLE_COMMENTS_DISABLED_MUTATION = gql`
  ${POST_FRAGMENT}
  mutation ToggleCommentsDisabled($postId: ID!) {
    toggleCommentsDisabled(postId: $postId) {
      ...PostFields
    }
  }
`;

export const CREATE_COMMENT_MUTATION = gql`
  ${COMMENT_FIELDS}
  mutation CreateComment($postId: ID!, $content: String!, $parentId: ID, $mentionedUserIds: [ID!], $imageUrl: String, $media: CommentMediaInput) {
    createComment(postId: $postId, content: $content, parentId: $parentId, mentionedUserIds: $mentionedUserIds, imageUrl: $imageUrl, media: $media) {
      ...CommentFields
    }
  }
`;

export const UPDATE_COMMENT_MUTATION = gql`
  ${COMMENT_FIELDS}
  mutation UpdateComment($id: ID!, $content: String!) {
    updateComment(id: $id, content: $content) {
      ...CommentFields
    }
  }
`;

export const DELETE_COMMENT_MUTATION = gql`
  mutation DeleteComment($id: ID!) {
    deleteComment(id: $id)
  }
`;

export const POLL_FIELDS = gql`
  fragment PollFields on Poll {
    id
    postId
    authorId
    question
    multiple
    closed
    expiresAt
    totalVotes
    createdAt
    updatedAt
    options {
      id
      pollId
      text
      voteCount
      voterIds
      hasVoted
    }
  }
`;

export const VOTE_POLL_MUTATION = gql`
  ${POLL_FIELDS}
  mutation VotePoll($pollId: ID!, $optionId: ID!) {
    votePoll(pollId: $pollId, optionId: $optionId) {
      ...PollFields
    }
  }
`;

export const TOGGLE_POLL_STATUS_MUTATION = gql`
  ${POLL_FIELDS}
  mutation TogglePollStatus($pollId: ID!) {
    togglePollStatus(pollId: $pollId) {
      ...PollFields
    }
  }
`;

export const UPDATE_POLL_MUTATION = gql`
  ${POLL_FIELDS}
  mutation UpdatePoll($id: ID!, $input: UpdatePollInput!) {
    updatePoll(id: $id, input: $input) {
      ...PollFields
    }
  }
`;

export const DELETE_POLL_MUTATION = gql`
  mutation DeletePoll($id: ID!) {
    deletePoll(id: $id)
  }
`;

export const DELETE_POST_MUTATION = gql`
  mutation DeletePost($postId: ID!) {
    deletePost(postId: $postId) {
      success
      id
    }
  }
`;

export const RESTORE_POST_MUTATION = gql`
  mutation RestorePost($postId: ID!, $accountId: ID!) {
    restorePost(postId: $postId, accountId: $accountId) { id }
  }
`;

export const PERMANENT_DELETE_POST_MUTATION = gql`
  mutation PermanentDeletePost($postId: ID!, $accountId: ID!) {
    permanentDeletePost(postId: $postId, accountId: $accountId) {
      success
      id
    }
  }
`;

export const EMPTY_TRASH_MUTATION = gql`
  mutation EmptyTrash($accountId: ID!) {
    emptyTrash(accountId: $accountId)
  }
`;

