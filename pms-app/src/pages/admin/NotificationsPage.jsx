import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Filter,
  Check,
  Loader2,
  RotateCw,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { notificationsAPI, handleAPIError } from '../../services/api';
import AdminPageShell, { AdminSection } from '../../components/shared/AdminPageShell';

const filters = ['All', 'Unread', 'Read', 'Reviews'];
const PAGE_SIZE = 50;

const parseTimestampValue = (rawValue) => {
  if (!rawValue) return null;
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [year, month, day] = trimmed.split('-').map((part) => Number(part));
      if ([year, month, day].some((value) => Number.isNaN(value))) return null;
      return new Date(year, month - 1, day);
    }
  }
  const parsed = new Date(rawValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
};

const getTimestampLabels = (timestamp) => {
  const base = parseTimestampValue(timestamp) || new Date();
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    return {
      timestamp: fallback.toISOString(),
      dateLabel: 'N/A',
      timeLabel: '',
    };
  }
  return {
    timestamp: base.toISOString(),
    dateLabel: base.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }),
    timeLabel: base
      .toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
      .toLowerCase(),
  };
};

const normalizeNotification = (notification) => {
  if (!notification) return null;
  const fallbackId =
    notification._id ||
    notification.id ||
    notification.data?.reviewId ||
    `${notification.type || 'notification'}-${notification.timestamp || Date.now()}`;
  const labels = getTimestampLabels(notification.timestamp || notification.createdAt);
  const data = notification.data || {};
  const employeeName = data.employeeName || 'Employee';
  const departmentName = data.departmentName || 'Department';

  return {
    ...notification,
    id: String(fallbackId),
    category: notification.category || 'Reviews',
    title: notification.title || `${employeeName}'s review update`,
    description:
      notification.description ||
      (data.completedAt
        ? `Completed on ${new Date(data.completedAt).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
          })}`
        : departmentName),
    timestamp: labels.timestamp,
    dateLabel: labels.dateLabel,
    timeLabel: labels.timeLabel,
    read: Boolean(notification.read),
    data: {
      ...data,
      employeeName,
      departmentName,
    },
  };
};

