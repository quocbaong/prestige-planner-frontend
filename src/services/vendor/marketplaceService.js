/**
 * Marketplace Service for Prestige Planner
 * Connects directly to real backend marketplace-service via Gateway API.
 */
import api from '@/lib/axios';

export const SERVICE_CATEGORIES = [
  { id: 'all', name: 'Tất cả danh mục' },
  { id: 'sound_light', name: 'Âm thanh & Ánh sáng' },
  { id: 'stage_decor', name: 'Sân khấu & Trang trí' },
  { id: 'mc_host', name: 'MC & Hoạt náo' },
  { id: 'media_photo', name: 'Quay phim & Chụp ảnh' },
  { id: 'catering', name: 'Tiệc & Ẩm thực' },
  { id: 'equipment', name: 'Màn hình LED & Thiết bị' },
];

export const SERVICE_STATUSES = {
  DRAFT: {
    label: 'Bản nháp',
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
    dot: 'bg-slate-400',
    description: 'Dịch vụ đã tạo, đang lưu nháp và chưa gửi Ban Quản Trị duyệt'
  },
  PENDING: {
    label: 'Chờ duyệt sàn',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
    description: 'Hồ sơ đã gửi, đang chờ Ban Quản Trị Sàn kiểm tra'
  },
  ACTIVE: {
    label: 'Đang hoạt động',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    description: 'Đã được duyệt, đang hiển thị trên Chợ cho Nhà tổ chức tìm thuê'
  },
  PAUSED: {
    label: 'Tạm ngưng nhận lịch',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    description: 'Nhà cung cấp tạm dừng nhận thêm sự kiện'
  },
  REVISION: {
    label: 'Cần bổ sung thông tin',
    badge: 'bg-orange-50 text-orange-700 border-orange-200',
    dot: 'bg-orange-500',
    description: 'Admin yêu cầu bổ sung giấy tờ, thông số hoặc làm rõ chi phí'
  },
  REJECTED: {
    label: 'Từ chối duyệt',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500',
    description: 'Dịch vụ không đáp ứng tiêu chuẩn của sàn Prestige Planner'
  }
};

const SYNC_EVENT_NAME = 'marketplace_services_updated';
const BOOKINGS_SYNC_EVENT_NAME = 'marketplace_bookings_updated';
const REQUESTS_SYNC_EVENT_NAME = 'marketplace_requests_updated';
const PROPOSALS_SYNC_EVENT_NAME = 'marketplace_proposals_updated';

const notifyServiceUpdate = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_EVENT_NAME));
    window.dispatchEvent(new CustomEvent('notification_state_changed'));
  }
};

const notifyBookingUpdate = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BOOKINGS_SYNC_EVENT_NAME));
  }
};

const notifyRequestUpdate = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REQUESTS_SYNC_EVENT_NAME));
  }
};

const notifyProposalUpdate = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PROPOSALS_SYNC_EVENT_NAME));
  }
};

// Clear any obsolete mock RFP cache
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('marketplace_service_requests');
    localStorage.removeItem('marketplace_service_proposals');
  } catch {
    // ignore
  }
}

export const formatDate = (dateStr) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('vi-VN');
  } catch {
    return dateStr;
  }
};

