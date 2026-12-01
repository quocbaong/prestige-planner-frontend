import api from '@/lib/axios';

export const timelineService = {
  getTimelines: (eventId) => api.get(`/organizer/events/${eventId}/timelines`),
  createTimeline: (eventId, data, idempotencyKey) =>
    api.post(
      `/organizer/events/${eventId}/timelines`,
      data,
      idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined
    ),
  updateTimeline: (eventId, id, data) => api.put(`/organizer/events/${eventId}/timelines/${id}`, data),
  deleteTimeline: (eventId, id) => api.delete(`/organizer/events/${eventId}/timelines/${id}`),
};
