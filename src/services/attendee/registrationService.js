import api from '@/lib/axios';

const enrichRegistrationsWithEventData = async (list) => {
  if (!Array.isArray(list) || list.length === 0) return list;

  try {
    const eventsRes = await api.get('/events', { params: { size: 100 } });
    const content = eventsRes.data?.content || [];
    const eventMap = new Map();
    content.forEach((e) => {
      if (e?.id) eventMap.set(e.id, e);
    });

    list.forEach((r) => {
      const e = eventMap.get(r.eventId);
      if (e) {
        if (!r.eventBannerUrl && (e.bannerUrl || e.thumbnailUrl)) {
          r.eventBannerUrl = e.bannerUrl || e.thumbnailUrl;
        }
        if (r.isOnline === undefined) {
          r.isOnline = Boolean(
            e.isOnline ||
            (e.venue && (e.venue.toLowerCase().includes('trực tuyến') || e.venue.toLowerCase().includes('online')))
          );
        }
        if (!r.onlinePlatform && e.onlinePlatform) {
          r.onlinePlatform = e.onlinePlatform;
        }
        if (!r.eventVenue && e.venue) {
          r.eventVenue = e.venue;
        }
        if (!r.eventSlug && e.slug) {
          r.eventSlug = e.slug;
        }
      } else {
        const venueStr = (r.eventVenue || r.venue || '').toLowerCase();
        if (r.isOnline === undefined) {
          r.isOnline = venueStr.includes('trực tuyến') || venueStr.includes('online');
        }
      }
    });
  } catch (err) {
    console.warn('Failed to enrich registrations with event data:', err);
    list.forEach((r) => {
      const venueStr = (r.eventVenue || r.venue || '').toLowerCase();
      if (r.isOnline === undefined) {
        r.isOnline = venueStr.includes('trực tuyến') || venueStr.includes('online');
      }
    });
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
      await enrichRegistrationsWithEventData(res.data);
    }
    return res;
  },
  // withEvent: also read the public Event for online flags (checkout). The public endpoint only
  // serves PUBLISHED Events, so order history (past/cancelled Events) must skip it or it 404s.
  getMyRegistrationDetail: async (registrationId, { withEvent = true } = {}) => {
    const res = await api.get(`/attendee/registrations/${registrationId}`);
    if (withEvent && res?.data && res.data.eventId) {
      try {
        const evtRes = await api.get(`/events/${res.data.eventId}`);
        const evt = evtRes.data;
        if (evt) {
          if (!res.data.eventBannerUrl && (evt.bannerUrl || evt.thumbnailUrl)) {
            res.data.eventBannerUrl = evt.bannerUrl || evt.thumbnailUrl;
          }
          res.data.isOnline = Boolean(
            evt.isOnline ||
            (evt.venue && (evt.venue.toLowerCase().includes('trực tuyến') || evt.venue.toLowerCase().includes('online')))
          );
          res.data.onlinePlatform = evt.onlinePlatform;
          if (!res.data.eventVenue && evt.venue) {
            res.data.eventVenue = evt.venue;
          }
        }
      } catch {
        const venueStr = (res.data.eventVenue || res.data.venue || '').toLowerCase();
        res.data.isOnline = venueStr.includes('trực tuyến') || venueStr.includes('online');
      }
    }
    return res;
  },
  createPaymentLink: (registrationId) => api.post(`/attendee/registrations/${registrationId}/payment-link`),
};
