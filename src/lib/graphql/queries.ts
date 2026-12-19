import { gql } from '@apollo/client';

export const HEALTH_QUERY = gql`
  query HealthCheck {
    health {
      status
      uptime
      timestamp
      environment
    }
  }
`;

const VIEWER_FIELDS = gql`
  fragment ViewerFields on UserProfile {
    id
    name
    email
    username
    image
    bio
    coverImage
    phone
    role
    emailVerified
    preferences {
      id
      theme
      locale
      defaultPostAudience
      highQualityUploads
      hdrVideo
      autoplay
      dataSaver
      stepGalleryFullscreen
      showNutritionOverlay
    }
  }
`;

const INBOX_NOTIFICATION_FIELDS = gql`
  fragment InboxNotificationFields on InboxNotification {
    id
    userId
    senderId
    sender { id name image }
    actor { id name image }
    type
    title
    message
    link
    iconType
    actionable
    actionStatus
    postId
    commentId
    groupId
    invitationId
    friendshipRequestId
    actorCount
    isUnread
    createdAt
  }
`;

export const ME_QUERY = gql`
  ${VIEWER_FIELDS}
  query GetCurrentUser {
    me { ...ViewerFields }
  }
`;

export const APP_VIEWER_QUERY = gql`
  ${VIEWER_FIELDS}
  ${INBOX_NOTIFICATION_FIELDS}
  query AppViewer {
    me { ...ViewerFields }
    viewerSession { id userId token expiresAt }
    notifications { ...InboxNotificationFields }
  }
`;

export const NOTIFICATIONS_QUERY = gql`
  ${INBOX_NOTIFICATION_FIELDS}
  query InboxNotifications {
    notifications { ...InboxNotificationFields }
  }
`;

export const POST_FRAGMENT = gql`
  fragment PostFields on Post {
    id
    authorId
    authorGroupRole
    groupId
    groupFeaturedAt
    postType
    status
    audience
    caption
    mentionedUsers { id name username }
    taggedUsers { id name username }
    title
    image
    images
    ingredients
    instructions
    preparationTime
    servings
    cuisine
    categories
    originalPostId
    likeCount
    commentCount
    repostCount
    hasLiked
    reactionSummary {
      myReaction
      total
      counts { type count }
    }
    isCommentDisabled
    poll {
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
    daysRemaining
    deletedAt
    createdAt
    updatedAt
    author {
      id
      name
      email
      image
      role
      bio
    }
    group {
      id
      name
      slug
      avatar
      coverImage
      privacy
      status
      isMember
    }
    originalPost {
      id
      authorId
      postType
      caption
      title
      image
      images
      cuisine
      preparationTime
      servings
      ingredients
      instructions
      isCommentDisabled
      poll {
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
      createdAt
      author {
        id
        name
        email
        image
        role
        bio
      }
    }
  }
`;

export const FEED_QUERY = gql`
  ${POST_FRAGMENT}
  query GetFeed(
    $first: Int
    $after: String
    $type: String
    $cuisine: String
    $maxTime: Int
    $tag: String
    $search: String
    $authorId: ID
    $groupId: ID
    $groupFeatured: Boolean
    $groupSort: GroupPostSort
    $filter: String
  ) {
    feed(
      first: $first
      after: $after
      type: $type
      cuisine: $cuisine
      maxTime: $maxTime
      tag: $tag
      search: $search
      authorId: $authorId
      groupId: $groupId
      groupFeatured: $groupFeatured
      groupSort: $groupSort
      filter: $filter
    ) {
      edges {
        node {
          ...PostFields
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

export const COMMENT_FIELDS = gql`
  fragment CommentFields on PostComment {
    id
    postId
    userId
    parentId
    content
    imageUrl
    media { provider id }
    mentionedUserIds
    mentionedUsers {
      id
      name
      image
    }
    likeCount
    hasLiked
    createdAt
    updatedAt
    user {
      id
      name
      image
    }
    replies {
      id
      postId
      userId
      content
      imageUrl
      media { provider id }
      mentionedUserIds
      mentionedUsers {
        id
        name
        image
      }
      likeCount
      hasLiked
      createdAt
      updatedAt
      user {
        id
        name
        image
      }
    }
  }
