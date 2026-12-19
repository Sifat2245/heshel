import { Navigate, useLocation } from 'react-router';
import { AuthLayout } from '../../app/layouts/AuthLayout';
import LoginHero from '../../features/auth/components/LoginHero';
import LoginForm from '../../features/auth/components/LoginForm';
import { useSession } from '../../lib/auth-client';

function getDestination(from?: { pathname?: string; search?: string; hash?: string }) {
  if (typeof from?.pathname !== "string" || !from.pathname.startsWith("/")) return "/";
  try {
    const { origin } = window.location;
    const destination = new URL(`${from.pathname}${from.search ?? ""}${from.hash ?? ""}`, origin);
    if (destination.origin !== origin || ["/login", "/register"].includes(destination.pathname)) return "/";
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return "/";
  }
}

const LoginPage = () => {
  const { data: session } = useSession();
  const { state } = useLocation();
  const destination = typeof state?.destination === 'string' &&
    /^\/post\/[A-Za-z0-9_-]+(?:[?#]|$)/.test(state.destination)
    ? state.destination : getDestination(state?.from);
  if (session?.user) return <Navigate to={destination} replace />;

  return (
    <AuthLayout maxWidth="max-w-[1800px]" py="py-10 sm:py-14 lg:py-20" mainClassName="lg:min-h-dvh">
      <div className="login-page-grid">
        {/* Keep a compact introduction above the form on smaller screens. */}
        <div className="login-page-story w-full max-w-[440px] lg:max-w-none mx-auto">
          <LoginHero />
        </div>

        {/* Right Column: Login Form */}
        <div className="login-page-form w-full flex justify-center">
          <LoginForm destination={destination} initialEmail={typeof state?.email === 'string' ? state.email : undefined} />
        </div>
      </div>
    </AuthLayout>
  );
};

export default LoginPage;
