import api from '@/lib/axios';

import { resolveMediaUrl as resolveMediaPath, resolveEventImage } from '@/lib/eventImage';

const resolveMediaUrl = (path) => resolveMediaPath(path, api.defaults.baseURL);

const RECENTLY_VIEWED_KEY = 'recently_viewed_events';
const MAX_RECENTLY_VIEWED = 10;

export const eventService = {
  getEvents: () => api.get('/organizer/events'),

  getEvent: (id) => api.get(`/organizer/events/${id}`),

  createEvent: (data, idempotencyKey) =>
    api.post(
      '/organizer/events',
      data,
      idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined
    ),

  uploadEventMedia: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/organizer/event-media', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      // A photo over a slow uplink takes far longer than the instance-wide 15s JSON budget.
      timeout: 120000,
    });
  },

  resolveMediaUrl,
  getEventImageUrl: (event) => resolveEventImage(event, api.defaults.baseURL),

  updateEvent: (id, data) => api.put(`/organizer/events/${id}`, data),

  deleteEvent: (id) => api.delete(`/organizer/events/${id}`),

  publishEvent: (id, data) => api.patch(`/organizer/events/${id}/publish`, data),
  submitApproval: (id) => api.patch(`/organizer/events/${id}/submit-approval`),
  toggleSales: (id) => api.patch(`/organizer/events/${id}/toggle-sales`),

  getTimelines: (eventId) => api.get(`/organizer/events/${eventId}/timelines`),
  getEventTrafficMetrics: (eventId) => api.get(`/organizer/events/${eventId}/metrics`),


  // Public Endpoints for Attendees
  getPublicEvents: (params) => api.get('/events', { params }),
  getPublicEventCities: () => api.get('/events/cities'),
  getPublicFeaturedEvents: () => api.get('/events/featured'),
  getPublicUpcomingEvents: () => api.get('/events/upcoming'),
  getPublicEventDetail: (id) => api.get(`/events/${encodeURIComponent(id)}`),
  getPublicEventSchedules: (id) => api.get(`/events/${id}/schedules`),
  getPublicEventTimeline: (id) => api.get(`/events/${id}/timeline`),

  // Recently Viewed Events Management (localStorage - Max 10)
  getRecentlyViewed: () => {
    try {
      const data = localStorage.getItem(RECENTLY_VIEWED_KEY);
      return data ? JSON.parse(data) : [];
    } catch (err) {
      console.error('Error reading recently viewed events:', err);
      return [];
    }
  },

  recordRecentlyViewed: (event) => {
    if (!event?.id) return [];
    try {
      const currentList = eventService.getRecentlyViewed();

      // The id is what identifies the event, so viewing it again replaces the entry it already
      // has even after a rename moved the slug - which used to leave two entries for one event.
      const filtered = currentList.filter(item => item.id !== event.id);

      // Create a clean item snapshot to store
      const itemToSave = {
        id: event.id,
        slug: event.slug || null,
        title: event.title,
        shortDesc: event.shortDesc || event.description,
        bannerUrl: event.bannerUrl || event.thumbnailUrl,
        thumbnailUrl: event.thumbnailUrl || event.bannerUrl,
        startDate: event.startDate,
        endDate: event.endDate,
        venue: event.venue,
        city: event.city,
        category: event.category,
        price: event.price,
        minPrice: event.minPrice,
        maxPrice: event.maxPrice,
        ticketTypes: Array.isArray(event.ticketTypes) ? event.ticketTypes.map(t => ({
          id: t.id,
          name: t.name,
          price: t.price
        })) : [],
        viewedAt: new Date().toISOString()
      };

      const updated = [itemToSave, ...filtered].slice(0, MAX_RECENTLY_VIEWED);
      localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event('recently_viewed_updated'));
      return updated;
    } catch (err) {
      console.error('Error recording recently viewed event:', err);
      return [];
    }
  },

  removeRecentlyViewed: (id) => {
    try {
      const currentList = eventService.getRecentlyViewed();
      const updated = currentList.filter(item => item.id !== id);
      localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event('recently_viewed_updated'));
      return updated;
    } catch (err) {
      console.error('Error removing recently viewed event:', err);
      return [];
    }
  },

  clearRecentlyViewed: () => {
    try {
      localStorage.removeItem(RECENTLY_VIEWED_KEY);
      window.dispatchEvent(new Event('recently_viewed_updated'));
    } catch (err) {
      console.error('Error clearing recently viewed events:', err);
    }
  }
};
