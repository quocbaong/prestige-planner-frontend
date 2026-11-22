import api from '@/lib/axios';

export const notificationService = {
  list: () => api.get('/notifications'),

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
