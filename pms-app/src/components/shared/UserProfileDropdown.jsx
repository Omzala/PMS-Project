// src/components/shared/UserProfileDropdown.jsx
import { useState, useRef, useEffect } from 'react';
import {
  User, LogOut, ChevronDown,
} from 'lucide-react';

const UserProfileDropdown = ({ user, onLogout, onNavigate }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Handle click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Handle Escape key
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, []);

  const deriveNameParts = () => {
    const prioritized = [
      [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim(),
      user?.fullName,
      user?.personalInfo?.fullName,
      user?.name,
    ].filter(Boolean);

    if (prioritized.length) {
      return prioritized[0].trim().split(/\s+/);
    }

    if (user?.email) {
      return [user.email.split('@')[0]];
    }

    return ['User'];
  };

  const nameParts = deriveNameParts();
  const displayFirstName = user?.firstName || nameParts[0] || 'User';
  const displayLastName =
    user?.lastName || (nameParts.length > 1 ? nameParts[nameParts.length - 1] : '');
  const displayFullName =
    (nameParts.length ? nameParts.join(' ') : [displayFirstName, displayLastName].filter(Boolean).join(' ').trim()) ||
    displayFirstName;
  const initialsRaw = `${displayFirstName?.[0] || ''}${displayLastName?.[0] || ''}`.trim();
  const displayInitials =
    initialsRaw.length === 2
      ? initialsRaw.toUpperCase()
      : (displayFirstName?.substring(0, 2).toUpperCase() || 'U');

  // Get avatar color based on role
  const getAvatarColor = () => {
    switch (user?.role?.toLowerCase()) {
      case 'admin':
        return 'bg-blue-600';
      case 'manager':
        return 'bg-green-600';
      case 'employee':
        return 'bg-purple-600';
      default:
        return 'bg-gray-600';
    }
  };

  const handleLogout = () => {
    if (window.confirm('Are you sure you want to log out?')) {
      onLogout();
    }
  };

  const handleProfileClick = () => {
    console.log('Profile clicked - calling onNavigate with "profile"');
    if (onNavigate && typeof onNavigate === 'function') {
      onNavigate('profile');
    } else {
      console.error('onNavigate is not available');
    }
    setIsOpen(false);
  };

  const displayEmail = user?.email || 'user@example.com';
  const displayRole = user?.role || (user?.roleId?.name ?? 'user');
  const departmentName =
    user?.department?.name ||
    user?.departmentId?.name ||
    user?.departmentName ||
    null;
  const displayDepartment = departmentName;

  return (
    <div className="relative z-[9999]" ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-2 py-1 rounded-2xl bg-white border border-[#dce2f0] hover:border-[#cbd5ec] shadow-[0_8px_18px_rgba(16,24,40,0.12)] transition min-h-[44px] md:min-w-[220px] backdrop-blur-none"
        style={{ backdropFilter: 'none' }}
      >
        <div className={`shrink-0 w-10 h-10 min-w-[2.5rem] min-h-[2.5rem] ${getAvatarColor()} rounded-xl flex items-center justify-center shadow-[0_10px_25px_rgba(15,94,247,0.25)]`}>
          <span className="text-white font-bold text-sm leading-none tracking-wide uppercase">{displayInitials}</span>
        </div>
        <div className="hidden md:block text-left w-[165px]">
          <div className="text-sm font-semibold text-gray-900 truncate" title={displayFirstName}>
            {displayFirstName}
          </div>
          <div className="text-xs text-[#5c6580] capitalize truncate" title={displayRole}>
            {displayRole}
          </div>
          {displayDepartment && (
            <div className="text-xs text-[#7c849c] truncate" title={displayDepartment}>
              {displayDepartment}
            </div>
          )}
        </div>
        <ChevronDown size={16} className={`text-[#7c8aa8] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-3 w-72 max-w-[min(18rem,90vw)] bg-white rounded-2xl shadow-[0_18px_36px_rgba(16,24,40,0.16)] border border-[#dce2f0] py-3 z-50"
          style={{ backdropFilter: 'none' }}>
          {/* User Info Section */}
          <div className="px-4 pb-3 border-b border-[#e6e9f5]">
            <div className="flex items-center gap-3">
              <div className={`shrink-0 w-12 h-12 min-w-[3rem] min-h-[3rem] ${getAvatarColor()} rounded-xl flex items-center justify-center shadow-[0_10px_25px_rgba(15,94,247,0.25)]`}>
                <span className="text-white font-bold tracking-wide leading-none uppercase">{displayInitials}</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-gray-900 truncate" title={displayFullName}>
                  {displayFullName}
                </div>
                <div className="text-sm text-[#7c8aa8] break-words" title={displayEmail}>
                  {displayEmail}
                </div>
                {displayDepartment && (
                  <div className="text-xs text-[#9ca3af] truncate" title={displayDepartment}>
                    {displayDepartment}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Menu Items */}
          <div className="py-1">
            <button
              onClick={handleProfileClick}
              className="w-full px-4 py-3 text-left hover:bg-[#f6f8ff] flex items-center gap-3 text-gray-700 transition-colors rounded-xl"
            >
              <User size={18} className="text-[#0f5ef7]" />
              <div>
                <span className="text-sm font-medium">My Profile</span>
                <div className="text-xs text-[#7c8aa8]">View and edit profile</div>
              </div>
            </button>
          </div>

          {/* Logout Section */}
          <div className="border-t border-[#e6e9f5] pt-2">
            <button
              onClick={handleLogout}
              className="w-full px-4 py-3 text-left hover:bg-red-50 flex items-center gap-3 text-red-600 transition-colors rounded-xl"
            >
              <LogOut size={18} />
              <span className="text-sm font-medium">Log out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserProfileDropdown;