`;

const COMMENT_PAGE_FIELDS = gql`
  ${COMMENT_FIELDS}
  fragment CommentPageFields on PostCommentPage {
    nodes { ...CommentFields }
    focusedThread { ...CommentFields }
    endCursor
  }
`;

export const POST_QUERY = gql`
  ${POST_FRAGMENT}
  ${COMMENT_PAGE_FIELDS}
  query GetPost($id: ID!, $focusCommentId: ID, $includeComments: Boolean!) {
    post(id: $id) {
      ...PostFields
    }
    postComments(postId: $id, focusCommentId: $focusCommentId) @include(if: $includeComments) {
      ...CommentPageFields
    }
  }
`;

export const POST_COMMENTS_QUERY = gql`
  ${COMMENT_PAGE_FIELDS}
  query GetPostComments($postId: ID!, $after: ID, $focusCommentId: ID) {
    postComments(postId: $postId, after: $after, focusCommentId: $focusCommentId) { ...CommentPageFields }
  }
`;

export const POLL_VOTERS_QUERY = gql`
  query GetPollVoters($pollId: ID!) {
    pollVoters(pollId: $pollId) { id name image }
  }
`;

export const TRASH_QUERY = gql`
  query GetTrash($accountId: ID!, $first: Int, $after: String) {
    trash(accountId: $accountId, first: $first, after: $after) {
      edges {
        node {
          id
          groupId
          postType
          status
          title
          caption
          image
          images
          deletedAt
          daysRemaining
        }
      }
      pageInfo { hasNextPage endCursor }
      totalCount
    }
  }
`;

export const USER_PROFILE_QUERY = gql`
  query GetUserProfile($id: ID, $username: String) {
    userProfile(id: $id, username: $username) {
      id
      name
      email
      emailVerified
      username
      image
      bio
      coverImage
      phone
      role
      city
      work
      education
      gender
      birthDate
      hometown
      languages
      expertise
      hobbies
      interests
      website
      socialLinks
      contactVisibility
      emailVisibility
      phoneVisibility
      birthdayVisibility
      recipesCount
      postsCount
      followersCount
      followingCount
      friendsCount
      createdGroupsCount
      isFollowing
      isMe
      twoFactorEnabled
      emailOtpEnabled
      totpEnabled
      createdAt
      preferences {
        id
        theme
        locale
        timezone
        defaultPostAudience
        highQualityUploads
        hdrVideo
        autoplay
        dataSaver
        stepGalleryFullscreen
        showNutritionOverlay
      }
    }
  }
`;

export const USER_PREFERENCES_QUERY = gql`
  query GetUserPreferences {
    userPreferences {
      id
      theme
      locale
      timezone
      defaultPostAudience
      friendRequestPolicy
      messagePolicy
      twoFactorEnabled
      highQualityUploads
      hdrVideo
      autoplay
      dataSaver
      stepGalleryFullscreen
      showNutritionOverlay
      version
    }
  }
`;

export const FRIENDS_QUERY = gql`
  query GetFriends($userId: ID, $search: String) {
    friends(userId: $userId, search: $search) {
      id
      name
      username
      email
      image
      bio
      mutualCount
    }
  }
`;

export const FRIEND_REQUESTS_QUERY = gql`
  query GetFriendRequests {
    friendRequests {
      id
      senderId
      receiverId
      status
      mutualFriendsCount
      createdAt
      sender {
        id
        name
        image
        username
        city
        bio
      }
    }
  }
`;

export const BLOCKED_USERS_QUERY = gql`
  query GetBlockedUsers($accountId: ID!) {
    blockedUsers(accountId: $accountId) {
      id
      name
      username
      image
      blockedAt
    }
  }
`;

export const RELATIONSHIP_STATUS_QUERY = gql`
  query GetRelationshipStatus($targetUserId: ID!) {
    relationshipStatus(targetUserId: $targetUserId) {
      status
      requestId
      friendsCount
      mutualCount
      mutualSample {
        id
        name
        image
      }
    }
  }
