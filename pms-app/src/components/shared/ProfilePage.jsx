import { useState, useMemo, useEffect } from 'react';
import { User, Phone, MapPin, Calendar, Briefcase, Building, Star, Target, Loader } from 'lucide-react';
import { useEmployeeProfile } from '../../hooks/useEmployeeProfile';
import { getProfileDetails } from '../../services/profileService';

const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:5001';

const buildAssetUrl = (url) => {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  return `${API_BASE}${url}`;
};

const buildProfileSnapshot = (profile, overrides = {}) => {
  if (!profile) return null;
  const personal = profile.personalInfo || {};
  const contact = profile.contactInfo || {};
  const performance = profile.performance || {};
  const extra = overrides || {};
  const name =
    personal.name ||
    personal.fullName ||
    `${profile.firstName || ''} ${profile.lastName || ''}`.trim();

  const goals = Array.isArray(performance.goals) ? performance.goals : [];
  const fallbackGoalsCompleted = goals.filter(
    (goal) => goal.status === 'completed'
  ).length;
  const fallbackGoalsTotal = goals.length;

  return {
    name: name || 'Name not available',
    employeeId:
      extra.employeeCode ||
      personal.employeeId ||
      personal.employeeCode ||
      profile.employeeCode ||
      '',
    role:
      extra.role ||
      personal.role ||
      personal.roleTitle ||
      profile.designation ||
      profile.roleId?.name ||
      '',
    department:
      extra.department || personal.department || profile.departmentId?.name || '',
    reportingManager:
      extra.reportingManager ||
      personal.reportingManager ||
      (profile.managerId
        ? `${profile.managerId.firstName || ''} ${profile.managerId.lastName || ''
          }`.trim()
        : ''),
    joiningDate: personal.joiningDate || profile.joinedAt || null,
    workLocation: extra.workLocation || personal.workLocation || '',
    gender: extra.gender || personal.gender || '',
    email: extra.email || contact.email || profile.email || '',
    phone: extra.phone || contact.phone || profile.phone || '',
    alternatePhone: extra.alternatePhone || contact.alternatePhone || '',
    address: extra.address || contact.address || '',
    currentRating: Number(performance.currentRating ?? 0),
    goalsCompleted:
      Number(performance.goalsCompleted) || fallbackGoalsCompleted || 0,
    totalGoals: Number(performance.totalGoals) || fallbackGoalsTotal || 0,
    feedback: performance.feedback || '',
  };
};

const renderStars = (rating) => {
  const safeRating = Math.max(0, Math.min(5, Number(rating) || 0));
  return (
    <div className="flex gap-0.5 items-center">
      {[...Array(5)].map((_, i) => (
        <Star
          key={i}
          size={14}
          className={
            i < Math.floor(safeRating)
              ? 'text-yellow-400 fill-current'
              : 'text-gray-300'
          }
        />
      ))}
      <span className="text-sm font-medium text-gray-700 ml-1">
        {safeRating.toFixed(1)}/5
      </span>
    </div>
  );
};

const InfoItem = ({ label, value }) => (
  <div className="space-y-1">
    <p className="text-xs uppercase tracking-wide text-gray-500">{label}</p>
    <p className="text-sm font-semibold text-gray-900 break-words">
      {value || 'Not set'}
    </p>
  </div>
);

const SectionCard = ({ title, icon: Icon, children }) => (
  <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-4">
    <div className="flex items-center gap-2">
      <Icon size={20} className="text-blue-600" />
      <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
    </div>
    {children}
  </div>
);

