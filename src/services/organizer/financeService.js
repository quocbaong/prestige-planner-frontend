import api from '@/lib/axios';

export const financeService = {
  // Organizer endpoints
  getOverview: () => api.get('/organizer/finance/overview'),
  getTransactions: () => api.get('/organizer/finance/transactions'),
  createWithdrawal: (data) => api.post('/organizer/finance/withdrawals', data),
  getWithdrawals: () => api.get('/organizer/finance/withdrawals'),
  getWithdrawalProof: (id) => api.get(`/organizer/finance/withdrawals/${id}/proof`, { responseType: 'blob' }),
  getOrganizerWithdrawalProof: (id) => api.get(`/organizer/finance/withdrawals/${id}/proof`, { responseType: 'blob' }),
  getBankAccount: () => api.get('/users/me/bank-account'),
  updateBankAccount: (data) => api.put('/users/me/bank-account', data),
  getDashboardFinance: () => api.get('/organizer/dashboard/finance'),
  getRevenueMetrics: (groupBy = 'month') => api.get(`/organizer/dashboard/revenue?groupBy=${groupBy}`),
  exportFinancialReport: (format = 'excel') =>
    api.get(`/organizer/reports/financial?format=${format}`, { responseType: 'blob' }),
  getEventOrderMetrics: (eventId) => api.get(`/organizer/events/${eventId}/order-metrics`),
  getEventOrderReport: (eventId) => api.get(`/organizer/events/${eventId}/order-report`),

  // Admin finance & Payout
  getAdminOverview: () => api.get('/admin/finance/overview'),
  getAdminTransactions: () => api.get('/admin/finance/transactions'),
  getAdminWithdrawals: () => api.get('/admin/finance/withdrawals'),
  processWithdrawal: (id, data) => api.post(`/admin/finance/withdrawals/${id}/process`, data),
  uploadWithdrawalProof: (id, file) => {
    const form = new FormData();
    form.append('file', file);
    return api.post(`/admin/finance/withdrawals/${id}/proof`, form, { headers: { 'Content-Type': undefined } });
  },
  replaceWithdrawalProof: (id, { file, reason, expectedVersion }) => {
    const form = new FormData();
    form.append('file', file);
    return api.put(`/admin/finance/withdrawals/${id}/proof`, form, {
      params: { reason, expectedVersion },
      headers: { 'Content-Type': undefined }
    });
  },
  getWithdrawalProofVersions: (id) => api.get(`/admin/finance/withdrawals/${id}/proof/versions`),
  getWithdrawalProofVersion: (id, version) =>
    api.get(`/admin/finance/withdrawals/${id}/proof/versions/${version}`, { responseType: 'blob' }),
  getAdminWithdrawalProof: (id) => api.get(`/admin/finance/withdrawals/${id}/proof`, { responseType: 'blob' }),
  releaseEscrow: (holdId, data = { reason: 'Event completed' }) =>
    api.post(`/admin/finance/escrow/${holdId}/release`, data),
  releaseEventEscrow: (eventId, data) => api.post(`/admin/finance/escrow/events/${eventId}/release`, data),
  getEscrowHolds: (status = 'HELD') => api.get(`/admin/finance/escrow/holds?status=${status}`),
  getEscrowEvents: (status, page) => api.get('/admin/finance/escrow/events', { params: { status, page, size: 20 } }),
  getEscrowEventHolds: (eventId, status, page) => api.get(`/admin/finance/escrow/events/${eventId || 'unidentified'}/holds`, { params: { status, page, size: 20 } }),
  getBookingEscrows: (status = 'HELD', page = 0) =>
    api.get('/admin/finance/escrow/bookings', { params: { status, page, size: 20 } }),
  getBookingRefunds: (status = 'REFUND_PENDING') =>
    api.get('/admin/finance/booking-refunds', { params: { status } }),
  confirmBookingRefund: (holdId, note) =>
    api.post(`/admin/finance/booking-refunds/${holdId}/confirm`, { note }),
  getBookingShortfalls: (status = 'OPEN') =>
    api.get('/admin/finance/booking-shortfalls', { params: { status } }),
  settleBooking: (bookingId) =>
    api.post(`/admin/finance/bookings/${bookingId}/settle`),
  exportAdmin: () => api.get('/admin/finance/export', { responseType: 'blob' }),

  // Admin Payment Settings
  getPaymentSettings: () => api.get('/admin/settings/payment'),
  updatePaymentSettings: (data) => api.post('/admin/settings/payment', data),

  // Admin Refunds (Order service)
  getAdminRefunds: (status = 'REQUIRED') => api.get(`/admin/refunds?status=${status}`),
  resolveRefund: (id, data = {}) => api.post(`/admin/refunds/${id}/resolve`, data),
};
