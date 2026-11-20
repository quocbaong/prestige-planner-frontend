import api from '@/lib/axios';

const LOCAL_NOTIFS_KEY = 'prestige_platform_notifications';

export const notificationService = {
  list: async () => {
    let remoteNotifications = [];
    try {
      const res = await api.get('/notifications');
      if (Array.isArray(res?.data)) {
        remoteNotifications = res.data;
      }
    } catch {
      // Backend offline or fallback
    }

    const localList = JSON.parse(localStorage.getItem(LOCAL_NOTIFS_KEY) || '[]');
    const existingIds = new Set(remoteNotifications.map((n) => String(n.id)));
    const addedLocal = localList.filter((n) => !existingIds.has(String(n.id)));
    const merged = [...addedLocal, ...remoteNotifications];

    return {
      data: merged,
    };
  },

  addNotification: (notif) => {
    try {
      const localList = JSON.parse(localStorage.getItem(LOCAL_NOTIFS_KEY) || '[]');
      const filtered = localList.filter((n) => n.id !== notif.id);
      filtered.unshift(notif);
      localStorage.setItem(LOCAL_NOTIFS_KEY, JSON.stringify(filtered.slice(0, 50)));

      // Dispatch event in current window
      window.dispatchEvent(new Event('notification_state_changed'));

      // Dispatch cross-tab storage ping
      localStorage.setItem('prestige_notification_ping', Date.now().toString());
    } catch (e) {
      console.error('Lỗi khi lưu thông báo:', e);
    }
  },

  markRead: async (id) => {
    try {
      const localList = JSON.parse(localStorage.getItem(LOCAL_NOTIFS_KEY) || '[]');
      const updated = localList.map((n) =>
        String(n.id) === String(id) ? { ...n, unread: false, isNew: false } : n
      );
      localStorage.setItem(LOCAL_NOTIFS_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event('notification_state_changed'));
      localStorage.setItem('prestige_notification_ping', Date.now().toString());
    } catch (e) {
      console.error('Lỗi khi đánh dấu thông báo đã đọc:', e);
    }

    if (!String(id).startsWith('notif-fb-') && !String(id).startsWith('mock-')) {
      try {
        return await api.post(`/notifications/${id}/read`);
      } catch {
        return { data: { success: true } };
      }
    }
    return { data: { success: true } };
  },

  markAllRead: async () => {
    try {
      const localList = JSON.parse(localStorage.getItem(LOCAL_NOTIFS_KEY) || '[]');
      const updated = localList.map((n) => ({ ...n, unread: false, isNew: false }));
      localStorage.setItem(LOCAL_NOTIFS_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event('notification_state_changed'));
      localStorage.setItem('prestige_notification_ping', Date.now().toString());
    } catch (e) {
      console.error('Lỗi khi đánh dấu tất cả đã đọc:', e);
    }

    try {
      return await api.post('/notifications/read-all');
    } catch {
      return { data: { success: true } };
    }
  },
};
