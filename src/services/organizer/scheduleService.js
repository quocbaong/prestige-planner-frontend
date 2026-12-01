import api from '@/lib/axios';

export const scheduleService = {
  getSchedules: (eventId) => api.get(`/organizer/events/${eventId}/schedules`),
  createSchedule: (eventId, data, idempotencyKey) =>
    api.post(
      `/organizer/events/${eventId}/schedules`,
      data,
      idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined
    ),
  updateSchedule: (eventId, id, data) => api.put(`/organizer/events/${eventId}/schedules/${id}`, data),
  deleteSchedule: (eventId, id) => api.delete(`/organizer/events/${eventId}/schedules/${id}`),
};
