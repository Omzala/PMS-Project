import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Filter, Check, Loader2, RotateCw, ChevronLeft, ChevronRight } from 'lucide-react';
import EmployeePageShell, { EmployeeSection } from '../../components/shared/EmployeePageShell';
import { notificationsAPI, handleAPIError } from '../../services/api';

const filters = ['All', 'Unread', 'Read', 'KRAs', 'Tasks', 'Reviews'];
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
    notification.data?.kpiId ||
    `${notification.type || 'notification'}-${notification.timestamp || Date.now()}`;
  const timestamp = notification.timestamp || notification.createdAt;
  const labels = getTimestampLabels(timestamp);

  return {
    ...notification,
    id: String(fallbackId),
    category: notification.category || 'Tasks',
    read: Boolean(notification.read),
    timestamp: labels.timestamp,
    dateLabel: labels.dateLabel,
    timeLabel: labels.timeLabel,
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
      const { data } = await notificationsAPI.listEmployee();
      const payload = data?.notifications ?? [];
      const normalized = payload.map(normalizeNotification).filter(Boolean);
      normalized.sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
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

  const unreadCount = notifications.filter((notification) => !notification.read).length;

  useEffect(() => {
    if (typeof onUnreadCountChange === 'function') {
      onUnreadCountChange(unreadCount);
    }
  }, [onUnreadCountChange, unreadCount]);

  const filteredNotifications = notifications.filter((notification) => {
    if (activeFilter === 'Unread') return !notification.read;
    if (activeFilter === 'Read') return notification.read;
    if (['KRAs', 'Tasks', 'Reviews'].includes(activeFilter)) {
      return notification.category === activeFilter;
    }
    return true;
  });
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

  const shouldShowField = (value, title = '') => {
    if (value === undefined || value === null) return false;
    if (typeof value === 'object') {
      return true;
    }
    const normalizedValue = String(value).trim();
    if (!normalizedValue) return false;
    const normalizedTitle = typeof title === 'string' ? title.toLowerCase() : String(title || '').toLowerCase();
    return !normalizedTitle.includes(normalizedValue.toLowerCase());
  };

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

  const getNotificationAction = useCallback(
    (notification) => {
      if (!notification?.data || typeof onNavigate !== 'function') return null;
      const data = notification.data;
      if (data.taskId) {
        return {
          label: 'View task',
          onAction: () =>
            onNavigate('tasks', {
              focusTaskId: data.taskId,
            }),
        };
      }
      if (data.kraId) {
        return {
          label: 'Open KRA',
          onAction: () =>
            onNavigate('kras', {
              kraId: data.kraId,
              kraName: data.kraName,
            }),
        };
      }
      if (data.reviewId) {
        return {
          label: 'Go to reviews',
          onAction: () =>
            onNavigate('reviews', {
              reviewId: data.reviewId,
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
  }, [activeFilter]);

  useEffect(() => {
    if (page !== currentPage) {
      setPage(currentPage);
    }
  }, [page, currentPage]);

  return (
    <EmployeePageShell
      title="Notifications"
      subtitle={isLoading
        ? 'Fetching your latest updates...'
        : unreadCount > 0
          ? `${unreadCount} unread notification${unreadCount !== 1 ? 's' : ''}`
          : 'All caught up!'}
      icon={Bell}
      actions={
        <div className="flex items-center gap-3">
          <button
            onClick={() => loadNotifications(false)}
            disabled={isRefreshing}
            className={`text-sm font-medium flex items-center gap-1 px-3 py-2 rounded-lg border transition-colors ${isRefreshing
              ? 'bg-gray-100 text-gray-500 border-gray-200 cursor-not-allowed'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
          >
            <RotateCw className={isRefreshing ? 'animate-spin' : ''} size={16} />
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="text-sm text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1"
            >
              <Check size={16} />
              Mark all as read
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-6">

        {error && (
          <div className="mb-6 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            <div className="flex items-center gap-1 text-gray-500 text-sm font-medium flex-shrink-0">
              <Filter size={16} />
              Filter:
            </div>
            <div className="flex gap-1 flex-1 overflow-x-auto">
              {filters.map((filter) => (
                <button
                  key={filter}
                  onClick={() => setActiveFilter(filter)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${activeFilter === filter
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                >
                  {filter}
                  {filter === 'Unread' && unreadCount > 0 && (
                    <span className="ml-1 bg-rose-500 text-white text-xs rounded-full w-5 h-5 inline-flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {!isLoading && !showEmptyState && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-sm text-gray-600 pb-2">
              <span>
                Showing {startRange}-{endRange} of {filteredNotifications.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  className={`inline-flex items-center justify-center rounded-full border px-3 py-1.5 ${currentPage === 1
                    ? 'border-gray-200 text-gray-300 cursor-not-allowed'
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
                  className={`inline-flex items-center justify-center rounded-full border px-3 py-1.5 ${currentPage === totalPages || filteredNotifications.length === 0
                    ? 'border-gray-200 text-gray-300 cursor-not-allowed'
                    : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                  aria-label="Next page"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center gap-3 text-gray-500">
              <Loader2 size={32} className="animate-spin text-blue-600" />
              <p className="text-sm">Loading notifications...</p>
            </div>
          ) : showEmptyState ? (
            <div className="text-center py-12">
              <Bell size={48} className="text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No notifications</h3>
              <p className="text-gray-600">
                {activeFilter === 'Unread'
                  ? "You're all caught up with unread notifications!"
                  : 'No notifications found for this filter.'}
              </p>
            </div>
          ) : (
            paginatedNotifications.map((notification) => (
              <div
                key={notification.id}
                className={`p-4 rounded-lg border transition-all hover:shadow-md ${notification.read ? 'bg-white border-gray-200' : 'bg-blue-50 border-blue-200'
                  }`}
                onClick={() => markAsRead(notification.id)}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                        {notification.category || 'Update'}
                      </p>
                      <h3 className="font-semibold text-gray-900">{notification.title}</h3>
                    </div>
                    <div className="text-xs text-gray-500 text-right">
                      <p>{notification.dateLabel}</p>
                      <p>{notification.timeLabel}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs text-gray-500">
                    {notification.category === 'Tasks'
                      ? shouldShowField(notification.data?.kpiName, notification.title) && (
                        <span>KPI: {notification.data.kpiName}</span>
                      )
                      : shouldShowField(notification.data?.kraName, notification.title) && (
                        <span>KRA: {notification.data.kraName}</span>
                      )}
                    {shouldShowField(notification.data?.taskTitle, notification.title) && (
                      <span>Task: {notification.data.taskTitle}</span>
                    )}
                    {shouldShowField(notification.data?.employeeName, notification.title) && (
                      <span>Employee: {notification.data.employeeName}</span>
                    )}
                  </div>

                  {notification.data?.reassignComment && (
                    <div className="bg-gray-50 border border-gray-100 rounded p-3 text-sm text-gray-700">
                      <span className="font-semibold block text-xs text-gray-500 mb-1">Reason for Reopening:</span>
                      <span className="italic">" {notification.data.reassignComment} "</span>
                    </div>
                  )}

                  {notification.data?.deadlineStatus && (
                    <div className={`text-xs font-medium px-2 py-1 rounded w-fit ${notification.data.deadlineStatus === 'overdue'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-amber-100 text-amber-700'
                      }`}>
                      {notification.data.deadlineStatus === 'overdue' ? 'Overdue' : 'Approaching Deadline'}
                    </div>
                  )}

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
                          className="text-xs text-blue-600 hover:text-blue-700 px-3 py-1.5 rounded border border-blue-200 hover:bg-blue-50 transition-colors font-semibold"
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
                      className="text-xs text-gray-600 hover:text-gray-900 px-3 py-1.5 rounded border border-gray-200 hover:bg-gray-100 transition-colors"
                    >
                      {notification.read ? 'Mark as unread' : 'Mark as read'}
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {!isLoading && !showEmptyState && (
          <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-sm text-gray-600">
            <span>
              Showing {startRange}-{endRange} of {filteredNotifications.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className={`inline-flex items-center justify-center rounded-full border px-3 py-1.5 ${currentPage === 1
                  ? 'border-gray-200 text-gray-300 cursor-not-allowed'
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
                className={`inline-flex items-center justify-center rounded-full border px-3 py-1.5 ${currentPage === totalPages || filteredNotifications.length === 0
                  ? 'border-gray-200 text-gray-300 cursor-not-allowed'
                  : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                  }`}
                aria-label="Next page"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </EmployeePageShell>
  );
};
