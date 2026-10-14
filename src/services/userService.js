import api from '../lib/axios';

export const userService = {
  getUsers: (params) => api.get('/users', { params }),
  getUserById: (id) => api.get(`/users/${id}`),
  updateProfile: (data) => api.put('/users/profile', data),
  toggleUserVerification: (id, verified) => api.patch(`/users/${id}/verification`, null, { params: { verified } }),
  updateUserStatus: (id, status) => api.patch(`/users/${id}/status`, { status }),
};

export default userService;
