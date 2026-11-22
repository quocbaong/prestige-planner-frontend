import api from '@/lib/axios';

export const userService = {
  getUsers: (params) => api.get('/users', { params }),
  getUserById: (id) => api.get(`/users/${id}`),
  updateProfile: (data) => api.put('/users/profile', data),
  getBankAccount: () => api.get('/users/me/bank-account'),
  updateBankAccount: (data) => api.put('/users/me/bank-account', data),
  toggleUserVerification: (id, verified) => api.patch(`/users/${id}/verification`, null, { params: { verified } }),
  grantRole: (id, role) => api.patch(`/admin/users/${id}/role`, { role }),
  updateUserStatus: (id, status) => api.patch(`/admin/users/${id}/status`, { status }),
};

export default userService;
