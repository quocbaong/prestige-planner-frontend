import api from '@/lib/axios';
import { formatNotification } from './notificationFormatter';

export { formatNotification };

export const notificationService = {
  list: async () => {
    const res = await api.get('/notifications');
    if (Array.isArray(res?.data)) {
      res.data = res.data.map(formatNotification);
    }
    return res;
  },

  markRead: async (id) => {
    const res = await api.post(`/notifications/${id}/read`);
    window.dispatchEvent(new Event('notification_state_changed'));
    return res;
  },

  markAllRead: async () => {
    const res = await api.post('/notifications/read-all');
    window.dispatchEvent(new Event('notification_state_changed'));
    return res;
  },
};
