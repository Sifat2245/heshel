import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useQuery } from "@apollo/client";
import { SessionContext, authApi, signOut } from "../../lib/auth-client";
import { AuthContext } from "../../context/AuthContext";
import { APP_VIEWER_QUERY } from "../../lib/graphql/queries";
import { getDemoSession, getDemoSnapshot, subscribeDemo } from "../../lib/demo/demo-store";
import type { SessionData, User } from "../../features/auth/types/auth.types";
import type { Notification } from "../../features/notifications/types/notification.types";

interface AppViewerData {
  me: User | null;
  viewerSession: SessionData["session"] | null;
  notifications: Notification[] | null;
}

export interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const demo = useSyncExternalStore(subscribeDemo, getDemoSnapshot, () => null);
  const { data, loading, refetch } = useQuery<AppViewerData>(APP_VIEWER_QUERY, {
    skip: Boolean(demo),
    fetchPolicy: "no-cache",
    context: { fetchOptions: { cache: "no-store" } },
  });
  const session = useMemo<SessionData | null>(() => {
    if (demo) return getDemoSession();
    if (!data?.me) return null;
    return { user: data.me, session: data.viewerSession ?? undefined };
  }, [data?.me, data?.viewerSession, demo]);
  const sessionLoading = !demo && loading;
  const [userOverride, setUserOverride] = useState<Partial<User> | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [redirectPath, setRedirectPath] = useState<string | null>(null);

  const refreshViewer = useCallback(async () => {
    if (demo) return;
    try {
      const result = await refetch();
      if (result.data?.me) setUserOverride(null);
    } catch {
      // Keep the last known viewer on transport failures.
    }
  }, [demo, refetch]);

  useEffect(() => {
    if (demo) return;
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refreshViewer();
    };
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("online", refreshIfVisible);
    return () => {
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("online", refreshIfVisible);
    };
  }, [demo, refreshViewer]);

  const clearError = () => setAuthError(null);

  const createUserAccount = (payload: any) => {
    setAuthError(null);
    return authApi.signup(payload);
  };

  const loginUser = async (emailOrCredentials: any, password?: string) => {
    setAuthError(null);
    const payload =
      typeof emailOrCredentials === "object"
        ? emailOrCredentials
        : { email: emailOrCredentials, password };
    const res = await authApi.login(payload);
    if (res?.user || res?.data?.user) await refreshViewer();
    return res;
  };

  const logoutUser = async () => {
    setAuthError(null);
    await signOut();
    setUserOverride(null);
    window.location.href = "/login";
  };

  const openAuthModal = () => setIsAuthModalOpen(true);
  const closeAuthModal = () => setIsAuthModalOpen(false);

  const updateUser = (partial: Partial<User>) => {
    setUserOverride((current) => ({ ...current, ...partial }));
  };

  const resolvedUser = session?.user ? { ...session.user, ...userOverride } : null;
  const sessionState = useMemo(() => ({
    data: session,
    isPending: sessionLoading,
    notifications: demo ? null : data?.notifications ?? null,
    refetch: refreshViewer,
  }), [session, sessionLoading, demo, data?.notifications, refreshViewer]);

  const authData: any = {
    user: resolvedUser,
    session: session?.session || null,
    loading: sessionLoading,
    sessionLoading,
    authError,
    setAuthError,
    clearError,
    createUserAccount,
    loginUser,
    logoutUser,
    redirectPath,
    setRedirectPath,
    isAuthModalOpen,
    setIsAuthModalOpen,
    openAuthModal,
    closeAuthModal,
    refetchUser: refreshViewer,
    updateUser,
  };

  return (
    <SessionContext.Provider value={sessionState}>
      <AuthContext.Provider value={authData}>{children}</AuthContext.Provider>
    </SessionContext.Provider>
  );
};

export default AuthProvider;
