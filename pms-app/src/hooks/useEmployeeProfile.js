import { useCallback, useEffect, useState } from 'react';
import { getProfile } from '../services/profileService';

export const useEmployeeProfile = (employeeCode = 'me') => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchProfile = useCallback(async () => {
    if (!employeeCode) return;
    setLoading(true);
    try {
      const data = await getProfile(employeeCode);
      setProfile(data);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [employeeCode]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  return { profile, loading, error, refresh: fetchProfile };
};