export const marketplaceService = {
  // Public & Organizer: Get approved active services
  getServices: async (filters = {}) => {
    const params = {};
    if (filters.status) params.status = filters.status;
    if (filters.categoryId && filters.categoryId !== 'all') params.categoryId = filters.categoryId;
    if (filters.search) params.search = filters.search.trim();
    if (filters.vendorId) params.vendorId = filters.vendorId;
    if (filters.minPrice) params.minPrice = filters.minPrice;
    if (filters.maxPrice) params.maxPrice = filters.maxPrice;

    const response = await api.get('/marketplace/services', { params });
    return response.data || [];
  },

  getServiceById: async (id) => {
    const response = await api.get(`/marketplace/services/${id}`);
    return response.data;
  },

  // Admin: Get all services for management and review
  getAdminServices: async (filters = {}) => {
    const params = {};
    if (filters.status) params.status = filters.status;
    if (filters.categoryId && filters.categoryId !== 'all') params.categoryId = filters.categoryId;
    if (filters.search) params.search = filters.search.trim();
    if (filters.vendorId) params.vendorId = filters.vendorId;

    const response = await api.get('/marketplace/admin/services', { params });
    return response.data || [];
  },

  // Admin stats
  getAdminStats: async () => {
    const response = await api.get('/marketplace/admin/stats');
    return response.data;
  },

  // Admin approve
  approveService: async (id, adminNote = 'Đã kiểm duyệt đạt tiêu chuẩn sàn Prestige Planner.') => {
    const response = await api.post(`/marketplace/admin/services/${id}/approve`, { adminNote });
    notifyServiceUpdate();
    return response.data;
  },

  // Admin request revision
  requestRevision: async (id, reason) => {
    const response = await api.post(`/marketplace/admin/services/${id}/revision`, { reason });
    notifyServiceUpdate();
    return response.data;
  },

  // Admin reject
  rejectService: async (id, reason) => {
    const response = await api.post(`/marketplace/admin/services/${id}/reject`, { reason });
    notifyServiceUpdate();
    return response.data;
  },

  // Admin bulk approve
  bulkApprove: async (ids, adminNote) => {
    const response = await api.post('/marketplace/admin/services/bulk-approve', { ids, adminNote });
    notifyServiceUpdate();
    return response.data;
  },

  // Vendor: Get vendor's own registered services
  getVendorServices: async (status, vendorId) => {
    const params = {};
    if (status && status !== 'ALL') params.status = status;
    if (vendorId) params.vendorId = vendorId;
    const response = await api.get('/marketplace/vendor/services', { params });
    return response.data || [];
  },

  // Vendor: upload a service image to marketplace-service (event-service's upload is organizer-only).
  // Resolves to { url } where url is the public path /api/v1/marketplace/media/<id>.
  uploadServiceMedia: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post('/marketplace/vendor/service-media', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      // A photo over a slow uplink takes far longer than the instance-wide 15s JSON budget.
      timeout: 120000,
    });
    return response.data;
  },

  // Vendor: Register new service package (default status: DRAFT)
  createService: async (serviceData) => {
    const payload = {
      ...serviceData,
      status: serviceData.status || 'DRAFT'
    };
    const response = await api.post('/marketplace/vendor/services', payload);
    let result = response.data;
    if (payload.status && result && result.status !== payload.status) {
      try {
        const updateRes = await api.put(`/marketplace/vendor/services/${result.id}`, {
          status: payload.status
        });
        if (updateRes?.data) {
          result = updateRes.data;
        }
      } catch (e) {
        console.warn('Sync draft status failed:', e);
      }
    }
    notifyServiceUpdate();
    return result;
  },

  // Vendor: Update service package
  updateService: async (id, updates) => {
    const response = await api.put(`/marketplace/vendor/services/${id}`, updates);
    notifyServiceUpdate();
    return response.data;
  },

  // Toggle active / paused status (Vendor)
  toggleStatus: async (id) => {
    const response = await api.patch(`/marketplace/vendor/services/${id}/toggle-status`);
    notifyServiceUpdate();
    return response.data;
  },

  // Toggle active / paused status (Admin)
  adminToggleStatus: async (id) => {
    const response = await api.patch(`/marketplace/admin/services/${id}/toggle-status`);
    notifyServiceUpdate();
    return response.data;
  },

  // Delete service
  deleteService: async (id) => {
    await api.delete(`/marketplace/vendor/services/${id}`);
    notifyServiceUpdate();
    return true;
  },

  // Organizer: Book service for event
  bookService: async (bookingData) => {
    const response = await api.post('/marketplace/bookings', bookingData);
    notifyBookingUpdate();
    return response.data;
  },

  // Get bookings (filtered by organizerId, vendorId, eventId, status)
  getBookings: async (filters = {}) => {
    const params = {};
    if (filters.organizerId) params.organizerId = filters.organizerId;
    if (filters.vendorId) params.vendorId = filters.vendorId;
    if (filters.eventId) params.eventId = filters.eventId;
    if (filters.status && filters.status !== 'ALL') params.status = filters.status;

    const response = await api.get('/marketplace/bookings', { params });
    return response.data || [];
  },

  // Get single booking by ID
  getBooking: async (id) => {
    const response = await api.get(`/marketplace/bookings/${id}`);
    return response.data;
  },

  // Update booking status (ACCEPTED, CONFIRMED, CANCELLED)
  updateBookingStatus: async (bookingId, status) => {
    const response = await api.patch(`/marketplace/bookings/${bookingId}/status`, { status });
    notifyBookingUpdate();
    return response.data;
  },

  // Organizer: Initiate PayOS deposit payment for booking
  payDeposit: async (id) => {
    const response = await api.post(`/marketplace/bookings/${id}/deposit-payment`);
    notifyBookingUpdate();
    return response.data;
  },

  // Organizer: Initiate PayOS shortfall payment for booking
  payShortfall: async (id) => {
    const response = await api.post(`/marketplace/bookings/${id}/shortfall-payment`);
    notifyBookingUpdate();
    return response.data;
  },

  // Site Survey Checklist & Technical Conditions
  getBookingSurvey: async (id) => {
    const response = await api.get(`/marketplace/bookings/${id}/survey`);
    return response.data;
  },

  submitBookingSurvey: async (id, data) => {
    const response = await api.put(`/marketplace/bookings/${id}/survey`, data);
    notifyBookingUpdate();
    return response.data;
  },

  reviewBookingSurvey: async (id, approved, vendorNote = '') => {
    const response = await api.post(`/marketplace/bookings/${id}/survey/review`, { approved, vendorNote });
    notifyBookingUpdate();
    return response.data;
  },

  // Electronic Contract & PDF
  getBookingContract: async (id) => {
    const response = await api.get(`/marketplace/bookings/${id}/contract`);
    return response.data;
  },

  signBookingContract: async (id, data) => {
    const response = await api.post(`/marketplace/bookings/${id}/contract/sign`, data);
    notifyBookingUpdate();
    return response.data;
  },

  downloadBookingContractPdf: async (id) => {
    const response = await api.get(`/marketplace/bookings/${id}/contract/pdf`, { responseType: 'blob' });
    return response.data;
  },

  // Organizer: Accept completed work
  acceptWork: async (id) => {
    const response = await api.post(`/marketplace/bookings/${id}/accept-work`);
    notifyBookingUpdate();
    return response.data;
  },

  // Organizer: Dispute completed work with reason
  disputeBooking: async (id, reason) => {
    const response = await api.post(`/marketplace/bookings/${id}/dispute`, { reason });
    notifyBookingUpdate();
    return response.data;
  },

  // Admin: List disputed or resolved bookings
  getAdminDisputes: async (status = 'DISPUTED') => {
    const response = await api.get('/marketplace/admin/disputes', { params: { status } });
    return response.data || [];
  },

  // Admin: Resolve a disputed booking (outcome: PAY_VENDOR | REFUND_ORGANIZER)
  resolveDispute: async (bookingId, { outcome, note }) => {
    const response = await api.post(`/marketplace/admin/disputes/${bookingId}/resolve`, { outcome, note });
    notifyBookingUpdate();
    return response.data;
  },

  // Admin: Get marketplace settings
  getMarketplaceSettings: async () => {
    const response = await api.get('/marketplace/admin/settings');
    return response.data;
  },

  // Admin: Update marketplace settings (e.g. { 'marketplace.acceptanceWindowHours': '72' })
  saveMarketplaceSettings: async (data) => {
    const response = await api.put('/marketplace/admin/settings', data);
    return response.data;
  },

  // Submit review for a service booking
  submitReview: async (reviewData) => {
    const response = await api.post('/marketplace/reviews', {
      bookingId: reviewData.bookingId,
      serviceId: reviewData.serviceId,
      serviceName: reviewData.serviceName,
      vendorId: reviewData.vendorId,
      vendorName: reviewData.vendorName,
      organizerId: reviewData.organizerId,
      organizerName: reviewData.organizerName,
      rating: reviewData.rating,
      tags: Array.isArray(reviewData.tags) ? reviewData.tags.join(', ') : (reviewData.tags || ''),
      comment: reviewData.comment || ''
    });
    notifyServiceUpdate();
    notifyBookingUpdate();
    return response.data;
  },

  // Get reviews for a service
  getServiceReviews: async (serviceId) => {
    try {
      const response = await api.get(`/marketplace/services/${serviceId}/reviews`);
      return response.data || [];
    } catch {
      return [];
    }
  },

  // ==========================================
  // Reverse Marketplace / RFP: Service Requests & Proposals
  // ==========================================

  // Get service requests (Organizer & Vendor)
  getServiceRequests: async (filters = {}) => {
    const params = {};
    if (filters.organizerId) params.organizerId = filters.organizerId;
    if (filters.categoryId && filters.categoryId !== 'all') params.categoryId = filters.categoryId;
    if (filters.status && filters.status !== 'ALL') params.status = filters.status;
    if (filters.search && filters.search.trim()) params.search = filters.search.trim();

    const response = await api.get('/marketplace/requests', { params });
    return response.data || [];
  },

  getServiceRequestById: async (id) => {
    const response = await api.get(`/marketplace/requests/${id}`);
    return response.data;
  },

  createServiceRequest: async (requestData) => {
    const response = await api.post('/marketplace/requests', requestData);
    notifyRequestUpdate();
    return response.data;
  },

  updateServiceRequestStatus: async (id, status) => {
    const response = await api.patch(`/marketplace/requests/${id}/status`, { status });
    notifyRequestUpdate();
    return response.data;
  },

  deleteServiceRequest: async (id) => {
    await api.delete(`/marketplace/requests/${id}`);
    notifyRequestUpdate();
    return true;
  },

  // Get proposals for a request (or by vendorId)
  getServiceProposals: async (requestId = null, vendorId = null) => {
    if (requestId) {
      const response = await api.get(`/marketplace/requests/${requestId}/proposals`);
      return response.data || [];
    }
    if (vendorId) {
      const response = await api.get('/marketplace/vendor/proposals');
      return response.data || [];
    }
    return [];
  },

  // Vendor submits proposal / quote for a service request
  submitProposal: async (proposalData) => {
    const depositAmount = proposalData.depositAmount || Math.round((Number(proposalData.proposedPrice) || 0) * 0.3);
    const response = await api.post(`/marketplace/requests/${proposalData.requestId}/proposals`, {
      ...proposalData,
      depositAmount
    });
    notifyProposalUpdate();
    notifyRequestUpdate();
    return response.data;
  },

  // Organizer accepts proposal -> auto convert to confirmed ServiceBooking
  acceptProposal: async (request, proposal) => {
    const response = await api.post(`/marketplace/proposals/${proposal.id}/accept`);
    notifyProposalUpdate();
    notifyRequestUpdate();
    notifyBookingUpdate();
    return response.data;
  },

  // Organizer rejects a specific proposal
  rejectProposal: async (proposalId) => {
    const response = await api.post(`/marketplace/proposals/${proposalId}/reject`);
    notifyProposalUpdate();
    notifyRequestUpdate();
    return response.data;
  },

  // Subscription helpers for cross-component sync
  subscribe: (callback) => {
    if (typeof window === 'undefined') return () => {};
    const handler = () => callback();
    window.addEventListener(SYNC_EVENT_NAME, handler);
    return () => {
      window.removeEventListener(SYNC_EVENT_NAME, handler);
    };
  },

  subscribeBookings: (callback) => {
    if (typeof window === 'undefined') return () => {};
    const handler = () => callback();
    window.addEventListener(BOOKINGS_SYNC_EVENT_NAME, handler);
    return () => {
      window.removeEventListener(BOOKINGS_SYNC_EVENT_NAME, handler);
    };
  },

  subscribeRequests: (callback) => {
    if (typeof window === 'undefined') return () => {};
    const handler = () => callback();
    window.addEventListener(REQUESTS_SYNC_EVENT_NAME, handler);
    return () => {
      window.removeEventListener(REQUESTS_SYNC_EVENT_NAME, handler);
    };
  },

  subscribeProposals: (callback) => {
    if (typeof window === 'undefined') return () => {};
    const handler = () => callback();
    window.addEventListener(PROPOSALS_SYNC_EVENT_NAME, handler);
    return () => {
      window.removeEventListener(PROPOSALS_SYNC_EVENT_NAME, handler);
    };
  }
};
