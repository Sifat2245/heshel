import apiClient from "../../../lib/api-client";
import { apolloClient } from "../../../lib/graphql/client";
import {
  USER_PROFILE_QUERY,
  USER_PREFERENCES_QUERY,
} from "../../../lib/graphql/queries";
import {
  UPDATE_PROFILE_MUTATION,
  UPDATE_PREFERENCES_MUTATION,
} from "../../../lib/mutations/profile.mutations";
import { TOGGLE_FOLLOW_MUTATION } from "../../../lib/mutations/user.mutations";
import {
  UserProfile,
  UpdateProfilePayload,
  UpdateBioPayload,
} from "../types/profile.types";

interface ProfilePreferences {
  id: string;
  theme: string;
  locale: string;
  timezone: string;
  defaultPostAudience: string;
  friendRequestPolicy: string;
  messagePolicy: string;
  twoFactorEnabled?: boolean;
  highQualityUploads: boolean;
  hdrVideo: boolean;
  autoplay: string;
  dataSaver: boolean;
  stepGalleryFullscreen: boolean;
  showNutritionOverlay: boolean;
  version?: number;
}

export const profileApi = {
  getUserProfile: async (
    userId: string,
    _token: string | null = null,
  ): Promise<UserProfile> => {
    const isMe = !userId || userId === "me";
    const { data } = await apolloClient.query<{ userProfile: UserProfile }>({
      query: USER_PROFILE_QUERY,
      variables: { id: isMe ? undefined : userId },
      fetchPolicy: "network-only",
    });
    return data?.userProfile;
  },

  updateProfile: async (
    profileData: UpdateProfilePayload,
    _token: string | null = null,
  ) => {
    const { data } = await apolloClient.mutate<{ updateProfile: UserProfile }>({
      mutation: UPDATE_PROFILE_MUTATION,
      variables: { input: profileData },
    });
    return { success: true, data: data?.updateProfile };
  },

  updateBio: async (bioData: UpdateBioPayload, _token: string | null = null) => {
    const { data } = await apolloClient.mutate<{ updateProfile: UserProfile }>({
      mutation: UPDATE_PROFILE_MUTATION,
      variables: { input: { bio: bioData.bio } },
    });
    return { success: true, data: data?.updateProfile };
  },

  getPreferences: async (_token: string | null = null) => {
    const { data } = await apolloClient.query<{ userPreferences: ProfilePreferences }>({
      query: USER_PREFERENCES_QUERY,
      fetchPolicy: "network-only",
    });
    return { success: true, data: data?.userPreferences };
  },

  updatePreferences: async (preferencesData: any, _token: string | null = null) => {
    const { data } = await apolloClient.mutate<{ updatePreferences: ProfilePreferences }>({
      mutation: UPDATE_PREFERENCES_MUTATION,
      variables: { input: preferencesData },
    });
    return { success: true, data: data?.updatePreferences };
  },

  toggleFollow: async (targetUserId: string, _token: string | null = null) => {
    const { data } = await apolloClient.mutate<{ toggleFollow: { isFollowing: boolean; followersCount: number } }>({
      mutation: TOGGLE_FOLLOW_MUTATION,
      variables: { targetUserId },
    });
    return { success: true, data: data?.toggleFollow };
  },

  uploadImage: async (
    file: File,
    token: string | null = null,
  ): Promise<any> => {
    const formData = new FormData();
    formData.append("image", file);
    return apiClient.upload("/api/upload/image", formData, { token });
  },
};

export default profileApi;
