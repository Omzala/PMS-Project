import UserDropdown from './UserProfileDropdown';

// Shared header bar styled to match the new UI shell
const Header = ({ user, onLogout, onNavigate, title = 'Overview', subtitle }) => {
  return (
    <header className="bg-white/90 backdrop-blur border-b border-[#e6e9f5] shadow-sm">
      <div className="flex items-center justify-between px-6 py-4">
        <div className="space-y-1">
          <div className="text-xl font-semibold text-[#0f172a]">{title}</div>
          {subtitle && <div className="text-sm text-[#7c8aa8]">{subtitle}</div>}
        </div>
        <UserDropdown user={user} onLogout={onLogout} onNavigate={onNavigate} />
      </div>
    </header>
  );
};

export default Header;