`;

export const GROUPS_QUERY = gql`
  query GetGroups($search: String, $myGroups: Boolean) {
    groups(search: $search, myGroups: $myGroups) {
      id
      name
      slug
      description
      coverImage
      avatar
      privacy
      discoverability
      joinMode
      status
      requiresPostApproval
      challengeCreatorPolicy
      ownerId
      createdById
      createdBy {
        id
        name
        image
      }
      membersCount
      postsCount
      isMember
      myMembershipStatus
      currentUserRole
      canModerate
      pendingRequestsCount
      pendingPostsCount
      createdAt
    }
  }
`;

export const GROUP_DIRECTORY_QUERY = gql`
  query GetGroupDirectory($search: String, $category: String, $after: ID) {
    groupDirectoryPage(search: $search, category: $category, after: $after) {
      endCursor
      nodes {
        id name slug description coverImage avatar privacy discoverability joinMode status
        ownerId createdById membersCount isMember myMembershipStatus currentUserRole
      }
    }
  }
`;

export const GROUP_QUERY = gql`
  query GetGroupBySlug($slug: String!, $memberLimit: Int) {
    group(slug: $slug, memberLimit: $memberLimit) {
      id
      name
      slug
      description
      rulesVersion
      rules { id title body }
      bannedMembersCount
      pendingGroupReportsCount
      isBannedFromGroup
      coverImage
      avatar
      privacy
      discoverability
      joinMode
      status
      requiresPostApproval
      challengeCreatorPolicy
      version
      archivedAt
      ownerId
      owner {
        id
        name
        image
      }
      createdById
      createdBy {
        id
        name
        image
      }
      membersCount
      postsCount
      isMember
      myMembershipStatus
      myPendingInvite {
        id
        role
        requiresAdminApproval
        createdAt
        inviter {
          id
          name
          image
        }
      }
      currentUserRole
      canModerate
      pendingRequestsCount
      pendingPostsCount
      myPendingPostsCount
      createdAt
      members {
        id
        userId
        role
        isApproved
        user {
          id
          name
          image
        }
      }
    }
  }
`;

export const GROUP_PREVIEW_QUERY = gql`
  query GetGroupPreview($slug: String!) {
    group(slug: $slug, memberLimit: 5) {
      id
      name
      slug
      avatar
      coverImage
      privacy
      discoverability
      status
      membersCount
      isMember
      myMembershipStatus
      myPendingInvite { id }
      isBannedFromGroup
      members { user { id name image } }
    }
  }
`;

export const GROUP_BANS_QUERY = gql`
  query GetGroupBans($groupId: ID!, $after: ID, $search: String) {
    groupBans(groupId: $groupId, after: $after, search: $search) {
      endCursor
      nodes {
        id createdAt canUnban
        user { id name image username }
      }
    }
  }
`;

export const GROUP_POST_REPORTS_QUERY = gql`
  query GetGroupPostReports($groupId: ID!, $after: ID) {
    groupPostReports(groupId: $groupId, after: $after) {
      endCursor
      nodes {
        id createdAt reportCount
        reasons { text count }
        author { id name memberId }
        post { id title caption authorName }
      }
    }
  }
`;

export const GROUP_MEMBERS_QUERY = gql`
  query GetGroupMembers($groupId: ID!, $after: ID, $search: String, $role: GroupMemberRoleFilter) {
    groupMembers(groupId: $groupId, after: $after, search: $search, role: $role) {
      nodes {
        id
        userId
        role
        isApproved
        user { id name image username }
      }
      endCursor
      totalCount
      adminsCount
      moderatorsCount
    }
  }
`;

export const GROUP_LEADERSHIP_INVITATIONS_QUERY = gql`
  query GetGroupLeadershipInvitations($groupId: ID!, $after: ID) {
    groupLeadershipInvitations(groupId: $groupId, after: $after) {
      nodes {
        id role createdAt
        invitee { id name image }
        inviter { id name }
      }
      endCursor
    }
  }
