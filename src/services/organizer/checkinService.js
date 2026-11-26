import api from '@/lib/axios';

export const checkinService = {
  getOrganizerEvents: async () => {
    const response = await api.get('/organizer/events');
    return Array.isArray(response.data) ? response.data : [];
  },

  getCheckInPolicy: async () => {
    const response = await api.get('/tickets/check-in-policy');
    return response.data;
  },

  getEventTicketMetrics: async (eventId) => {
    const response = await api.get(`/organizer/events/${encodeURIComponent(eventId)}/ticket-metrics`);
    return response.data;
  },

  checkIn: async (eventId, token) => {
    let rawErrorBody = null;
    try {
      const response = await api.post(
        '/tickets/check-in',
        { eventId, token },
        {
          transformResponse: [
            (data) => {
              if (typeof data === 'string') {
                try {
                  const parsed = JSON.parse(data);
                  rawErrorBody = parsed;
                  return parsed;
                } catch {
                  return data;
                }
              }
              rawErrorBody = data;
              return data;
            },
          ],
        }
      );
      return response.data;
    } catch (error) {
      // axios.js normalizeError drops extra fields like checkedInAt/opensAt/closesAt when details is []
      if (rawErrorBody && typeof rawErrorBody === 'object' && error?.response?.data) {
        for (const field of ['checkedInAt', 'opensAt', 'closesAt']) {
          if (rawErrorBody[field] !== undefined) {
            error.response.data[field] = rawErrorBody[field];
          }
        }
      }
      throw error;
    }
  },
};
