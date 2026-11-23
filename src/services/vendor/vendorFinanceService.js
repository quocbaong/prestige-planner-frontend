import api from '@/lib/axios';

export const vendorFinanceService = {
  getOverview: () => api.get('/vendor/finance/overview'),
  getTransactions: () => api.get('/vendor/finance/transactions'),
  getWithdrawals: () => api.get('/vendor/finance/withdrawals'),
  createWithdrawal: (data) => api.post('/vendor/finance/withdrawals', data),
  getWithdrawalProof: (id) => api.get(`/vendor/finance/withdrawals/${id}/proof`, { responseType: 'blob' }),
};

export default vendorFinanceService;
