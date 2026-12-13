import { useSocial } from '../../features/community/model/useSocial';
import { resolveGroup } from '../../features/community/model/community-domain';
import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useSession } from '../../lib/auth-client';
import SocialHeader from '../../widgets/navbar/SocialHeader';
import PostCard from '../../features/posts/components/PostCard';
import {
  PostSkeleton,
  GroupCardSkeleton,
  GroupSidebarItemSkeleton,
  SkeletonGroup,
} from '../../components/ui/Skeleton';
import ResponsiveTabs from '../../components/ui/ResponsiveTabs';
import groupsApi from '../../features/groups/api/groups.api';
import GroupCard from '../../features/groups/components/GroupCard';
import GroupHoverLink from '../../features/groups/components/GroupHoverLink';
import {
  useGroupsListQuery,
  useDebouncedGroupSearch,
  useGroupDirectoryQuery,
  useGroupFeedPostsQuery,
  useInvalidateGroupQueries,
} from '../../features/groups/hooks/useGroupQueries';
import { uniquePreservingOrder } from '../../features/posts/model/post-policy';
import { useInvalidateFeedQueries } from '../../features/posts/hooks/useFeedQueries';
import { useToast } from '../../context/ToastContext';
import defaultGroupCover from '../../assets/group/group-default.png';
import {
  Users,
  Compass,
  Rss,
  Plus,
  Search,
  Settings as SettingsIcon,
  Utensils,
} from 'lucide-react';

type GroupView = 'FEED' | 'DISCOVER' | 'YOUR_GROUPS';

const groupCardGrid = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4 sm:gap-5';

const DISCOVER_CATEGORIES = [
  'All',
  'Heirloom & Traditional',
  'Baking & Pastry',
  'Biryani & Mughlai',
  'Street Food',
  'Healthy Diet',
];

