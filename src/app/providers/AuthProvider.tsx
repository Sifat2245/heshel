import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useApolloClient } from "@apollo/client/react";
import { CombinedGraphQLErrors } from "@apollo/client/errors";
import { SessionContext, authApi, getSessionHint, signOut, storeSessionHint } from "../../lib/auth-client";
import MediaPreferencesProvider from "./MediaPreferencesProvider";
import type { MediaSettings } from "../../lib/media-preferences";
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
  const client = useApolloClient();
  const viewerRequest = useRef<AbortController | null>(null);
  const preferenceRevision = useRef(0);
  const [viewer, setViewer] = useState<AppViewerData | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [checkFailed, setCheckFailed] = useState(false);
  const [hint, setHint] = useState(getSessionHint);
  const session = useMemo<SessionData | null>(() => {
    if (demo) return getDemoSession();
    if (!viewer?.me) return null;
    return { user: viewer.me, session: viewer.viewerSession ?? undefined };
  }, [viewer?.me, viewer?.viewerSession, demo]);
  const sessionLoading = !demo && checkingSession;
  const [userOverride, setUserOverride] = useState<Partial<User> | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [redirectPath, setRedirectPath] = useState<string | null>(null);

  const refreshViewer = useCallback(async () => {
    if (demo) return;
    viewerRequest.current?.abort();
    const request = new AbortController();
    viewerRequest.current = request;
    const mediaRevision = preferenceRevision.current;
    setCheckingSession(true);
    setCheckFailed(false);

    try {
      const { data, error } = await client.query<AppViewerData>({
        query: APP_VIEWER_QUERY,
        fetchPolicy: "no-cache",
        errorPolicy: "all",
        context: { queryDeduplication: false, fetchOptions: { cache: "no-store", signal: request.signal } },
      });
      if (request.signal.aborted) return;
      if (data?.me === undefined || (CombinedGraphQLErrors.is(error) && error.errors.some((issue) => issue.path?.[0] === "me"))) {
        setCheckFailed(true);
        return;
      }
      setViewer((current) => {
        if (mediaRevision === preferenceRevision.current || !data.me || current?.me?.id !== data.me.id) return data;
        return { ...data, me: { ...data.me, preferences: current.me.preferences } };
      });
      const nextHint = data.me ? "signed-in" : "signed-out";
      storeSessionHint(nextHint);
      setHint(nextHint);
      if (data.me) setUserOverride(null);
    } catch {
      if (!request.signal.aborted) setCheckFailed(true);
    } finally {
      if (viewerRequest.current === request) {
        viewerRequest.current = null;
        setCheckingSession(false);
      }
    }
  }, [client, demo]);

  useEffect(() => {
    if (demo) return;
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible" && !viewerRequest.current) void refreshViewer();
    };
    // Let React finish its Strict Mode effect setup and cleanup before starting the request.
    let active = true;
    queueMicrotask(() => {
      if (active && !viewerRequest.current) void refreshViewer();
    });
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("online", refreshIfVisible);
    return () => {
      active = false;
      viewerRequest.current?.abort();
      viewerRequest.current = null;
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("online", refreshIfVisible);
    };
  }, [demo, refreshViewer]);

  const saveViewerMediaSettings = (accountId: string, change: Partial<MediaSettings>) => {
    preferenceRevision.current += 1;
    setViewer((current) => current?.me?.id === accountId
      ? { ...current, me: { ...current.me, preferences: { ...current.me.preferences, ...change } } }
      : current);
  };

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
    viewerRequest.current?.abort();
    viewerRequest.current = null;
    storeSessionHint("signed-out");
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
    hint,
    checkFailed: !demo && checkFailed,
    notifications: demo ? null : viewer?.notifications ?? null,
    refetch: refreshViewer,
  }), [session, sessionLoading, hint, checkFailed, demo, viewer?.notifications, refreshViewer]);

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
      <AuthContext.Provider value={authData}>
        <MediaPreferencesProvider user={session?.user} demo={Boolean(demo)} onSaved={saveViewerMediaSettings}>
          {children}
        </MediaPreferencesProvider>
      </AuthContext.Provider>
    </SessionContext.Provider>
  );
};

export default AuthProvider;
