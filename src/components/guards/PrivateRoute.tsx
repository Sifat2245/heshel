import React from "react";
import { Navigate, useLocation } from "react-router";
import { useSession } from "../../lib/auth-client";
import PagePlaceholder from "../common/PagePlaceholder";
import { SessionCheckRetry } from "../common/SplashScreen";

export interface PrivateRouteProps {
  children: React.ReactNode;
}

export const PrivateRoute: React.FC<PrivateRouteProps> = ({ children }) => {
  const { data: session, isPending, hint, checkFailed, refetch } = useSession();
  const location = useLocation();

  if (!session?.user) {
    if (hint !== "signed-out") {
      if (isPending) return <PagePlaceholder label="Loading your session" />;
      if (checkFailed) return (
        <main className="grid min-h-dvh place-items-center bg-white dark:bg-[#18191a]">
          <SessionCheckRetry onRetry={() => void refetch()} />
        </main>
      );
    }
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export default PrivateRoute;