export const NotificationsPage = ({ onNavigate, onUnreadCountChange }) => {
  const [notifications, setNotifications] = useState([]);
  const [activeFilter, setActiveFilter] = useState('All');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);

  const loadNotifications = useCallback(async (showInitialLoader = false) => {
    setError('');
    if (showInitialLoader) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }

    try {
      const { data } = await notificationsAPI.listAdmin();
      const payload = data?.notifications ?? [];
      const normalized = payload.map(normalizeNotification).filter(Boolean);
      normalized.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      setNotifications(normalized);
    } catch (err) {
      setError(handleAPIError(err));
    } finally {
      if (showInitialLoader) {
        setIsLoading(false);
      }
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications(true);
  }, [loadNotifications]);

  const unreadCount = useMemo(
    () => notifications.filter((notification) => !notification.read).length,
    [notifications]
  );

  useEffect(() => {
    if (typeof onUnreadCountChange === 'function') {
      onUnreadCountChange(unreadCount);
    }
  }, [onUnreadCountChange, unreadCount]);

  const filteredNotifications = useMemo(() => {
    return notifications.filter((notification) => {
      if (activeFilter === 'Unread') return !notification.read;
      if (activeFilter === 'Read') return notification.read;
      if (['Reviews'].includes(activeFilter)) {
        return notification.category === activeFilter;
      }
      return true;
    });
  }, [notifications, activeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredNotifications.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedNotifications = filteredNotifications.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );
  const startRange = filteredNotifications.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endRange =
    filteredNotifications.length === 0
      ? 0
      : Math.min(filteredNotifications.length, currentPage * PAGE_SIZE);

  useEffect(() => {
    if (page !== currentPage) {
      setPage(currentPage);
    }
  }, [page, currentPage]);

  const persistReadState = useCallback(async (ids, shouldBeRead) => {
    const targetIds = (Array.isArray(ids) ? ids : [ids]).map(String).filter(Boolean);
    if (!targetIds.length) return;

    const idSet = new Set(targetIds);
    setNotifications((prev) =>
      prev.map((notification) =>
        idSet.has(notification.id) ? { ...notification, read: shouldBeRead } : notification
      )
    );

    try {
      if (shouldBeRead) {
        await notificationsAPI.markRead(targetIds);
      } else {
        await notificationsAPI.markUnread(targetIds);
      }
    } catch (err) {
      setError(handleAPIError(err));
      setNotifications((prev) =>
        prev.map((notification) =>
          idSet.has(notification.id) ? { ...notification, read: !shouldBeRead } : notification
        )
      );
    }
  }, []);

  const markAsRead = (id) => {
    if (!id) return;
    const notification = notifications.find((item) => item.id === id);
    if (notification?.read) return;
    persistReadState(id, true);
  };

  const toggleReadState = (notification) => {
    if (!notification?.id) return;
    persistReadState(notification.id, !notification.read);
  };

  const markAllAsRead = () => {
    const unreadIds = notifications.filter((notification) => !notification.read).map((n) => n.id);
    persistReadState(unreadIds, true);
  };

  const shouldShowField = (value, title = '') => {
    if (value === undefined || value === null) return false;
    if (typeof value === 'object') return true;
    const normalizedValue = String(value).trim();
    if (!normalizedValue) return false;
    const normalizedTitle =
      typeof title === 'string' ? title.toLowerCase() : String(title || '').toLowerCase();
    return !normalizedTitle.includes(normalizedValue.toLowerCase());
  };

  const getNotificationAction = useCallback(
    (notification) => {
      if (!notification?.data || typeof onNavigate !== 'function') return null;
      const data = notification.data;
      if (data.reviewId) {
        return {
          label: 'View review',
          onAction: () =>
            onNavigate('reviews', {
              reviewId: data.reviewId,
              employeeId: data.employeeId,
              employeeName: data.employeeName,
              departmentId: data.departmentId,
              departmentName: data.departmentName,
            }),
        };
      }
      return null;
    },
    [onNavigate]
  );

  const showEmptyState = !isLoading && filteredNotifications.length === 0;

  useEffect(() => {
    setPage(1);
  }, [activeFilter, notifications]);

  const headerDescription = isLoading
    ? 'Fetching admin alerts...'
    : unreadCount > 0
      ? `${unreadCount} unread notification${unreadCount !== 1 ? 's' : ''}`
      : 'All caught up!';

  const headerActions = (
    <div className="flex flex-wrap items-center gap-3">
      <button
        onClick={() => loadNotifications(false)}
        disabled={isRefreshing}
        className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold ${
          isRefreshing
            ? 'cursor-not-allowed border-gray-200 bg-gray-100 text-gray-500'
            : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
        }`}
      >
        <RotateCw className={isRefreshing ? 'animate-spin' : ''} size={16} />
        {isRefreshing ? 'Refreshing...' : 'Refresh'}
      </button>
      {unreadCount > 0 && (
        <button
          onClick={markAllAsRead}
          className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
        >
          <Check size={16} />
          Mark all as read
        </button>
      )}
    </div>
  );

  return (
    <AdminPageShell
      title="Notifications"
      subtitle="ADMIN PORTAL"
      description={headerDescription}
      icon={Bell}
      actions={headerActions}
    >
      {error && (
        <AdminSection>
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle size={16} />
            {error}
          </div>
        </AdminSection>
      )}

      <AdminSection className="space-y-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <div className="flex items-center gap-1 text-sm font-semibold text-gray-500">
            <Filter size={16} />
            Filter:
          </div>
          <div className="flex gap-1">
            {filters.map((filter) => (
              <button
                key={filter}
                onClick={() => setActiveFilter(filter)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                  activeFilter === filter
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {filter}
                {filter === 'Unread' && unreadCount > 0 && (
                  <span className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-xs text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {!isLoading && !showEmptyState && (
          <div className="flex flex-col gap-3 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Showing {startRange}-{endRange} of {filteredNotifications.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className={`inline-flex items-center justify-center rounded-full border px-3 py-1.5 ${
                  currentPage === 1
                    ? 'border-gray-200 text-gray-300'
                    : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                }`}
                aria-label="Previous page"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-xs font-semibold text-gray-500">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages || filteredNotifications.length === 0}
                className={`inline-flex items-center justify-center rounded-full border px-3 py-1.5 ${
                  currentPage === totalPages || filteredNotifications.length === 0
                    ? 'border-gray-200 text-gray-300'
                    : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                }`}
                aria-label="Next page"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </AdminSection>

      <AdminSection className="space-y-4">
        {isLoading ? (
          <div className="flex flex-col items-center gap-3 py-12 text-gray-500">
            <Loader2 size={32} className="animate-spin text-blue-600" />
            <p className="text-sm">Loading notifications...</p>
          </div>
        ) : showEmptyState ? (
          <div className="py-12 text-center">
            <Bell size={48} className="mx-auto mb-4 text-gray-400" />
            <h3 className="text-lg font-medium text-gray-900">No notifications</h3>
            <p className="text-sm text-gray-600">
              {activeFilter === 'Unread'
                ? "You're all caught up with unread notifications!"
                : 'No notifications found for this filter.'}
            </p>
          </div>
        ) : (
          paginatedNotifications.map((notification) => (
            <div
              key={notification.id}
              className={`rounded-2xl border p-4 transition ${
                notification.read ? 'border-gray-200 bg-white' : 'border-blue-200 bg-blue-50'
              }`}
              onClick={() => markAsRead(notification.id)}
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                      {notification.category || 'Update'}
                    </p>
                    <h3 className="text-base font-semibold text-gray-900">{notification.title}</h3>
                  </div>
                  <div className="text-right text-xs text-gray-500">
                    <p>{notification.dateLabel}</p>
                    <p>{notification.timeLabel}</p>
                  </div>
                </div>

                {notification.description && (
                  <p className="text-sm text-gray-600">{notification.description}</p>
                )}

                <div className="flex flex-wrap gap-4 text-xs text-gray-500">
                  {shouldShowField(notification.data?.departmentName, notification.title) && (
                    <span>Department: {notification.data.departmentName}</span>
                  )}
                  {shouldShowField(notification.data?.employeeName, notification.title) && (
                    <span>Employee: {notification.data.employeeName}</span>
                  )}
                  {shouldShowField(notification.data?.periodLabel, notification.title) && (
                    <span>Cycle: {notification.data.periodLabel}</span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {(() => {
                    const action = getNotificationAction(notification);
                    if (!action) return null;
                    return (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!notification.read) {
                            markAsRead(notification.id);
                          }
                          action.onAction?.();
                        }}
                        className="rounded-full border border-blue-200 px-4 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                      >
                        {action.label}
                      </button>
                    );
                  })()}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleReadState(notification);
                    }}
                    className="rounded-full border border-gray-200 px-4 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                  >
                    {notification.read ? 'Mark as unread' : 'Mark as read'}
                  </button>
                </div>
              </div>
            </div>
          ))
        )}

        {!isLoading && !showEmptyState && (
          <div className="flex flex-col gap-3 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Showing {startRange}-{endRange} of {filteredNotifications.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className={`inline-flex items-center justify-center rounded-full border px-3 py-1.5 ${
                  currentPage === 1
                    ? 'border-gray-200 text-gray-300'
                    : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                }`}
                aria-label="Previous page"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-xs font-semibold text-gray-500">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages || filteredNotifications.length === 0}
                className={`inline-flex items-center justify-center rounded-full border px-3 py-1.5 ${
                  currentPage === totalPages || filteredNotifications.length === 0
                    ? 'border-gray-200 text-gray-300'
                    : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                }`}
                aria-label="Next page"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </AdminSection>
    </AdminPageShell>
  );
};
