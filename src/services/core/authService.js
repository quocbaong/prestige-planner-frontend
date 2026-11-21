import api, { clearSession } from '@/lib/axios';

export { clearSession };

export const authService = {
  // `rememberMe` decides whether the refresh cookie outlives the browser. It is sent on every login
  // rather than only when ticked, so the server is told the answer instead of having to infer it from
  // an absent field -- and the login page's checkbox is the only place that answer comes from.
  login: (email, password, rememberMe = false) => api.post('/auth/login', { email, password, rememberMe }),
  googleAuth: (data) => api.post('/auth/google', data),
  register: (data) => api.post('/auth/register', data),
  // No `refresh` here on purpose. The boot path and the 401 interceptor have to share one request, and
  // the state that makes them share it lives in lib/axios.js, so that module owns the call: see
  // refreshAccessToken. A plain api.post('/auth/refresh') here would be a second, undeduplicated
  // refresh -- which is exactly the defect the shared helper was added to close.
  logout: () => api.post('/auth/logout'),
  verifyOtp: (data) => api.post('/auth/verify-otp', data),
  resendOtp: (email) => api.post('/auth/resend-otp', null, { params: { email } }),
  forgotPassword: (email) => api.post('/auth/forgot-password', null, { params: { email } }),
  verifyResetOtp: (data) => api.post('/auth/verify-reset-otp', data),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  // Signed in, so it carries the bearer; the refresh cookie rides along on its /api/v1/auth path and
  // marks this session as the one that survives the change.
  changePassword: (currentPassword, newPassword) =>
    api.post('/auth/change-password', { currentPassword, newPassword }),
};
