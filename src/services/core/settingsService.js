import api from '@/lib/axios';

export const settingsService = {
  getEvent: () => api.get('/admin/settings/event'),
  saveEvent: (data) => api.post('/admin/settings/event', data),
  getPayment: () => api.get('/admin/settings/payment'),
  savePayment: (data) => api.post('/admin/settings/payment', data),
  getSecurity: () => api.get('/admin/settings/security'),
  saveSecurity: (data) => api.post('/admin/settings/security', data),
  getBranding: () => api.get('/admin/settings/branding'),
  saveBranding: (data) => api.post('/admin/settings/branding', data),
  getNotification: () => api.get('/admin/settings/notification'),
  saveNotification: (data) => api.post('/admin/settings/notification', data),
  getAi: () => api.get('/admin/settings/ai'),
  saveAi: (value, idempotencyKey) => {
    const config = idempotencyKey
      ? { headers: { 'Idempotency-Key': idempotencyKey } }
      : undefined;
    return api.post(
      '/admin/settings/ai',
      {
        settingKey: 'banner.dailyGenerationsPerOrganizer',
        settingValue: String(value),
        valueType: 'integer',
      },
      config
    );
  },
};
