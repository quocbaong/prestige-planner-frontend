import api from '@/lib/axios';

export const ticketService = {
  transferTicket: (ticketCode, data) => api.post(`/tickets/${ticketCode}/transfer`, data),
  revokeTransfer: (ticketCode, data) => api.post(`/tickets/${ticketCode}/revoke-transfer`, data || {}),
  getGuestStatus: (ticketCode, email) =>
    api.get(`/tickets/${encodeURIComponent(ticketCode)}/guest-status`, {
      params: { email },
      skipAuthRefresh: true
    }),
};
