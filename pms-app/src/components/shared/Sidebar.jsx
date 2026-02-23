// src/components/Sidebar.jsx
import {
  LayoutDashboard,
  Target,
  MessageSquare,
  Users,
  Building2,
  ListTodo,
  BarChart3,
  Download,
  Bell,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
} from 'lucide-react';

const Sidebar = ({
  isCollapsed,
  setIsCollapsed,
  currentPage,
  onNavigate,
  userRole = 'admin',
  notificationsCount = 0,
}) => {
  const notificationsBadge = notificationsCount > 0 ? notificationsCount : null;

  // Admin menu items
  const adminMenuItems = [
    { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { id: 'reviews', icon: MessageSquare, label: 'Reviews' },
    { id: 'departments', icon: Building2, label: 'Departments' },
    { id: 'employees', icon: Users, label: 'Team Members' },
    { id: 'analytics', icon: BarChart3, label: 'Analytics' },
    { id: 'calendar', icon: CalendarDays, label: 'Calendar' },
    { id: 'export', icon: Download, label: 'Export' },
    { id: 'notifications', icon: Bell, label: 'Notifications', badge: notificationsBadge },
  ];

  // Manager menu items (HOD)
  const managerMenuItems = [
    { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { id: 'kras', icon: Target, label: 'KRAs' },
    { id: 'reviews', icon: MessageSquare, label: 'Reviews' },
    { id: 'departments', icon: Building2, label: 'Departments' },
    { id: 'employees', icon: Users, label: 'Team Members' },
    { id: 'tasks', icon: ListTodo, label: 'Tasks' },
    { id: 'analytics', icon: BarChart3, label: 'Analytics' },
    { id: 'calendar', icon: CalendarDays, label: 'Calendar' },
    { id: 'export', icon: Download, label: 'Export' },
    { id: 'notifications', icon: Bell, label: 'Notifications', badge: notificationsBadge },
  ];

  // Employee menu items
  const employeeMenuItems = [
    { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { id: 'kras', icon: Target, label: 'KRAs' },
    { id: 'reviews', icon: MessageSquare, label: 'Reviews' },
    { id: 'tasks', icon: ListTodo, label: 'Tasks' },
    { id: 'calendar', icon: CalendarDays, label: 'Calendar' },
    { id: 'notifications', icon: Bell, label: 'Notifications', badge: notificationsBadge },
  ];

  const getMenuItems = () => {
    switch (userRole) {
      case 'admin':
        return adminMenuItems;
      case 'manager':
        return managerMenuItems;
      case 'employee':
        return employeeMenuItems;
      default:
        return adminMenuItems;
    }
  };

  const menuItems = getMenuItems();

  return (
    <div
      className={`flex-shrink-0 flex flex-col h-full transition-all duration-300 ${isCollapsed ? 'w-24' : 'w-72'
        } rounded-r-[28px]`}
      style={{
        background: 'rgba(255,255,255,0.88)',
        borderRight: '1px solid rgba(215,222,238,0.7)',
        boxShadow: '4px 0 18px rgba(16,24,40,0.08)',
        backdropFilter: 'blur(4px)',
      }}
    >
      {/* Brand */}
      <div className="px-5 pt-3 pb-2 flex items-center justify-between gap-3">
        <div className={`flex items-center gap-3 ${isCollapsed ? 'justify-center w-full' : 'w-full pr-2'}`}>
          <div
            className="rounded-xl bg-transparent flex items-center justify-center overflow-hidden p-0 mb-6 mx-auto"
            style={{ height: isCollapsed ? '90px' : '90px', width: isCollapsed ? '100px' : '230px' }}
          >
            <img
              src={
                isCollapsed
                  ? 'https://ik.imagekit.io/1rs0mzzlk/Asset%205.png?updatedAt=1759651615218'
                  : 'https://ik.imagekit.io/1rs0mzzlk/KANAN%20LOGO.png?updatedAt=1759653336381'
              }
              alt="Logo"
              className="h-full w-full object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
                e.currentTarget.parentElement.textContent = 'K';
              }}
            />
          </div>
        </div>
      </div>

      {/* Navigation Items */}
      <nav className="flex-1 px-4 space-y-2 overflow-y-auto pb-6 scrollbar-hide">
        {menuItems.map((item) => {
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`
                group relative w-full flex items-center ${isCollapsed ? 'justify-center' : 'justify-start'} gap-4
                px-3 py-3 rounded-2xl transition-all duration-200 border border-transparent
                ${isActive ? 'bg-[#f4f6ff] text-[#0f1d3b] shadow-lg shadow-[rgba(16,24,40,0.1)] border-[#d8e1ff]' : 'text-[#0f1d3b]/80 hover:bg-[#f7f8fd] hover:border-[#e2e6f0]'}
              `}
              title={isCollapsed ? item.label : ''}
            >
              <item.icon size={20} className={`${isActive ? 'text-[#2e4bff]' : 'text-[#0f1d3b]/70'}`} />

              {!isCollapsed && (
                <div className="flex items-center justify-between flex-1 min-w-0">
                  <span className="text-sm font-semibold truncate">{item.label}</span>
                  {item.badge && (
                    <span
                      className={`text-[11px] font-bold px-2 py-1 rounded-full border ${isActive ? 'bg-white text-[#2e4bff] border-[#d8e1ff]' : 'bg-[#2e4bff] text-white border-[#2e4bff]'
                        }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
              )}

              {isCollapsed && item.badge && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#ef4444] rounded-full"></span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Collapse control */}
      <div className="px-4 pb-8 flex-shrink-0">
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={`
            w-full flex items-center ${isCollapsed ? 'justify-center' : 'justify-start'} gap-4
            px-3 py-3 rounded-2xl transition-all duration-200 border border-transparent
            text-[#0f1d3b]/80 hover:bg-[#f7f8fd] hover:border-[#e2e6f0] shadow-sm
          `}
          title={isCollapsed ? 'Expand' : 'Collapse'}
        >
          {isCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} className="text-[#0f1d3b]" />}
          {!isCollapsed && <span className="text-sm font-semibold text-[#0f1d3b]">Collapse</span>}
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
