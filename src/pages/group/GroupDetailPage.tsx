import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link, useLocation, useNavigate, useMatch, useSearchParams } from 'react-router';
import { useSession } from '../../lib/auth-client';
import SocialHeader from '../../widgets/navbar/SocialHeader';
import GroupHeader from '../../features/groups/components/GroupHeader';
import MyPendingGroupPosts from '../../features/groups/components/MyPendingGroupPosts';
import GroupInviteBanner from '../../features/groups/components/GroupInviteBanner';
import GroupJoinRulesModal from '../../features/groups/components/GroupJoinRulesModal';
import type { GroupInvitePreview, GroupRulesAcceptance } from '../../features/groups/types/group.types';
import GroupAboutCard from '../../features/groups/components/GroupAboutCard';
import GroupFeaturedPosts from '../../features/groups/components/GroupFeaturedPosts';
import { useSocial } from '../../features/community/model/useSocial';
import { resolveGroup } from '../../features/community/model/community-domain';
import GroupMembersTab from '../../features/groups/components/GroupMembersTab';
import GroupSettingsTab from '../../features/groups/components/GroupSettingsTab';
import GroupCommunityTab from '../../features/groups/components/GroupCommunityTab';
import { isDemoMode } from '../../lib/demo/demo-store';
import GroupManageSidebar from '../../features/groups/components/manage/GroupManageSidebar';
import GroupMobileManageHub from '../../features/groups/components/manage/GroupMobileManageHub';
import GroupManageView from '../../features/groups/components/manage/GroupManageView';
import {
  resolveManageSection,
  getManagePath,
  type GroupManageCounts,
  type GroupManageSection,
} from '../../features/groups/components/manage/types';
import CreatePostTrigger from '../../features/posts/components/CreatePostTrigger';
import UploadProgressFeedCard from '../../features/posts/components/UploadProgressFeedCard';
import { uniquePreservingOrder } from "../../features/posts/model/post-policy";
import PostCard from '../../features/posts/components/PostCard';
import CreatePostModal from '../../features/posts/components/CreatePostModal';
import PostDetailsModal from '../../features/posts/components/PostDetailsModal';
import { GroupHeaderSkeleton, PostSkeleton, ProfileIntroSkeleton, SkeletonGroup, SkeletonLine } from '../../components/ui/Skeleton';
import GroupRouteSkeleton from '../../features/groups/components/GroupRouteSkeleton';
import groupsApi from '../../features/groups/api/groups.api';
import {
  useGroupDetailQuery,
  useGroupPostsQuery,
  useInvalidateGroupQueries,
} from '../../features/groups/hooks/useGroupQueries';
import { useInvalidateFeedQueries } from '../../features/posts/hooks/useFeedQueries';
import { useToast } from '../../context/ToastContext';
import { useSocket } from '../../context/SocketContext';
import ImageViewer from '../../components/ui/ImageViewer';
import { ArchiveRestore, Utensils, Image as ImageIcon, PauseCircle } from 'lucide-react';

