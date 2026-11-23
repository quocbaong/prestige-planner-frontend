import api from '@/lib/axios';

export const ticketService = {
  transferTicket: (ticketCode, data) => api.post(`/tickets/${ticketCode}/transfer`, data),
  revokeTransfer: (ticketCode) => api.post(`/tickets/${ticketCode}/revoke-transfer`),
};
