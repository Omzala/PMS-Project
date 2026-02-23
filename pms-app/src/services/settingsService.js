import api, { handleAPIError } from './api';

const unwrap = async (promise, fallback = 'Request failed') => {
  try {
    const response = await promise;
    return response.data;
  } catch (error) {
    throw new Error(handleAPIError(error) || fallback);
  }
};

export const getAdminSettings = () =>
  unwrap(api.get('/settings/admin'), 'Failed to load admin settings');

export const updateAdminSettings = (payload) =>
  unwrap(
    api.put('/settings/admin', payload),
    'Failed to update admin settings'
  );

export const getManagerSettings = () =>
  unwrap(api.get('/settings/manager'), 'Failed to load manager settings');

export const updateManagerSettings = (payload) =>
  unwrap(
    api.put('/settings/manager', payload),
    'Failed to update manager settings'
  );

export const getEmployeeSettings = () =>
  unwrap(api.get('/settings/employee'), 'Failed to load team member settings');

export const updateEmployeeSettings = (payload) =>
  unwrap(
    api.put('/settings/employee', payload),
    'Failed to update team member settings'
  );

export const getSharedSettings = () =>
  unwrap(api.get('/settings/shared'), 'Failed to load shared settings');

export const updateSharedSettings = (payload) =>
  unwrap(
    api.put('/settings/shared', payload),
    'Failed to update shared settings'
  );
