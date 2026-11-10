import api from '@/lib/axios';

const enrichBanners = async (list) => {
  if (!Array.isArray(list)) return list;
  const missing = list.filter((r) => !r.eventBannerUrl && r.eventId);
  if (missing.length === 0) return list;

  try {
    const eventsRes = await api.get('/events', { params: { size: 100 } });
    const content = eventsRes.data?.content || [];
    const bannerMap = new Map();
    content.forEach((e) => {
      const img = e.bannerUrl || e.thumbnailUrl;
      if (img) bannerMap.set(e.id, img);
    });

    list.forEach((r) => {
      if (!r.eventBannerUrl && r.eventId && bannerMap.has(r.eventId)) {
        r.eventBannerUrl = bannerMap.get(r.eventId);
      }
    });
  } catch (err) {
    console.warn('Failed to enrich eventBannerUrl for registrations:', err);
  }
  return list;
};

export const registrationService = {
  register: (eventId, data, idempotencyKey) => api.post(
    `/events/${eventId}/registrations/register`,
    data,
    {
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
    }
  ),
  confirmRegistration: (eventId, id) => api.post(`/events/${eventId}/registrations/${id}/confirm`),
  cancelRegistration: (eventId, id) => api.post(`/events/${eventId}/registrations/${id}/cancel`),
  getRegistrations: (eventId) => api.get(`/organizer/events/${eventId}/registrations`),
  getRegistrationDetail: (eventId, id) => api.get(`/organizer/events/${eventId}/registrations/${id}`),
  getMyRegistrations: async () => {
    const res = await api.get('/attendee/registrations');
    if (res?.data) {
      await enrichBanners(res.data);
    }
    return res;
  },
  getMyRegistrationDetail: async (registrationId) => {
    const res = await api.get(`/attendee/registrations/${registrationId}`);
    if (res?.data && !res.data.eventBannerUrl && res.data.eventId) {
      try {
        const evtRes = await api.get(`/events/${res.data.eventId}`);
        if (evtRes.data?.bannerUrl || evtRes.data?.thumbnailUrl) {
          res.data.eventBannerUrl = evtRes.data.bannerUrl || evtRes.data.thumbnailUrl;
        }
      } catch {
        // ignore
      }
    }
    return res;
  },
  createPaymentLink: (registrationId) => api.post(`/attendee/registrations/${registrationId}/payment-link`),
};
