import { useEffect, useState } from "react";
import { RouterProvider } from "react-router/dom";
import { router } from "./router/index";
import AppProviders from "./providers/AppProviders";
import SplashScreen from "../components/common/SplashScreen";
import { useSession } from "../lib/auth-client";

function AppRouter() {
  const { data, hint, isPending, checkFailed, refetch } = useSession();
  const [resumeOnStartup, setResumeOnStartup] = useState(() => hint === "signed-in");
  const restoring = resumeOnStartup && !data && (isPending || checkFailed);

  useEffect(() => {
    if (!restoring) setResumeOnStartup(false);
  }, [restoring]);

  if (restoring) {
    return <SplashScreen onRetry={checkFailed ? () => void refetch() : undefined} />;
  }

  return <RouterProvider router={router} />;
}

export function App() {
  return (
    <AppProviders>
      <AppRouter />
    </AppProviders>
  );
}

export default App;
