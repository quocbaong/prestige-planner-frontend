import api from '@/lib/axios';

export const liveEventService = {
  checkAccess: (eventId, params = {}) =>
    api.get(`/live-events/${encodeURIComponent(eventId)}/access-check`, { params }),

  joinMeeting: (eventId, data = {}, params = {}) =>
    api.post(`/live-events/${encodeURIComponent(eventId)}/join-meeting`, data, { params }),

  sendHeartbeat: (eventId, data) =>
    api.post(`/live-events/${encodeURIComponent(eventId)}/heartbeat`, data),
};