const GroupDetailPage = () => {
  const { slug, manageSection: manageParam } = useParams<{
    slug: string;
    manageSection?: string;
  }>();
  const isManageRoute = Boolean(useMatch('/group/:slug/manage/*'));
  const isPendingPostsRoute = Boolean(useMatch('/group/:slug/pending-posts'));
  const [searchParams, setSearchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite') || '';
  const { data: session } = useSession();
  const { isConnected } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const { state: social, user } = useSocial();
  const { notify } = useToast();

  const [activeTab, setActiveTab] = useState('DISCUSSION'); // 'DISCUSSION', 'FEATURED', 'ABOUT', 'MEMBERS', 'SETTINGS'
  const manageSection: GroupManageSection = resolveManageSection(
    isManageRoute,
    manageParam
  );
  const needsRoster = !isManageRoute && activeTab === 'COMMUNITY';
  const mainScrollRef = useRef<HTMLElement | null>(null);

  const navigateToManageSection = (section: GroupManageSection) => {
    if (!slug) return;
    navigate(getManagePath(slug, section));
  };

  useEffect(() => {
    setActiveTab('DISCUSSION');
  }, [slug]);

  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0 });
  }, [manageSection]);

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isRestoringGroup, setIsRestoringGroup] = useState(false);
  const [createInitialMode, setCreateInitialMode] = useState('CASUAL');
  const [selectedPostForComments, setSelectedPostForComments] = useState(null);
  const [search, setSearch] = useState('');
  const [postSearch, setPostSearch] = useState('');
  const [sort, setSort] = useState<'NEWEST' | 'MOST_LIKED'>('NEWEST');
  const postEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setPostSearch(search.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [search]);
  const [mediaIndex, setMediaIndex] = useState<number | null>(null);
  const [invitePreview, setInvitePreview] = useState<GroupInvitePreview | null>(null);
  const [joining, setJoining] = useState(false);
  const [loadingInvitePreview, setLoadingInvitePreview] = useState(false);

  useEffect(() => {
    if (!slug || !inviteToken) {
      setInvitePreview(null);
      setLoadingInvitePreview(false);
      return;
    }

    let cancelled = false;
    setLoadingInvitePreview(true);
    groupsApi
      .getInvitePreview(slug, inviteToken, session?.session?.token)
      .then((res) => {
        if (!cancelled) setInvitePreview(res);
      })
      .catch(() => {
        if (!cancelled) {
          setInvitePreview({
            valid: false,
            reason: 'Could not validate this invitation link.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingInvitePreview(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, inviteToken, session?.session?.token]);

  // TanStack Query + localStorage SWR 10-minute caching
  const {
    data: baseGroup = null,
    refetch: refetchGroup,
    isLoading: loadingGroup,
    isPlaceholderData: isPreviousGroup,
  } = useGroupDetailQuery(
    slug,
    session?.session?.token,
    user?.id,
    needsRoster ? 100 : 6,
    !isManageRoute && !isConnected && !isDemoMode(),
  );

  const group = baseGroup ? resolveGroup(baseGroup, social.members[baseGroup.id], user?.id) : null;

  const inPostTabs = activeTab === 'DISCUSSION' || activeTab === 'FEATURED';
  const featured = activeTab === 'FEATURED';
  const canLoadPosts = !isPendingPostsRoute && !baseGroup?.isBannedFromGroup &&
    (manageSection === 'HOME' || manageSection === 'MOBILE_HUB');
  const showFeaturedPreview = canLoadPosts && activeTab === 'DISCUSSION' && !search.trim() &&
    (group?.privacy === 'PUBLIC' || Boolean(group?.isMember));
  const {
    data: postData, isLoading: loadingPosts, isFetching: fetchingPosts, isError: postError,
    fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError, refetch: refetchPosts,
  } = useGroupPostsQuery(
    baseGroup?.id,
    { featured, search: inPostTabs ? postSearch : '', sort: inPostTabs && !featured ? sort : 'NEWEST' },
    session?.session?.token,
    user?.id,
    canLoadPosts && (inPostTabs || (activeTab === 'COMMUNITY' && isDemoMode())),
  );
  const { data: featuredData, isFetching: fetchingFeatured, isError: featuredError, refetch: refetchFeatured } = useGroupPostsQuery(
    baseGroup?.id,
    { featured: true, search: '', sort: 'NEWEST' },
    session?.session?.token,
    user?.id,
    showFeaturedPreview,
  );
  const posts = uniquePreservingOrder(postData?.pages.flatMap((page) => page.posts) ?? []);
  const canAutoPage = inPostTabs && hasNextPage && !fetchingPosts && !postError && (manageSection === 'HOME' || manageSection === 'MOBILE_HUB');
  useEffect(() => {
    const root = mainScrollRef.current;
    const end = postEndRef.current;
    if (!root || !end || !canAutoPage) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) void fetchNextPage({ cancelRefetch: false });
    }, { root, rootMargin: '0px 0px 800px 0px' });
    observer.observe(end);
    return () => observer.disconnect();
  }, [canAutoPage, fetchNextPage]);

  const {
    invalidateGroupDetail,
    invalidateGroupPosts,
    invalidateGroupChallenges,
    invalidateGroupFeed,
    invalidateAllGroups,
    updateGroupMembershipInCache,
    prependPostToGroup,
    deletePostFromGroup,
    updatePostInGroup,
  } = useInvalidateGroupQueries();
  const { invalidateFeed, prependPostToFeed, updatePostInFeed, deletePostFromFeed } =
    useInvalidateFeedQueries();

  const loading = loadingGroup || (loadingPosts && !group);

  const requireAuth = () => {
    navigate('/login', { state: { from: { pathname: location.pathname + location.search } } });
  };

  const handleJoinToggle = async () => {
    if (!group) return;
    if (!user) return openJoinDialog();

    const isPending = group.myMembershipStatus === 'PENDING';
    const wasMember = Boolean(group.isMember);

    if (wasMember || isPending) {
      updateGroupMembershipInCache(group.id, false, false);
      try {
        await groupsApi.leaveGroup(group.id || group.slug, session?.session?.token);
        notify.info(isPending ? `Cancelled request to join ${group.name}` : `Left ${group.name}`);
        invalidateGroupDetail(slug);
        invalidateGroupPosts(group.id);
        void invalidateGroupChallenges(group.id);
        invalidateGroupFeed();
        invalidateAllGroups();
        invalidateFeed();
      } catch (err: any) {
        updateGroupMembershipInCache(group.id, wasMember, isPending);
        notify.error(err.message || 'Could not update your group membership. Please try again.');
      }
      return;
    }

    openJoinDialog();
  };

  const setJoinParams = (show: boolean, removeInvite = false) => {
    const next = new URLSearchParams(searchParams);
    if (show) next.set('join', '1');
    else next.delete('join');
    if (removeInvite) next.delete('invite');
    setSearchParams(next, { replace: true });
  };

  const openJoinDialog = async () => {
    if (!user) {
      const next = new URLSearchParams(searchParams);
      next.set('join', '1');
      navigate('/login', { state: { from: { pathname: location.pathname + '?' + next.toString() } } });
      return;
    }
    setJoinParams(true);
  };

  const clearInviteParam = () => setJoinParams(false, true);
  const previewGroup = inviteToken && invitePreview?.valid && invitePreview.group?.slug === slug ? invitePreview.group : null;
  const joinDestination = previewGroup || group;
  const awaitingApproval = previewGroup
    ? Boolean(invitePreview?.requiresAdminApproval)
    : (group?.myPendingInvite?.requiresAdminApproval ?? group?.joinMode === 'ADMIN_APPROVAL');

  const refreshMembership = (groupId: string) => {
    invalidateGroupDetail(slug);
    invalidateGroupPosts(groupId);
    void invalidateGroupChallenges(groupId);
    invalidateGroupFeed();
    invalidateAllGroups();
    invalidateFeed();
  };

  const submitJoin = async (acceptance?: GroupRulesAcceptance) => {
    if (!user || !joinDestination || joining) return;
    setJoining(true);
    const token = session?.session?.token;
    try {
      const result = previewGroup
        ? await groupsApi.acceptInviteLink(inviteToken, token, acceptance)
        : group?.myPendingInvite
          ? await groupsApi.respondToInvitation(group.myPendingInvite.id, 'ACCEPT', token, acceptance)
          : await groupsApi.joinGroup(joinDestination.id, token, acceptance);
      if (!result || !['JOINED', 'ALREADY_MEMBER', 'ACCEPTED', 'PENDING_APPROVAL'].includes(result.status)) {
        throw new Error('This group invitation is no longer available.');
      }
      if (result.status === 'PENDING_APPROVAL') {
        updateGroupMembershipInCache(joinDestination.id, false, true);
        notify.info(`Join request sent for ${joinDestination.name}. Waiting for approval.`);
      } else {
        updateGroupMembershipInCache(joinDestination.id, true, false);
        notify.success(`Joined ${joinDestination.name}!`, 'Welcome', true);
      }
      refreshMembership(joinDestination.id);
      setJoinParams(false, Boolean(previewGroup));
    } catch (error) {
      notify.error(error instanceof Error ? error.message : 'Could not join this group.');
      if (previewGroup && slug) {
        try {
          setInvitePreview(await groupsApi.getInvitePreview(slug, inviteToken, token));
        } catch {
          setInvitePreview({ valid: false, reason: 'Could not validate this invitation link.' });
        }
      } else {
        await refetchGroup();
      }
    } finally {
      setJoining(false);
    }
  };

  const handleRespondDirectInvite = async (invitationId: string, action: 'ACCEPT' | 'DECLINE') => {
    if (action === 'ACCEPT') return openJoinDialog();
    if (!user || !group) return requireAuth();
    try {
      await groupsApi.respondToInvitation(invitationId, 'DECLINE', session?.session?.token);
      notify.info('Group invitation declined.');
      refreshMembership(group.id);
    } catch (error) {
      notify.error(error instanceof Error ? error.message : 'Could not decline this invitation.');
    }
  };

  const mayJoin = joinDestination && !group?.isMember && group?.myMembershipStatus !== 'PENDING'
    && !group?.isBannedFromGroup
    && (!previewGroup || !['APPROVED', 'PENDING'].includes(invitePreview?.membershipStatus ?? 'NONE'))
    && group?.status !== 'ARCHIVED'
    && (previewGroup || group?.discoverability !== 'HIDDEN' || group?.myPendingInvite);
  const joinModal = user && searchParams.get('join') === '1' && mayJoin && joinDestination && (
    <GroupJoinRulesModal
      key={`${joinDestination.id}:${joinDestination.rulesVersion ?? 0}`}
      groupName={joinDestination.name}
      rules={joinDestination.rules ?? []}
      rulesVersion={joinDestination.rulesVersion ?? 0}
      awaitsApproval={awaitingApproval}
      joining={joining}
      onClose={() => setJoinParams(false)}
      onConfirm={submitJoin}
    />
  );

  // Skeleton Loading State
  if (loading && !group) {
    return (
      <div className="min-h-screen bg-[#f0f2f5] dark:bg-[#18191a] text-gray-900 dark:text-gray-100 transition-colors">
        <SocialHeader />
        <main className="pt-[100px] md:pt-14 w-full">
          {isManageRoute || isPendingPostsRoute ? (
            <GroupRouteSkeleton section={isManageRoute ? manageSection : undefined} />
          ) : (
            <SkeletonGroup label="Loading group">
              <GroupHeaderSkeleton />
              <div className="mx-auto flex max-w-[1250px] flex-col items-start gap-6 px-4 py-6 sm:px-8 sm:py-8 lg:flex-row">
                <div className="w-full flex-1 space-y-4">
                  <PostSkeleton />
                  <PostSkeleton compact />
                </div>
                <div className="w-full shrink-0 lg:w-[360px]">
                  <ProfileIntroSkeleton />
                </div>
              </div>
            </SkeletonGroup>
          )}
        </main>
      </div>
    );
  }

  if (!group && inviteToken) {
    return (
      <div className="min-h-screen bg-[#f0f2f5] dark:bg-[#18191a]">
        <SocialHeader />
        <main className="pt-[100px] md:pt-14">
          <GroupInviteBanner
            group={invitePreview?.group}
            isMember={false}
            invitePreview={invitePreview}
            loadingPreview={loadingInvitePreview || !invitePreview}
            hasInviteToken
            onAcceptInviteLink={openJoinDialog}
            onDismissInviteLink={clearInviteParam}
          />
        </main>
        {joinModal}
      </div>
    );
  }

  if (!group) {
    return (
      <div className="min-h-screen bg-[#f0f2f5] dark:bg-[#18191a] text-center py-24">
        <h2 className="text-xl font-bold">Group not found</h2>
        <Link to="/groups" className="text-[#e02f21] hover:underline mt-2 inline-block">
          Explore all groups
        </Link>
      </div>
    );
  }

  const effectiveOwnerId = group.ownerId || group.createdById;
  const currentRole = group.currentUserRole || group.membershipRole || (effectiveOwnerId === user?.id ? 'ADMIN' : null);
  const isMember = !group.isBannedFromGroup && Boolean(group.isMember || currentRole || (user?.id && effectiveOwnerId === user.id));
  const isAdmin = currentRole === 'ADMIN' || effectiveOwnerId === user?.id;
  const canModerate = Boolean(group.canModerate || isAdmin || currentRole === 'MODERATOR');
  const isPaused = group.status === 'PAUSED';
  const isArchived = group.status === 'ARCHIVED';
  const handleResumeGroup = async () => {
    if (isRestoringGroup) return;
    setIsRestoringGroup(true);
    try {
      await groupsApi.updateGroupLifecycle(group.id, 'RESUME', session?.session?.token);
      notify.success(isArchived ? 'Group unarchived.' : 'Group resumed.');
      invalidateGroupDetail(slug);
      invalidateAllGroups();
      invalidateGroupPosts(group.id);
      invalidateGroupFeed();
      invalidateFeed();
    } catch (err: any) {
      notify.error(err?.message || (isArchived ? 'Failed to unarchive group.' : 'Failed to resume group.'));
    } finally {
      setIsRestoringGroup(false);
    }
  };
  const manageCounts: GroupManageCounts = {
    memberRequests: group.pendingRequestsCount ?? 0,
    pendingPosts: group.pendingPostsCount ?? 0,
    reportedContent: group.pendingGroupReportsCount ?? 0,
    bannedMembers: group.bannedMembersCount ?? 0,
  };
  const pendingManageCount =
    manageCounts.memberRequests +
    manageCounts.pendingPosts +
    manageCounts.reportedContent;
  const pendingPostCount = user && !isPreviousGroup && (isMember || canModerate)
    ? canModerate ? manageCounts.pendingPosts : group.myPendingPostsCount ?? 0
    : 0;
  const groupPosts = group.isBannedFromGroup ? [] : posts;
  const visiblePosts = featured ? groupPosts.filter((post) => post.groupFeaturedAt) : groupPosts;
  const featuredPreview = featuredData?.pages[0]?.posts.filter((post) => post.groupFeaturedAt) ?? [];

  const recentMedia = [...new Set<string>(groupPosts.map((post) => post.image).filter(Boolean))];

  return (
    <div className="h-dvh flex flex-col bg-[#f0f2f5] dark:bg-[#18191a] text-gray-900 dark:text-gray-100 transition-colors overflow-hidden">
      <SocialHeader />

      <div className="flex-1 min-h-0 mt-[100px] md:mt-14 flex overflow-hidden">
        {/* Desktop Admin/Moderator Manage Left Sidebar */}
        {canModerate && (
          <GroupManageSidebar
            group={group}
            activeSection={manageSection === 'MOBILE_HUB' ? 'OVERVIEW' : manageSection}
            onSelectSection={navigateToManageSection}
            isAdmin={isAdmin}
            counts={manageCounts}
          />
        )}

        <main
          ref={mainScrollRef}
          className="flex-1 min-w-0 min-h-0 h-full overflow-y-auto no-scrollbar w-full"
        >
          {isPendingPostsRoute && user ? (
            <MyPendingGroupPosts key={group.id} group={group} userId={user.id} token={session?.session?.token} />
          ) : canModerate && manageSection === 'MOBILE_HUB' ? (
            <>
              <div className="lg:hidden">
                <GroupMobileManageHub
                  group={group}
                  isAdmin={isAdmin}
                  counts={manageCounts}
                  onSelectSection={navigateToManageSection}
                  onClose={() => navigateToManageSection('HOME')}
                />
              </div>
              <div className="hidden lg:block">
                <GroupManageView
                  group={group}
                  section="OVERVIEW"
                  isAdmin={isAdmin}
                  token={session?.session?.token}
                  counts={manageCounts}
                  onSelectSection={navigateToManageSection}
                  onBackMobileHub={() => navigateToManageSection('MOBILE_HUB')}
                  onBackHome={() => navigateToManageSection('HOME')}
                  onGroupUpdated={() => {
                    invalidateGroupDetail(slug);
                    invalidateAllGroups();
                  }}
                />
              </div>
            </>
          ) : canModerate && manageSection !== 'HOME' && manageSection !== 'MOBILE_HUB' ? (
            <GroupManageView
              group={group}
              section={manageSection}
              isAdmin={isAdmin}
              token={session?.session?.token}
              counts={manageCounts}
              onSelectSection={navigateToManageSection}
              onBackMobileHub={() => navigateToManageSection('MOBILE_HUB')}
              onBackHome={() => navigateToManageSection('HOME')}
              onGroupUpdated={() => {
                invalidateGroupDetail(slug);
                invalidateAllGroups();
              }}
            />
          ) : (
            <>
              {/* Contained Group Banner & Header */}
              <GroupHeader
                group={group}
                activeTab={activeTab}
                onSelectTab={setActiveTab}
                onJoinToggle={handleJoinToggle}
                isMember={isMember}
                isAdmin={isAdmin}
                canModerate={canModerate}
                pendingManageCount={pendingManageCount}
                pendingPostCount={pendingPostCount}
                onOpenManage={(sec = 'MOBILE_HUB') => navigateToManageSection(sec)}
                search={search}
                onSearch={(value) => { setSearch(value); setActiveTab('DISCUSSION'); }}
              />

              {/* Group Invitation Link / Direct Invite / Pending Approval Banner */}
              <GroupInviteBanner
                group={group}
                isMember={isMember}
                invitePreview={invitePreview}
                loadingPreview={loadingInvitePreview}
                hasInviteToken={Boolean(inviteToken)}
                onAcceptInviteLink={openJoinDialog}
                onDismissInviteLink={clearInviteParam}
                onRespondDirectInvite={handleRespondDirectInvite}
                onCancelPendingRequest={handleJoinToggle}
              />

              {(isPaused || isArchived) && (
                <div className="max-w-[1250px] mx-auto px-4 sm:px-8 pt-4">
                  <div className="bg-white dark:bg-[#242526] rounded-2xl p-4 sm:p-5 border border-amber-200 dark:border-amber-900/50 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <span className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        {isArchived ? <ArchiveRestore size={20} /> : <PauseCircle size={20} />}
                      </span>
                      <div>
                        <p className="font-bold text-sm sm:text-base text-gray-900 dark:text-white">
                          {isArchived ? 'This group is archived' : 'This group is paused'}
                        </p>
                        <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                          {isArchived
                            ? 'Unarchive this group to reopen it to members.'
                            : 'Admins temporarily paused new posts in this group. Existing posts remain readable.'}
                        </p>
                      </div>
                    </div>
                    {isAdmin && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isRestoringGroup}
                          onClick={handleResumeGroup}
                          className="px-4 py-2 rounded-xl bg-[#e02f21] hover:bg-[#c92518] text-white text-xs sm:text-sm font-bold cursor-pointer transition disabled:opacity-60"
                        >
                          {isRestoringGroup
                            ? isArchived ? 'Unarchiving…' : 'Resuming…'
                            : isArchived ? 'Unarchive group' : 'Resume'}
                        </button>
                        <button
                          type="button"
                          onClick={() => navigateToManageSection('SETTINGS')}
                          className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-[#3a3b3c] dark:hover:bg-gray-700 text-xs sm:text-sm font-bold cursor-pointer transition"
                        >
                          Edit
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Content Area with Generous Gap */}
              <div className="max-w-[1250px] mx-auto px-0 sm:px-8 py-3 sm:py-8">
                {(activeTab === 'DISCUSSION' || activeTab === 'FEATURED') && (
                  <div className="flex flex-col lg:flex-row gap-6 items-start">
                    {/* Left Column: Discussion Posts & Featured Section */}
                    <div className="flex-1 min-w-0 w-full space-y-4">
                      {/* Write Something Card */}
                      {isMember && !isPaused && !isArchived && !featured && (
                        <CreatePostTrigger
                          onClick={(mode) => {
                            setCreateInitialMode(mode);
                            setIsCreateOpen(true);
                          }}
                          onRequireAuth={requireAuth}
                        />
                      )}

                      {/* Upload Progress Feed Card (Background upload tracker) */}
                      <UploadProgressFeedCard />

                      {showFeaturedPreview && (
                        <GroupFeaturedPosts
                          key={group.id}
                          posts={featuredPreview}
                          loading={fetchingFeatured && !featuredData}
                          onRetry={featuredError ? () => void refetchFeatured() : undefined}
                          onViewAll={() => setActiveTab('FEATURED')}
                          onOpenPost={setSelectedPostForComments}
                          onRequireAuth={requireAuth}
                        />
                      )}

                      {!featured && (
                        <div className="flex items-center justify-end px-1 text-sm font-semibold text-gray-500 dark:text-gray-400">
                          <select aria-label="Sort group posts" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="rounded-lg bg-transparent py-2 pr-2">
                            <option value="NEWEST">Newest first</option>
                            <option value="MOST_LIKED">Most liked</option>
                          </select>
                        </div>
                      )}

                      {/* Post Cards Stream */}
                      {postError && !visiblePosts.length && !isFetchNextPageError ? (
                        <button type="button" className="text-sm font-semibold text-red-600 hover:underline" onClick={() => void refetchPosts()}>Could not load posts. Retry</button>
                      ) : (loadingPosts || search.trim() !== postSearch) && visiblePosts.length === 0 ? (
                        <SkeletonGroup label="Loading group posts" className="space-y-4">
                          <PostSkeleton />
                          <PostSkeleton compact />
                        </SkeletonGroup>
                      ) : visiblePosts.length > 0 ? (
                        visiblePosts.map((post) => (
                          <PostCard
                            key={post.id}
                            post={post}
                            pinContext={{ type: "group", groupId: group.id }}
                            canManageGroupPins={canModerate && !isArchived}
                            showPinBadge
                            onOpenComments={(selected) => setSelectedPostForComments(selected)}
                            onRequireAuth={requireAuth}
                            onDeletePost={(deletedId) => {
                              deletePostFromGroup(group.id, deletedId);
                              deletePostFromFeed(deletedId);
                              invalidateGroupDetail(slug);
                            }}
                            onUpdatePost={(updated) => {
                              updatePostInGroup(group.id, updated);
                              updatePostInFeed(updated);
                            }}
                          />
                        ))
                      ) : (
                        <div className="bg-white dark:bg-[#242526] rounded-2xl px-5 py-10 sm:p-12 text-center border border-gray-100 dark:border-gray-800 space-y-3">
                          <Utensils size={32} className="mx-auto text-gray-400" />
                          <h2 className="text-base sm:text-lg font-bold">{search ? 'No matching posts' : activeTab === 'FEATURED' ? 'No featured posts yet' : 'Start the conversation'}</h2>
                          <p className="text-sm sm:text-base text-gray-500 dark:text-gray-400 leading-relaxed">{search ? 'Try a different recipe name or keyword.' : activeTab === 'FEATURED' ? 'Pinned recipes and community announcements will appear here.' : 'No posts in this group yet. Be the first to share a recipe or kitchen story.'}</p>
                        </div>
                      )}
                        {isFetchingNextPage && <SkeletonGroup label="Loading more group posts"><PostSkeleton compact /></SkeletonGroup>}
                      {isFetchNextPageError && (
                        <button type="button" className="text-sm font-semibold text-red-600 hover:underline" onClick={() => void fetchNextPage()}>
                          Could not load more posts. Retry
                        </button>
                      )}
                      {hasNextPage && <div ref={postEndRef} className="h-px" aria-hidden="true" />}
                    </div>

                    {/* Right Column: About Card + Recent Media */}
                    <aside className="w-full lg:w-[360px] shrink-0 space-y-4 lg:sticky lg:top-20 self-start" aria-label="Group information and media">
                      {/* 1. About Card */}
                      <GroupAboutCard group={group} />

                      {/* 2. Recent Media Card */}
                      <section className="bg-white dark:bg-[#242526] rounded-2xl p-5 sm:p-6 border border-gray-100 dark:border-gray-800 shadow-xs space-y-4">
                        <div className="flex items-center justify-between">
                          <h2 className="font-bold text-lg text-gray-900 dark:text-white">
                            Recent media
                          </h2>
                          {recentMedia.length > 0 && <button type="button" onClick={() => setMediaIndex(0)} className="text-sm font-semibold text-[#e02f21] hover:underline cursor-pointer">
                            See all
                          </button>}
                        </div>

                        {loadingPosts && recentMedia.length === 0 ? (
                          <SkeletonGroup label="Loading group media" className="grid grid-cols-2 gap-2">
                            <SkeletonLine className="h-28 w-full rounded-lg" />
                            <SkeletonLine className="h-28 w-full rounded-lg" />
                          </SkeletonGroup>
                        ) : recentMedia.length > 0 ? <div className="grid grid-cols-2 gap-2 rounded-xl overflow-hidden">
                          {recentMedia.slice(0, 4).map((img, idx) => (
                            <button type="button" key={idx} onClick={() => setMediaIndex(idx)} aria-label={`Open group photo ${idx + 1}`} className="h-28 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800">
                              <img
                                src={img}
                                alt={`Photo ${idx + 1} shared in ${group.name}`}
                                loading="lazy"
                                className="w-full h-full object-cover hover:scale-105 transition duration-300"
                              />
                            </button>
                          ))}
                        </div> : <div className="rounded-xl bg-gray-50 dark:bg-[#18191a] p-6 text-center"><ImageIcon size={28} className="mx-auto mb-3 text-gray-400" /><p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">Photos from group posts will appear here.</p></div>}
                      </section>
                    </aside>
                  </div>
                )}

          {activeTab === 'COMMUNITY' && (
            <GroupCommunityTab
              key={group.id}
              group={group}
              posts={groupPosts}
              isMember={isMember}
              token={session?.session?.token}
              onRequireAuth={requireAuth}
              onGroupUpdated={() => invalidateGroupDetail(slug)}
              onCreatePost={() => {
                setCreateInitialMode('RECIPE');
                setIsCreateOpen(true);
              }}
              onCreatePoll={() => {
                setCreateInitialMode('POLL');
                setIsCreateOpen(true);
              }}
            />
          )}

          {activeTab === 'ABOUT' && (
            <div className="max-w-[700px] mx-auto">
              <GroupAboutCard group={group} />
            </div>
          )}

          {activeTab === 'MEMBERS' && (
            <div className="max-w-[700px] mx-auto">
              <GroupMembersTab group={group} />
            </div>
          )}

          {activeTab === 'SETTINGS' && isAdmin && (
            <div className="max-w-[700px] mx-auto">
              <GroupSettingsTab
                group={group}
                token={session?.session?.token}
                onGroupUpdated={() => invalidateGroupDetail(slug)}
              />
            </div>
          )}
        </div>
            </>
          )}
        </main>
      </div>

      <CreatePostModal
        isOpen={isCreateOpen}
        initialMode={createInitialMode}
        defaultGroupId={group.id}
        defaultGroup={group}
        onClose={() => setIsCreateOpen(false)}
        onPostCreated={(newPost) => {
          if (newPost && newPost.status !== 'PENDING_APPROVAL') {
            prependPostToGroup(group.id, newPost);
            prependPostToFeed(newPost);
          }
          invalidateGroupPosts(group.id);
          invalidateGroupFeed();
          invalidateGroupDetail(slug);
          invalidateFeed();
        }}
      />

      {selectedPostForComments && (
        <PostDetailsModal
          isOpen={Boolean(selectedPostForComments)}
          post={selectedPostForComments}
          showGroupIdentity={false}
          onClose={() => setSelectedPostForComments(null)}
          onPostUpdated={(updated) => {
            if (updated) {
              const counts = { id: selectedPostForComments.id, commentCount: updated.commentCount };
              updatePostInGroup(group.id, counts);
              updatePostInFeed(counts);
            }
            invalidateGroupPosts(group.id);
          }}
          onRequireAuth={requireAuth}
        />
      )}
      {joinModal}
      {mediaIndex !== null && recentMedia.length > 0 && <ImageViewer images={recentMedia} initialIndex={mediaIndex} onClose={() => setMediaIndex(null)} />}
    </div>
  );
};

export default GroupDetailPage;
