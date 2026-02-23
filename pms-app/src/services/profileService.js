import api, { handleAPIError } from './api';

const unwrap = async (promise, fallbackMessage = 'Request failed') => {
  try {
    const response = await promise;
    return response.data;
  } catch (error) {
    throw new Error(handleAPIError(error) || fallbackMessage);
  }
};

export const getProfile = (userId = 'me') =>
  unwrap(api.get(`/profile/${userId}`), 'Failed to load profile');

export const updateProfile = (userId, payload) =>
  unwrap(
    api.put(`/profile/${userId}`, payload),
    'Failed to update profile information'
  );

export const getSettings = (userId = 'me') =>
  unwrap(api.get(`/settings/${userId}`), 'Failed to load profile settings');

export const updateSettings = (userId, payload) =>
  unwrap(
    api.put(`/settings/${userId}`, payload),
    'Failed to update settings'
  );

export const getProfileDetails = (userId = 'me') =>
  unwrap(
    api.get(`/users/profile-details/${userId}`),
    'Failed to load profile details'
  );

export const uploadAvatar = (file, userId = 'me') => {
  const formData = new FormData();
  formData.append('avatar', file);
  formData.append('userId', userId);

  return unwrap(
    api.post('/upload-avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
    'Failed to upload avatar'
  );
};
