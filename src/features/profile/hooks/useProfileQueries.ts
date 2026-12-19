import { useQuery, useQueryClient } from '@tanstack/react-query';
import { profileApi } from '../api/profile.api';
import { isDemoMode } from '../../../lib/demo/demo-store';
import { authApi, useSession } from '../../../lib/auth-client';

export const PROFILE_QUERY_KEY = 'userProfile';
export const profileQueryKey = (targetId: string, viewerId?: string) => [PROFILE_QUERY_KEY, targetId, viewerId ?? null] as const;
export const TWO_FACTOR_QUERY_KEY = 'twoFactorStatus';
export const PASSKEYS_QUERY_KEY = 'userPasskeys';

export function useUserProfileQuery(
  userId: string = 'me',
  token?: string | null,
  options?: { enabled?: boolean }
) {
  const { data: session } = useSession();
  return useQuery({
    queryKey: profileQueryKey(userId, session?.user.id),
    queryFn: () => profileApi.getUserProfile(userId, token),
    enabled: options?.enabled ?? Boolean(userId),
    staleTime: 10 * 60 * 1000, // 10 minutes fresh
    gcTime: 15 * 60 * 1000,    // 15 minutes in memory
  });
}

export function useTwoFactorStatusQuery(token?: string | null) {
  const { data: session } = useSession();
  const accountId = session?.user.id;
  return useQuery({
    queryKey: [TWO_FACTOR_QUERY_KEY, accountId],
    queryFn: () => authApi.getTwoFactorStatus(token),
    enabled: Boolean(accountId) && !isDemoMode(),
    staleTime: 10 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
}

export function usePasskeysQuery(token?: string | null) {
  const { data: session } = useSession();
  const accountId = session?.user.id;
  return useQuery({
    queryKey: [PASSKEYS_QUERY_KEY, accountId],
    enabled: Boolean(accountId) && !isDemoMode(),
    queryFn: () => authApi.listPasskeys(token),
    staleTime: 10 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
}

export function useInvalidateProfileQueries() {
  const queryClient = useQueryClient();
  return {
    invalidateProfile: (userId?: string) => {
      if (userId) {
        queryClient.invalidateQueries({ queryKey: [PROFILE_QUERY_KEY, userId] });
      } else {
        queryClient.invalidateQueries({ queryKey: [PROFILE_QUERY_KEY] });
      }
    },
    invalidateTwoFactor: () => {
      queryClient.invalidateQueries({ queryKey: [TWO_FACTOR_QUERY_KEY] });
    },
    invalidatePasskeys: () => {
      queryClient.invalidateQueries({ queryKey: [PASSKEYS_QUERY_KEY] });
    },
  };
}
