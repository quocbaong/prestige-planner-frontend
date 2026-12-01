import api from '@/lib/axios';

export const checklistService = {
  getChecklistItems: (eventId) => api.get(`/organizer/events/${eventId}/checklist-items`),
  createChecklistItem: (eventId, data, idempotencyKey) =>
    api.post(
      `/organizer/events/${eventId}/checklist-items`,
      data,
      idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined
    ),
  updateChecklistItem: (eventId, id, data) =>
    api.put(`/organizer/events/${eventId}/checklist-items/${id}`, data),
  deleteChecklistItem: (eventId, id) =>
    api.delete(`/organizer/events/${eventId}/checklist-items/${id}`),
};
