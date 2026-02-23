import { useCallback, useEffect, useState } from 'react';

/**
 * Fetches unread notification counts using the provided loader.
 * @param {Function} fetchNotificationsFn - Function that returns a promise resolving to { data: { notifications: [] } }
 */
const useUnreadNotificationsCount = (fetchNotificationsFn) => {
  const [unreadCount, setUnreadCount] = useState(0);
  const [isFetchingUnread, setIsFetchingUnread] = useState(false);

  const refreshUnreadCount = useCallback(async () => {
    if (typeof fetchNotificationsFn !== 'function') return 0;

    setIsFetchingUnread(true);
    try {
      const { data } = await fetchNotificationsFn();
      const notifications = Array.isArray(data?.notifications) ? data.notifications : [];
      const unread = notifications.filter((notification) => !notification.read).length;
      setUnreadCount(unread);
      return unread;
    } catch (error) {
      console.error('Unable to fetch unread notifications count', error);
      return 0;
    } finally {
      setIsFetchingUnread(false);
    }
  }, [fetchNotificationsFn]);

  useEffect(() => {
    refreshUnreadCount();
  }, [refreshUnreadCount]);

  return {
    unreadCount,
    setUnreadCount,
    refreshUnreadCount,
    isFetchingUnread,
  };
};

export default useUnreadNotificationsCount;