export const ProfilePage = ({ profileId = 'me', currentUser = 'employee' }) => {
  const storedUser = JSON.parse(localStorage.getItem('pms_user') || '{}');
  const fallbackIdentifier =
    storedUser?.employeeCode ||
    storedUser?.personalInfo?.employeeCode ||
    storedUser?._id ||
    'me';
  const targetProfileId = profileId || 'me';
  const isOwnProfile =
    targetProfileId === 'me' ||
    targetProfileId === fallbackIdentifier ||
    targetProfileId === storedUser?._id;
  const profileIdentifier = isOwnProfile ? 'me' : targetProfileId;

  const { profile, loading, error, refresh } =
    useEmployeeProfile(profileIdentifier);
  const [profileDetailsExtras, setProfileDetailsExtras] = useState(null);
  const [detailsError, setDetailsError] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setDetailsLoading(true);
    setDetailsError(null);

    getProfileDetails(profileIdentifier)
      .then((data) => {
        if (cancelled) return;
        setProfileDetailsExtras(data?.data ?? data);
      })
      .catch((err) => {
        if (cancelled) return;
        setDetailsError(err);
        setProfileDetailsExtras(null);
      })
      .finally(() => {
        if (!cancelled) {
          setDetailsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [profileIdentifier]);

  const profileDetails = useMemo(
    () => buildProfileSnapshot(profile, profileDetailsExtras),
    [profile, profileDetailsExtras]
  );
  const profilePhoto = buildAssetUrl(profile?.settings?.profile?.avatar);
  const goalsPercent =
    profileDetails && profileDetails.totalGoals > 0
      ? Math.min(
        100,
        Math.round(
          (profileDetails.goalsCompleted / profileDetails.totalGoals) * 100
        )
      )
      : 0;

  const initials = useMemo(() => {
    if (!profileDetails?.name) return 'NA';
    const parts = profileDetails.name.trim().split(/\s+/);
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [profileDetails]);

  const pageTitle =
    currentUser === 'admin'
      ? 'Admin Profile'
      : currentUser === 'manager'
        ? 'Manager Profile'
        : 'My Profile';

  if (loading && !profileDetails) {
    return (
      <div className="flex-1 bg-gray-50 overflow-auto p-4 lg:p-6">
        <div className="flex items-center justify-center h-64 text-gray-600">
          <Loader className="w-6 h-6 mr-2 animate-spin" />
          Loading profile...
        </div>
      </div>
    );
  }

  if (!loading && error && !profileDetails) {
    return (
      <div className="flex-1 bg-gray-50 overflow-auto p-4 lg:p-6">
        <div className="max-w-xl mx-auto bg-red-50 border border-red-200 rounded-xl p-6 text-red-700">
          <p className="font-semibold mb-2">Unable to load profile</p>
          <p className="text-sm mb-4">
            {error?.message || 'Something went wrong while loading your profile.'}
          </p>
          <button
            onClick={refresh}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  if (!profileDetails) {
    return null;
  }

  return (
    <div className="flex-1 bg-gray-50 overflow-auto p-4 sm:p-6">
      <div className="max-w-7xl mx-auto w-full space-y-6">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium text-blue-600">{pageTitle}</p>
          <h1 className="text-3xl font-bold text-gray-900">Profile Overview</h1>
          <p className="text-sm text-gray-500">
            This information is synced directly from the employee record and is read-only on this view.
          </p>
          {detailsLoading && !detailsError && (
            <p className="text-xs text-gray-400">Loading additional profile details...</p>
          )}
        </div>

        {detailsError && (
          <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 px-4 py-3 rounded-xl text-sm">
            Could not load extended profile details. {detailsError.message || 'Please try again.'}
          </div>
        )}

        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 flex flex-col gap-6 lg:flex-row lg:items-center">
          <div className="flex items-center gap-4 flex-1">
            <div className="relative">
              <div className="w-20 h-20 rounded-2xl bg-blue-100 flex items-center justify-center text-blue-700 text-2xl font-semibold">
                {profilePhoto ? (
                  <img
                    src={profilePhoto}
                    alt={profileDetails.name}
                    className="w-20 h-20 rounded-2xl object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
            </div>
            <div>
              <p className="text-sm text-gray-500">{profileDetails.employeeId}</p>
              <h2 className="text-2xl font-bold text-gray-900">
                {profileDetails.name}
              </h2>
              <p className="text-gray-600">{profileDetails.role || 'Role not set'}</p>
              <div className="flex flex-wrap gap-3 mt-3 text-sm text-gray-600">
                <span className="inline-flex items-center gap-1">
                  <Building size={16} className="text-purple-500" />
                  {profileDetails.department || 'Department not set'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Briefcase size={16} className="text-blue-500" />
                  {profileDetails.reportingManager || 'Manager not set'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar size={16} className="text-green-500" />
                  {profileDetails.joiningDate
                    ? new Date(profileDetails.joiningDate).toLocaleDateString()
                    : 'Joining date not set'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin size={16} className="text-red-500" />
                  {profileDetails.workLocation || 'Work location not set'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SectionCard title="Contact Information" icon={Phone}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InfoItem label="Email Address" value={profileDetails.email} />
              <InfoItem label="Primary Phone" value={profileDetails.phone} />
              <InfoItem
                label="Alternate Phone"
                value={profileDetails.alternatePhone}
              />
              <InfoItem label="Address" value={profileDetails.address} />
            </div>
          </SectionCard>

          <SectionCard title="Personal Details" icon={User}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InfoItem label="Gender" value={profileDetails.gender} />
              <InfoItem label="Work Location" value={profileDetails.workLocation} />
              <InfoItem label="Reporting Manager" value={profileDetails.reportingManager} />
              <InfoItem
                label="Department"
                value={profileDetails.department}
              />
            </div>
          </SectionCard>
        </div>

        <SectionCard title="Performance Snapshot" icon={Target}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-gray-50 rounded-xl p-4 flex flex-col gap-2">
              <p className="text-sm font-medium text-gray-500">Monthly Rating</p>
              <div className="text-3xl font-bold text-gray-900">
                {profileDetails.currentRating.toFixed(1)}
              </div>
              {renderStars(profileDetails.currentRating)}
            </div>
            <div className="bg-gray-50 rounded-xl p-4 flex flex-col gap-2 md:col-span-2">
              <div className="flex items-center justify-between text-sm font-medium text-gray-700">
                <span>Goals completed</span>
                <span>
                  {profileDetails.goalsCompleted}/{profileDetails.totalGoals}
                </span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full"
                  style={{ width: `${goalsPercent}%` }}
                />
              </div>
              <p className="text-xs text-gray-500">
                Latest activity updates automatically from the performance system.
              </p>
            </div>
          </div>
          {profileDetails.feedback && (
            <div className="mt-4 bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-sm font-semibold text-gray-800 mb-1">
                Manager Feedback
              </p>
              <p className="text-sm text-gray-600">{profileDetails.feedback}</p>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
};

export default ProfilePage;