const GroupsPage: React.FC = () => {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { notify } = useToast();
  const { user, state: social } = useSocial();
  const token = session?.session?.token;
  const scrollRef = useRef<HTMLElement>(null);
  const pageEndRef = useRef<HTMLDivElement>(null);

  // View state: 'FEED' | 'DISCOVER' | 'YOUR_GROUPS'
  const initialView = (searchParams.get('tab') as GroupView) || 'FEED';
  const [activeView, setActiveView] = useState<GroupView>(initialView);

  const [groupSearch, setGroupSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const search = useDebouncedGroupSearch(groupSearch);

  const currentUserId = user?.id || session?.user?.id;

  // TanStack Query + localStorage SWR 10-min caching
  const {
    data: yourGroups = [],
    isLoading: loadingGroups,
    isError: groupsError,
    refetch: refetchGroups,
  } = useGroupsListQuery({ myGroups: true }, token, currentUserId);
  const searchingGroups = groupSearch.trim() !== search;
  const directory = useGroupDirectoryQuery(
    search, selectedCategory === 'All' ? '' : selectedCategory.split(' & ')[0],
    token, currentUserId, activeView === 'DISCOVER' && !searchingGroups,
  );

  const {
    data: feedData, isLoading: loadingPosts, isError: feedError, isFetching: fetchingFeed,
    fetchNextPage: fetchNextFeedPage, hasNextPage: hasNextFeedPage,
    isFetchingNextPage: fetchingNextFeedPage, isFetchNextPageError: nextFeedError,
    refetch: refetchFeed,
  } = useGroupFeedPostsQuery(token, currentUserId, activeView === 'FEED');
  const groupPosts = uniquePreservingOrder(feedData?.pages.flatMap((page) => page.posts) ?? []);

  const prefetchNextPage = activeView === 'FEED'
    ? hasNextFeedPage && !fetchingFeed && !feedError
    : activeView === 'DISCOVER' && !searchingGroups && directory.hasNextPage && !directory.isFetching && !directory.isError;
  const fetchMore = activeView === 'FEED' ? fetchNextFeedPage : directory.fetchNextPage;
  useEffect(() => {
    const root = scrollRef.current;
    const end = pageEndRef.current;
    if (!root || !end || !prefetchNextPage) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) void fetchMore({ cancelRefetch: false });
    }, { root, rootMargin: '0px 0px 1000px 0px' });
    observer.observe(end);
    return () => observer.disconnect();
  }, [activeView, prefetchNextPage, fetchMore]);

  const {
    updateGroupMembershipInCache,
    invalidateAllGroups,
    invalidateGroupFeed,
    deletePostFromGroup,
    updatePostInGroup,
  } = useInvalidateGroupQueries();
  const { invalidateFeed, updatePostInFeed, deletePostFromFeed } =
    useInvalidateFeedQueries();

  const groups = yourGroups.map((group) =>
    resolveGroup(group, social.members[group.id], user?.id)
  );

  const handleSelectView = (view: GroupView) => {
    setActiveView(view);
    setSearchParams(view === 'FEED' ? {} : { tab: view });
  };

  const handleJoinToggle = async (group: any) => {
    if (!user) {
      const pathname = `/group/${group.slug}?join=1`;
      navigate('/login', { state: { from: { pathname } } });
      return;
    }

    const isPending = group.myMembershipStatus === 'PENDING';
    const wasMember = Boolean(group.isMember);

    if (wasMember || isPending) {
      updateGroupMembershipInCache(group.id, user.id, false, false);
      try {
        await groupsApi.leaveGroup(group.id || group.slug, token);
        notify.info(isPending ? `Cancelled request to join ${group.name}` : `Left ${group.name}`);
        invalidateAllGroups();
        invalidateGroupFeed();
        invalidateFeed();
      } catch (err: any) {
        updateGroupMembershipInCache(group.id, user.id, wasMember, isPending);
        notify.error(err.message || 'Action failed');
      }
      return;
    }

    navigate(`/group/${group.slug}?join=1`);
  };

  const getManagedRole = (group: any) => {
    const ownerId = group.ownerId || group.createdById || group.createdBy?.id || group.creatorId;
    if (currentUserId && ownerId === currentUserId) return 'Admin';
    const role = group.currentUserRole;
    if (role === 'ADMIN') return 'Admin';
    if (role === 'MODERATOR') return 'Moderator';
    return null;
  };

  const managedGroups = groups.filter((group) => getManagedRole(group));
  const joinedGroupsSidebar = groups.filter((group) => group.isMember && !getManagedRole(group));

  const discoverGroups = uniquePreservingOrder(directory.data?.pages.flatMap((page) => page.nodes) ?? [])
    .map((group) => resolveGroup(group, social.members[group.id], currentUserId));
  const changeGroupSearch = (value: string) => {
    setGroupSearch(value);
    if (activeView !== 'DISCOVER') handleSelectView('DISCOVER');
  };
  useEffect(() => { const tab = searchParams.get('tab'); setActiveView(tab === 'DISCOVER' || tab === 'YOUR_GROUPS' ? tab : 'FEED'); }, [searchParams]);

  return (
    <div className="h-dvh flex flex-col bg-[#f0f2f5] dark:bg-[#18191a] text-gray-900 dark:text-gray-100 transition-colors overflow-hidden">
      {/* 1. Fixed Topbar */}
      <SocialHeader />

      {/* 2. Main 2-Column Facebook Groups Body */}
      <div className="flex-1 min-h-0 mt-[100px] md:mt-14 flex overflow-hidden">
        {/* LEFT COLUMN: Facebook Groups Sidebar (Visible on desktop lg: and up) */}
        <aside className="hidden lg:flex lg:w-[360px] xl:w-[380px] shrink-0 bg-white dark:bg-[#242526] border-r border-gray-200 dark:border-gray-800 flex-col h-full shadow-xs">
          {/* Top Title & Settings */}
          <div className="p-4 pb-2 flex items-center justify-between">
            <h1 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">
              Groups
            </h1>
            <Link
              to="/settings"
              title="Group settings"
              className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-[#3a3b3c] dark:hover:bg-gray-700 flex items-center justify-center text-gray-700 dark:text-gray-300 transition"
            >
              <SettingsIcon size={18} />
            </Link>
          </div>

          {/* Search Groups Bar */}
          <div className="px-4 py-2">
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
              <input
                type="text"
                value={groupSearch}
                onChange={(e) => changeGroupSearch(e.target.value)}
                aria-label="Search groups"
                placeholder="Search groups"
                className="w-full pl-10 pr-4 py-2 bg-gray-100 dark:bg-[#3a3b3c] rounded-full text-sm font-medium text-gray-900 dark:text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#e02f21] transition"
              />
            </div>
          </div>

          {/* Navigation Items (Your Feed, Discover, Your Groups) */}
          <nav className="px-3 py-2 space-y-1">
            {/* 1. Your Feed */}
            <button
              type="button"
              onClick={() => handleSelectView('FEED')}
              className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${
                activeView === 'FEED'
                  ? 'bg-gray-100 dark:bg-[#3a3b3c] text-gray-900 dark:text-white shadow-xs'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/60'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  activeView === 'FEED'
                    ? 'bg-[#e02f21] text-white shadow-xs'
                    : 'bg-gray-200 dark:bg-[#3a3b3c] text-gray-700 dark:text-gray-300'
                }`}
              >
                <Rss size={18} />
              </div>
              <span className="text-base">Your feed</span>
            </button>

            {/* 2. Discover */}
            <button
              type="button"
              onClick={() => handleSelectView('DISCOVER')}
              className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${
                activeView === 'DISCOVER'
                  ? 'bg-gray-100 dark:bg-[#3a3b3c] text-gray-900 dark:text-white shadow-xs'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/60'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  activeView === 'DISCOVER'
                    ? 'bg-[#e02f21] text-white shadow-xs'
                    : 'bg-gray-200 dark:bg-[#3a3b3c] text-gray-700 dark:text-gray-300'
                }`}
              >
                <Compass size={18} />
              </div>
              <span className="text-base">Discover</span>
            </button>

            {/* 3. Your Groups */}
            <button
              type="button"
              onClick={() => handleSelectView('YOUR_GROUPS')}
              className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${
                activeView === 'YOUR_GROUPS'
                  ? 'bg-gray-100 dark:bg-[#3a3b3c] text-gray-900 dark:text-white shadow-xs'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/60'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  activeView === 'YOUR_GROUPS'
                    ? 'bg-[#e02f21] text-white shadow-xs'
                    : 'bg-gray-200 dark:bg-[#3a3b3c] text-gray-700 dark:text-gray-300'
                }`}
              >
                <Users size={18} />
              </div>
              <span className="text-base">Your groups</span>
            </button>
          </nav>

          {/* + Create New Group Button (Matching Image 2 & 3) */}
          <div className="px-4 py-2">
            <Link
              to="/groups/create"
              className="w-full py-2.5 px-4 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-[#e02f21] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition shadow-xs"
            >
              <Plus size={18} />
              <span>Create new group</span>
            </Link>
          </div>

          <div className="mx-4 my-2 border-t border-gray-100 dark:border-gray-800" />

          {/* Scrollable Groups Lists */}
          <div className="flex-1 overflow-y-auto px-4 py-2 space-y-5 no-scrollbar">
            {groupsError && (
              <button type="button" className="text-sm font-semibold text-[#c62820] dark:text-red-400 hover:underline"
                onClick={() => void refetchGroups()}
              >
                Couldn’t load your groups. Try again
              </button>
            )}
            {/* Section: Groups you manage */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                Groups you manage
              </h3>
              {loadingGroups && managedGroups.length === 0 ? (
                <div className="space-y-1">
                  {[1, 2].map((i) => (
                    <GroupSidebarItemSkeleton key={i} />
                  ))}
                </div>
              ) : managedGroups.length > 0 ? (
                <div className="space-y-1">
                  {managedGroups.map((group) => {
                    const roleLabel = getManagedRole(group);
                    return (
                      <GroupHoverLink
                        key={group.id}
                        group={group}
                        className="flex items-center gap-3 p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition"
                      >
                        <img
                          src={group.avatar || group.coverImage || defaultGroupCover}
                          alt=""
                          className="w-12 h-12 rounded-xl object-cover shrink-0 shadow-xs"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-base text-gray-900 dark:text-white truncate">
                            {group.name}
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1.5">
                            <span className="font-bold text-[#e02f21]">{roleLabel}</span>
                            <span>•</span>
                            <span>{group.status === 'ARCHIVED' ? 'Archived' : group.status === 'PAUSED' ? 'Paused' : `${group.membersCount ?? 0} ${group.membersCount === 1 ? 'member' : 'members'}`}</span>
                          </p>
                        </div>
                      </GroupHoverLink>
                    );
                  })}
                </div>
              ) : groupsError ? null : (
                <p className="text-sm text-gray-400 py-1">
                  You do not manage any groups yet.
                </p>
              )}
            </div>

            {/* Section: Groups you've joined */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Groups you've joined
                </h3>
                <button
                  type="button"
                  onClick={() => handleSelectView('YOUR_GROUPS')}
                  className="text-sm font-bold text-[#e02f21] hover:underline cursor-pointer"
                >
                  See all
                </button>
              </div>

              {loadingGroups && joinedGroupsSidebar.length === 0 ? (
                <div className="space-y-1">
                  {[1, 2, 3].map((i) => (
                    <GroupSidebarItemSkeleton key={i} />
                  ))}
                </div>
              ) : joinedGroupsSidebar.length > 0 ? (
                <div className="space-y-1">
                  {joinedGroupsSidebar.map((group) => (
                    <GroupHoverLink
                      key={group.id}
                      group={group}
                      className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition"
                    >
                      <img
                        src={group.avatar || group.coverImage || defaultGroupCover}
                        alt=""
                        className="w-12 h-12 rounded-xl object-cover shrink-0 shadow-xs"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-base text-gray-900 dark:text-white truncate">
                          {group.name}
                        </p>
                        <p className="text-sm text-gray-500 mt-0.5">
                          {group.membersCount ?? 0} {group.membersCount === 1 ? 'member' : 'members'}
                        </p>
                      </div>
                    </GroupHoverLink>
                  ))}
                </div>
              ) : groupsError ? null : (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-1">
                  You haven’t joined any other groups yet.
                </p>
              )}
            </div>
          </div>
        </aside>

        {/* CENTER / MAIN CONTENT (Feed, Discover, or Your Groups) */}
        <main ref={scrollRef} className="flex-1 min-w-0 min-h-0 w-full h-full overflow-y-auto no-scrollbar py-4 sm:py-6 px-3.5 sm:px-6 lg:px-8">
          {/* Mobile Navigation Tabs (< lg screens) with More dropdown */}
          <ResponsiveTabs
            items={[
              { id: 'FEED', label: 'Your feed', icon: <Rss size={15} /> },
              { id: 'DISCOVER', label: 'Discover', icon: <Compass size={15} /> },
              { id: 'YOUR_GROUPS', label: 'Your groups', icon: <Users size={15} /> },
              { id: 'CREATE_GROUP', label: 'Create group', icon: <Plus size={15} />, accent: true },
            ]}
            activeId={activeView}
            onSelect={(id) => {
              if (id === 'CREATE_GROUP') {
                navigate('/groups/create');
              } else {
                handleSelectView(id as GroupView);
              }
            }}
            breakpoints={{ xs: 2, sm: 4, md: 4, lg: 4 }}
            className="lg:hidden mb-5"
          />
          {/* VIEW 1: All Posts from All Groups (Requirement 3 - Image 2) */}
          {activeView === 'FEED' && (
            <div className="max-w-[700px] xl:max-w-[740px] mx-auto space-y-4">
              <div className="flex items-center justify-between pb-1">
                <h2 className="text-lg font-semibold text-gray-700 dark:text-gray-300">
                  Recent activity
                </h2>
              </div>

              {/* Feed Stream */}
              {loadingPosts ? (
                <SkeletonGroup label="Loading group feed" className="space-y-4">
                  <PostSkeleton />
                  <PostSkeleton compact />
                </SkeletonGroup>
              ) : groupPosts.length > 0 || hasNextFeedPage || feedError ? (
                groupPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    onRequireAuth={() => navigate('/login')}
                    onDeletePost={(deletedId) => {
                      deletePostFromGroup(post.groupId || '', deletedId);
                      deletePostFromFeed(deletedId);
                    }}
                    onUpdatePost={(updated) => {
                      updatePostInGroup(post.groupId || '', updated);
                      updatePostInFeed(updated);
                    }}
                  />
                ))
              ) : (
                <div className="bg-white dark:bg-[#242526] rounded-2xl p-10 text-center border border-gray-100 dark:border-gray-800 space-y-3">
                  <div className="w-16 h-16 rounded-full bg-red-50 dark:bg-red-950/40 text-[#e02f21] flex items-center justify-center mx-auto">
                    <Utensils size={30} />
                  </div>
                  <h3 className="font-black text-lg text-gray-900 dark:text-white">
                    No Group Posts Yet
                  </h3>
                  <p className="text-sm text-gray-500 max-w-sm mx-auto">
                    Join cooking communities in Discover to see all recipes, baking stories, and culinary discussions right here.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSelectView('DISCOVER')}
                    className="mt-2 px-5 py-2.5 bg-[#e02f21] text-white rounded-xl text-sm font-bold hover:bg-[#c92518] transition cursor-pointer"
                  >
                    Discover Groups
                  </button>
                </div>
              )}
              {feedError && (
                <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm dark:border-gray-800 dark:bg-[#242526]">
                  <p>{groupPosts.length ? 'Couldn’t load more group posts.' : 'Couldn’t load your group feed.'}</p>
                  <button type="button" className="mt-1 font-semibold text-[#e02f21] hover:underline"
                    onClick={() => void (nextFeedError ? fetchNextFeedPage({ cancelRefetch: false }) : refetchFeed())}>
                    Try again
                  </button>
                </div>
              )}
              {fetchingNextFeedPage && <SkeletonGroup label="Loading more group posts"><PostSkeleton compact /></SkeletonGroup>}
              <div ref={pageEndRef} aria-hidden="true" className="h-px" />
            </div>
          )}

          {/* VIEW 2: Discover Groups (Requirement 4) */}
          {activeView === 'DISCOVER' && (
            <div className="max-w-[1100px] mx-auto space-y-6">
              {/* Header Banner */}
              <div className="bg-white dark:bg-[#242526] rounded-2xl p-6 sm:p-8 border border-gray-100 dark:border-gray-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#e02f21] uppercase tracking-wider">
                    <span>Suggested for you</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white tracking-tight">
                    Discover Groups
                  </h2>
                  <p className="text-sm text-gray-500 max-w-lg">
                    Find communities sharing your favorite cooking styles, heirloom techniques, and regional food passions.
                  </p>
                </div>

                <Link
                  to="/groups/create"
                  className="px-5 py-2.5 bg-[#e02f21] hover:bg-[#c92518] text-white text-sm font-bold rounded-xl transition shadow-sm flex items-center gap-2 shrink-0 self-start md:self-auto cursor-pointer"
                >
                  <Plus size={18} />
                  <span>Create group</span>
                </Link>
              </div>

              <label className="relative block lg:hidden">
                <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="search" value={groupSearch} onChange={(event) => changeGroupSearch(event.target.value)}
                  aria-label="Search groups" placeholder="Search groups"
                  className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-4 text-base dark:border-gray-800 dark:bg-[#242526]" />
              </label>

              {/* Category Pills (Responsive with More dropdown) */}
              <ResponsiveTabs
                items={DISCOVER_CATEGORIES.map((cat) => ({ id: cat, label: cat }))}
                activeId={selectedCategory}
                onSelect={setSelectedCategory}
                breakpoints={{ xs: 2, sm: 3, md: 4, lg: DISCOVER_CATEGORIES.length }}
              />

              <div className={groupCardGrid}>
                {!searchingGroups && directory.isError && (
                  <button type="button" onClick={() => void (directory.isFetchNextPageError ? directory.fetchNextPage({ cancelRefetch: false }) : directory.refetch())}
                    className="col-span-full text-left text-sm font-semibold text-[#c62820] dark:text-red-400 hover:underline"
                  >
                    Couldn’t load groups. Try again
                  </button>
                )}
                {!searchingGroups && !directory.isPending && !directory.isError && !discoverGroups.length && (
                  <div className="col-span-full rounded-2xl border border-gray-200 bg-white p-8 text-center dark:border-gray-700 dark:bg-[#242526]">
                    <h3 className="font-bold">No groups match your search</h3>
                    <button type="button" onClick={() => { setGroupSearch(''); setSelectedCategory('All'); }}
                      className="mt-4 text-sm font-semibold text-[#c62820] dark:text-red-400 hover:underline"
                    >
                      Clear search and filters
                    </button>
                  </div>
                )}
                {!searchingGroups && discoverGroups.map((group) => <GroupCard key={group.id} group={group} onJoinToggle={handleJoinToggle} />)}
                {(searchingGroups || directory.isPending || directory.isFetchingNextPage) &&
                  [1, 2, 3].map((index) => <GroupCardSkeleton key={index} />)}
              </div>
              <div ref={pageEndRef} aria-hidden="true" className="h-px" />
            </div>
          )}

          {/* VIEW 3: Your Groups */}
          {activeView === 'YOUR_GROUPS' && (
            <div className="max-w-[1100px] mx-auto space-y-6">
              <div>
                <h2 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white">
                  Your groups
                </h2>
              </div>

              {groupsError && (
                <button type="button" className="text-sm font-semibold text-[#c62820] dark:text-red-400 hover:underline"
                  onClick={() => void refetchGroups()}
                >
                  Couldn’t load your groups. Try again
                </button>
              )}
              {loadingGroups && groups.length === 0 ? (
                <SkeletonGroup label="Loading your groups" className={groupCardGrid}>
                  {[1, 2, 3].map((index) => <GroupCardSkeleton key={index} />)}
                </SkeletonGroup>
              ) : groups.length > 0 ? (
                <div className={groupCardGrid}>
                  {groups.map((group) => <GroupCard key={group.id} group={group} roleLabel={getManagedRole(group) ?? undefined} />)}
                </div>
              ) : groupsError ? null : (
                <div className="bg-white dark:bg-[#242526] rounded-2xl p-10 text-center border border-gray-100 dark:border-gray-800 space-y-3">
                  <Users size={32} className="mx-auto text-gray-400" />
                  <p className="text-base text-gray-500">You haven't joined any groups yet.</p>
                  <button
                    type="button"
                    onClick={() => handleSelectView('DISCOVER')}
                    className="px-5 py-2.5 bg-[#e02f21] text-white rounded-xl text-sm font-bold hover:bg-[#c92518] transition cursor-pointer"
                  >
                    Discover Groups
                  </button>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default GroupsPage;
