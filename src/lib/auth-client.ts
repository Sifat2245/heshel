import { createAuthClient } from 'better-auth/react';
import { emailOTPClient, twoFactorClient } from 'better-auth/client/plugins';
import { passkeyClient } from '@better-auth/passkey/client';
import { createContext, useContext } from 'react';
import { exitDemo, getDemoSession, isDemoMode } from './demo/demo-store';

import { apolloClient } from './graphql/client';
import { ME_QUERY } from './graphql/queries';
import { API_BASE_URL } from './env';
import type { SessionData } from '../features/auth/types/auth.types';
import type { Notification } from '../features/notifications/types/notification.types';

export const authClient = createAuthClient({
  baseURL: API_BASE_URL,
  plugins: [
    emailOTPClient(),
    twoFactorClient({
      onTwoFactorRedirect() {
        window.location.href = '/two-factor';
      },
    }),
    passkeyClient(),
  ],
});

export const signIn = authClient.signIn;
export const signUp = authClient.signUp;
export const twoFactor = authClient.twoFactor;
export const passkey = authClient.passkey;
export const signOut = async () => {
  if (isDemoMode()) { exitDemo(); return { data: null }; }
  return authApi.logout();
};

// A presentation hint only. AppViewer still verifies the session.
export type SessionHint = 'signed-in' | 'signed-out';
const sessionHintKey = 'heshel:session-hint';

export function getSessionHint(): SessionHint | null {
  try {
    const hint = localStorage.getItem(sessionHintKey);
    return hint === 'signed-in' || hint === 'signed-out' ? hint : null;
  } catch {
    return null;
  }
}

export function storeSessionHint(hint: SessionHint) {
  try {
    localStorage.setItem(sessionHintKey, hint);
  } catch {
    // Session verification still works when storage is unavailable.
  }
}

export const SessionContext = createContext<{
  data: SessionData | null;
  isPending: boolean;
  hint: SessionHint | null;
  checkFailed: boolean;
  notifications: Notification[] | null;
  refetch: () => Promise<void>;
}>({ data: null, isPending: true, hint: null, checkFailed: false, notifications: null, refetch: async () => {} });

export const useSession = () => useContext(SessionContext);

// Custom API Auth Helpers
export const authApi = {
  signup: async (payload: { name: string; email: string; password: string }) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to create account.');
    return json;
  },

  verifyOTP: async (payload: { email: string; otp: string }) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to verify code.');
    const user = json.data?.user || json.user;
    return {
      ...json,
      user,
      data: json.data || json,
    };
  },

  resendOTP: async (email: string) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/resend-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to resend code.');
    return json;
  },

  forgotPassword: async (email: string) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to request password reset code.');
    return json;
  },

  resetPassword: async (payload: { email: string; otp: string; password: string }) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to reset password.');
    return json;
  },

  login: async (payload: { email: string; password: string }) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (res.status === 403 && (json.data?.requiresVerification || json.requiresVerification)) {
      return {
        ...json,
        requiresVerification: true,
      };
    }
    if (json.data?.twoFactorRedirect || json.twoFactorRedirect) {
      return {
        ...json,
        twoFactorRedirect: true,
        twoFactorMethods: json.data?.twoFactorMethods || json.twoFactorMethods || ['otp'],
      };
    }
    if (!res.ok) throw new Error(json.message || 'Invalid email or password.');
    const user = json.data?.user || json.user;
    const token = json.data?.token || json.token;
    return {
      ...json,
      user,
      token,
      data: json.data || json,
    };
  },

  logout: async () => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Couldn’t sign out. Try again.');
    return json;
  },

  getMe: async () => {
    if (isDemoMode()) return getDemoSession().user;
    try {
      const { data } = await apolloClient.query<{ me: SessionData["user"] | null }>({
        query: ME_QUERY,
        fetchPolicy: 'network-only',
      });
      return data?.me || null;
    } catch {
      return null;
    }
  },

  changePassword: async (payload: { currentPassword: string; newPassword: string }, token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to change password.');
    return json;
  },

  getTwoFactorStatus: async (token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/two-factor/status`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
    });
    const json = await res.json();
    if (!res.ok || typeof json.data?.twoFactorEnabled !== 'boolean') {
      throw new Error(json.message || 'Could not check two-factor authentication.');
    }
    return json.data;
  },

  enableEmailOtp: async (password: string, token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/two-factor/enable-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ password }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to enable Email OTP.');
    return json.data || json;
  },

  disableEmailOtp: async (password: string, token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/two-factor/disable-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ password }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to disable Email OTP.');
    return json.data || json;
  },

  disableTotp: async (password: string, token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/two-factor/disable-totp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ password }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to remove Authenticator App.');
    return json.data || json;
  },

  confirmTotp: async (token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/two-factor/confirm-totp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to confirm authenticator setup.');
    return json.data || json;
  },

  disableAllTwoFactor: async (password: string, token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/two-factor/disable-all`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ password }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to turn off two-factor authentication.');
    return json.data || json;
  },

  listPasskeys: async (token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/auth/passkey/list-user-passkeys`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Couldn’t load passkeys.');
    return Array.isArray(json) ? json : json?.data || [];
  },

  deletePasskey: async (id: string, token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/auth/passkey/delete-passkey`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ id }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to remove passkey.');
    return json;
  },

  getSessions: async (token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/sessions`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to load active sessions.');
    return json.data || [];
  },

  revokeOtherSessions: async (token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/sessions/revoke-others`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to revoke other sessions.');
    return json;
  },

  revokeSession: async (sessionId: string, token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/sessions/${sessionId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to revoke session.');
    return json.data || json;
  },

  getOwnedGroupsForClosure: async (token?: string | null): Promise<{ name: string; slug: string; status: string }[]> => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/account-management/owned-groups`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    const json = await res.json();
    if (!res.ok || !Array.isArray(json.data)) throw new Error(json.message || 'Couldn’t check group ownership.');
    return json.data;
  },

  deactivateAccount: async (payload: { password: string }, token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/deactivate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to deactivate account.');
    return json;
  },

  deleteAccount: async (payload: { password: string }, token?: string | null) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/delete-account`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      throw Object.assign(new Error(json.message || 'Couldn’t close your account.'), { status: res.status });
    }
    return json;
  },
};
