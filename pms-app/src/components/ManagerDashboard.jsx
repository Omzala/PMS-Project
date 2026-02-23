// src/components/ManagerDashboard.jsx
import { useCallback, useState } from 'react';
import { Bell, Menu, X } from 'lucide-react';
import Sidebar from '../components/shared/Sidebar';
import UserProfileDropdown from '../components/shared/UserProfileDropdown';
import { DashboardPage } from '../pages/hod/DashboardPage';
import { KRAsPage } from '../pages/hod/KRAsPage';
import { AssignKRA } from '../pages/hod/AssignKRA';
// KPIsPage removed; managed within KRAs
import { ReviewsPage } from '../pages/hod/ReviewsPage';
import { DepartmentsPage } from '../pages/hod/DepartmentsPage.jsx';
import { EmployeesPage } from '../pages/hod/EmployeesPage';
import { TasksPage } from '../pages/hod/TasksPage';
import { AnalyticsPage } from '../pages/hod/AnalyticsPage';
import { ExportPage } from '../pages/hod/ExportPage';
import { NotificationsPage } from '../pages/hod/NotificationsPage';
import ProfilePage from '../components/shared/ProfilePage';
import CalendarPage from '../pages/shared/CalendarPage';
import useUnreadNotificationsCount from '../hooks/useUnreadNotificationsCount';
import { notificationsAPI } from '../services/api';

const ManagerDashboard = ({ user, onLogout }) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [navigationParams, setNavigationParams] = useState({});

  const {
    unreadCount: unreadNotifications,
    setUnreadCount: setUnreadNotifications,
    refreshUnreadCount: refreshUnreadNotifications,
  } = useUnreadNotificationsCount(notificationsAPI.listHod);

  const handleUnreadCountChange = useCallback(
    (nextCount) => {
      if (typeof nextCount === 'number' && nextCount >= 0) {
        setUnreadNotifications(nextCount);
      } else {
        refreshUnreadNotifications();
      }
    },
    [refreshUnreadNotifications, setUnreadNotifications]
  );

  const pageComponents = {
    dashboard: DashboardPage,
    kras: KRAsPage,
    krasAssign: AssignKRA,
    // kpis: KPIsPage, // removed
    reviews: ReviewsPage,
    departments: DepartmentsPage,
    employees: EmployeesPage,
    tasks: TasksPage,
    analytics: AnalyticsPage,
    calendar: CalendarPage,
    export: ExportPage,
    notifications: NotificationsPage,
    profile: ProfilePage,
  };

  const PageComponent = pageComponents[currentPage] || DashboardPage;

  const pageTitles = {
    dashboard: { title: 'Dashboard', subtitle: 'Welcome back, Manager' },
    kras: { title: 'KRAs', subtitle: 'Key Result Areas' },
    krasAssign: { title: 'Assign KRAs', subtitle: 'Select KRAs and KPIs for employees' },
    // kpis: { title: 'KPIs', subtitle: 'Key Performance Indicators' },
    reviews: { title: 'Reviews', subtitle: 'Performance Reviews' },
    departments: { title: 'Departments', subtitle: 'Department Management' },
    employees: { title: 'Employees', subtitle: 'Employee Management' },
    tasks: { title: 'Tasks', subtitle: 'Task Management' },
    analytics: { title: 'Analytics', subtitle: 'Performance Analytics' },
    calendar: { title: 'Calendar', subtitle: 'Coordinate tasks, KRAs, and KPIs' },
    export: { title: 'Export', subtitle: 'Download team data' },
    notifications: { title: 'Notifications', subtitle: 'All Notifications' },
    profile: { title: 'My Profile', subtitle: 'Manage your profile information' },
  };

  const currentPageInfo = pageTitles[currentPage] || pageTitles.dashboard;

  const handleNavigation = (page, params = {}) => {
    console.log('Navigating to:', page);
    setCurrentPage(page);
    setNavigationParams(params);
    setIsMobileMenuOpen(false);
  };

  return (
    <div className="flex h-screen neo-shell">
      {/* Mobile Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/40 z-40 lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`
        fixed lg:static inset-y-0 left-0 z-50
        transform transition-transform duration-300 ease-in-out
        ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
        lg:translate-x-0
      `}>
        <Sidebar 
          isCollapsed={isCollapsed}
          setIsCollapsed={setIsCollapsed}
          currentPage={currentPage}
          onNavigate={handleNavigation}
          userRole="manager"
          notificationsCount={unreadNotifications}
        />
      </div>

      <div className="flex-1 flex flex-col min-w-0 w-full lg:w-auto">
        {/* Header */}
        <header className="px-4 lg:px-6 pt-0 lg:pt-0 sticky top-0 z-30">
          <div className="neo-panel p-3 lg:p-5" style={{ overflow: 'visible' }}>
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {/* Mobile Menu Button */}
                  <button 
                    onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                    className="lg:hidden p-2 rounded-2xl bg-white border border-[#e5dccc] text-[#1c2d59] hover:border-[#d5d1c2] shadow-sm transition"
                  >
                    {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
                  </button>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#8c94ae]">Welcome back</p>
                    <h1 className="text-xl lg:text-2xl font-black text-[#1c2d59]">{currentPageInfo.title}</h1>
                    <p className="text-xs text-[#8c94ae]">{currentPageInfo.subtitle}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => handleNavigation('notifications')}
                    className="relative p-2 rounded-full bg-white border border-[#e5dccc] hover:border-[#d5d1c2] text-[#1c2d59] transition shadow-sm"
                  >
                    <Bell size={20} />
                    {unreadNotifications > 0 && (
                      <span className="absolute -top-1 -right-1 bg-[#ff8c6a] text-white text-[10px] rounded-full min-w-[20px] h-5 px-1 flex items-center justify-center">
                        {unreadNotifications}
                      </span>
                    )}
                  </button>

                  {/* User Profile Dropdown */}
                  <div className="relative z-40">
                    <UserProfileDropdown 
                      user={user} 
                      onLogout={onLogout} 
                      onNavigate={handleNavigation}
                    />
                  </div>
                </div>
              </div>

            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 overflow-hidden" data-dashboard-scroll="true">
          <div className="px-4 lg:px-6 pt-4 lg:pt-6 pb-0 lg:pb-0 h-full flex">
            <div className="neo-panel p-4 lg:p-8 h-full flex-1 flex flex-col gap-6 overflow-hidden">
              <div className="space-y-6 flex-1 overflow-auto scrollbar-hide">
                {currentPage === 'profile' ? (
                  <ProfilePage currentUser="manager" />
                ) : (
                  <PageComponent
                    user={user}
                    onNavigate={handleNavigation}
                    navigationParams={navigationParams}
                    onUnreadCountChange={handleUnreadCountChange}
                    layout={currentPage === 'calendar' ? 'hod' : undefined}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ManagerDashboard;