`;

export const GROUP_JOIN_REQUESTS_QUERY = gql`
  query GetGroupJoinRequests($groupId: ID!, $search: String, $after: ID) {
    groupJoinRequestsPage(groupId: $groupId, search: $search, after: $after) {
      endCursor
      totalCount
      nodes {
        id
        groupId
        userId
        role
        isApproved
        acceptedRulesVersion
        acceptedRulesAt
        createdAt
        user {
          id
          name
          image
          bio
        }
      }
    }
  }
`;

export const GROUP_PENDING_POSTS_QUERY = gql`
  query GetGroupPendingPosts($groupId: ID!, $after: ID) {
    groupPendingPosts(groupId: $groupId, after: $after) {
      endCursor
      nodes {
        id originalPostId postType title caption image images createdAt ingredients instructions isEdit reviewToken
        author { id name image }
        poll { question options { text } }
      }
    }
  }
`;

export const MY_PENDING_GROUP_POSTS_QUERY = gql`
  query GetMyPendingGroupPosts($groupId: ID!, $after: ID) {
    myPendingGroupPosts(groupId: $groupId, after: $after) {
      endCursor
      nodes {
        id originalPostId postType title caption image images createdAt ingredients instructions
        isEdit reviewToken preparationTime servings cuisine
        author { id name image }
        mentionedUsers { id name image }
        taggedUsers { id name image }
        poll { question multiple expiresAt options { text } }
      }
    }
  }
`;

export const GROUP_PENDING_INVITATIONS_QUERY = gql`
  query GetGroupPendingInvitations($groupId: ID!, $search: String, $after: ID) {
    groupPendingInvitationsPage(groupId: $groupId, search: $search, after: $after) {
      endCursor
      totalCount
      nodes {
        id
        groupId
        inviterId
        inviteeId
        role
        status
        createdAt
        inviter {
          id
          name
          image
        }
        invitee {
          id
          name
          image
        }
      }
    }
  }
`;

export const GROUP_INVITE_LINK_QUERY = gql`
  query GetGroupInviteLink($groupId: ID!) {
    groupInviteLink(groupId: $groupId) {
      id
      groupId
      token
      isStaffLink
      useCount
      createdAt
      expiresAt
    }
  }
`;

export const GROUP_INVITE_PREVIEW_QUERY = gql`
  query GetGroupInvitePreview($slug: String!, $token: String!) {
    groupInvitePreview(slug: $slug, token: $token) {
      valid
      reason
      isStaffInvite
      requiresAdminApproval
      membershipStatus
      joinMode
      inviter {
        id
        name
        image
      }
      group {
        id
        name
        slug
        privacy
        rulesVersion
        rules { id title body }
        avatar
        coverImage
        membersCount
      }
    }
  }
`;

export const RECENT_SEARCHES_QUERY = gql`
  query GetRecentSearches($limit: Int) {
    recentSearches(limit: $limit) {
      id
      query
      targetType
      targetId
      user {
        id
        name
        image
        role
        username
        city
        work
      }
      group {
        id
        name
        slug
        avatar
        privacy
      }
      createdAt
      updatedAt
    }
  }
`;

export const SEARCH_SUGGESTIONS_QUERY = gql`
  query GetSearchSuggestions($query: String!) {
    searchSuggestions(query: $query) {
      users {
        id
        name
        username
        email
        image
        role
        city
        work
        education
        mutualFriendsCount
        friendshipStatus
        isMe
      }
      groups {
        id
        name
        slug
        avatar
        coverImage
        description
        privacy
        membersCount
        isMember
        membershipStatus
      }
    }
  }
`;

export const SEARCH_ALL_QUERY = gql`
  ${POST_FRAGMENT}
  query SearchAll($query: String!, $postFilters: SearchPostsFilterInput) {
    searchAll(query: $query, postFilters: $postFilters) {
      users {
        id
        name
        username
        email
        image
        bio
        role
        city
        work
        education
        mutualFriendsCount
        friendshipStatus
        isMe
      }
      groups {
        id
        name
        slug
        avatar
        coverImage
        description
        privacy
        membersCount
        isMember
        membershipStatus
      }
      posts {
        ...PostFields
      }
      totalUsers
      totalGroups
      totalPosts
    }
  }
`;
