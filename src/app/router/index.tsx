import { createBrowserRouter, createPath, Navigate, Outlet, useLocation } from "react-router";
import { lazy, Suspense } from "react";
import type { ComponentType } from "react";
import NotFound from "../../pages/NotFound";
import PrivateRoute from "../../components/guards/PrivateRoute";
import PagePlaceholder from "../../components/common/PagePlaceholder";

import { useSession } from "../../lib/auth-client";
import { maskedPost } from "../../features/posts/model/post-location";

const loadPost = () => import("../../pages/feed/PostPage");
const PostOverlay = lazy(loadPost);

function PostRouteLayout() {
  const location = useLocation();
  const overlay = maskedPost(location);
  const { data: session, isPending } = useSession();
  // A restored browser entry may have a protected background after the session expires.
  if (overlay && !session?.user) {
    if (isPending) return <PagePlaceholder label="Loading post" />;
    return <Navigate to={createPath(location.mask)} replace />;
  }
  return (
    <>
      <Outlet />
      {overlay && <Suspense fallback={null}><PostOverlay overlay={overlay} /></Suspense>}
    </>
  );
}

type PageLoader = () => Promise<{ default: ComponentType }>;

// Router lazy loading keeps the current page visible while the next page's code loads.
function page(load: PageLoader, requiresAuth = true) {
  return async () => {
    const { default: Page } = await load();
    function RoutePage() {
      return requiresAuth ? <PrivateRoute><Page /></PrivateRoute> : <Page />;
    }
    return { Component: RoutePage };
  };
}

const protectedPages: [string, PageLoader][] = [
  ["/", () => import("../../pages/feed/SocialFeed")],
  ["/search", () => import("../../pages/search/SearchResultsPage")],
  ["/groups", () => import("../../pages/group/GroupsPage")],
  ["/groups/create", () => import("../../pages/group/CreateGroupPage")],
  ["/group/:slug", () => import("../../pages/group/GroupDetailPage")],
  ["/group/:slug/pending-posts", () => import("../../pages/group/GroupDetailPage")],
  ["/group/:slug/manage", () => import("../../pages/group/GroupDetailPage")],
  ["/group/:slug/manage/:manageSection", () => import("../../pages/group/GroupDetailPage")],
  ["/profile", () => import("../../pages/profile/UserProfilePage")],
  ["/profile/:id", () => import("../../pages/profile/UserProfilePage")],
  ["/friends", () => import("../../pages/friends/FriendsPage")],
  ["/friends/list", () => import("../../pages/friends/FriendsListPage")],
  ["/messages", () => import("../../pages/messages/MessagesPage")],
  ["/notifications", () => import("../../pages/notifications/NotificationsPage")],
  ["/settings", () => import("../../pages/settings/SettingsPage")],
  ["/settings/password", () => import("../../pages/settings/ChangePasswordPage")],
  ["/settings/passkeys", () => import("../../pages/settings/PasskeysPage")],
  ["/settings/two-factor", () => import("../../pages/settings/TwoFactorPage")],
  ["/settings/sessions", () => import("../../pages/settings/ActiveSessionsPage")],
  ["/cookbook", () => import("../../pages/kitchen/CookbookPage")],
  ["/pantry", () => import("../../pages/kitchen/PantryPage")],
  ["/meal-planner", () => import("../../pages/kitchen/MealPlannerPage")],
  ["/drafts", () => import("../../pages/kitchen/DraftsPage")],
];
const publicPages: [string, PageLoader][] = [
  ["/post/:id", loadPost],
  ["/login", () => import("../../pages/auth/LoginPage")],
  ["/register", () => import("../../pages/auth/RegisterPage")],
  ["/verify-email", () => import("../../pages/auth/VerifyEmailPage")],
  ["/verify", () => import("../../pages/auth/VerifyEmailPage")],
  ["/forgot-password", () => import("../../pages/auth/ForgotPasswordPage")],
  ["/two-factor", () => import("../../pages/auth/TwoFactorAuthPage")],
];

export const router = createBrowserRouter([
  {
    Component: PostRouteLayout,
    children: [
      ...protectedPages.map(([path, load]) => ({ path, lazy: page(load), HydrateFallback: PagePlaceholder, errorElement: <NotFound /> })),
      ...publicPages.map(([path, load]) => ({ path, lazy: page(load, false), HydrateFallback: PagePlaceholder, errorElement: <NotFound /> })),
      { path: "*", Component: NotFound },
    ],
  },
]);

export default router;
