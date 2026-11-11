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

  // Vendor: Register new service package (status: PENDING)
  createService: async (serviceData) => {
    const response = await api.post('/marketplace/vendor/services', serviceData);
    notifyServiceUpdate();
    return response.data;
  },

  // Vendor: Update service package
  updateService: async (id, updates) => {
    const response = await api.put(`/marketplace/vendor/services/${id}`, updates);
    notifyServiceUpdate();
    return response.data;
  },

  // Toggle active / paused status
  toggleStatus: async (id) => {
    const response = await api.patch(`/marketplace/vendor/services/${id}/toggle-status`);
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

  // Update booking status (ACCEPTED, CONFIRMED, CANCELLED)
  updateBookingStatus: async (bookingId, status) => {
    const response = await api.patch(`/marketplace/bookings/${bookingId}/status`, { status });
    notifyBookingUpdate();
    return response.data;
  },

  // Submit review for a service booking
  submitReview: async (reviewData) => {
    let result = null;
    try {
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
      result = response.data;
    } catch (err) {
      console.warn('Backend review API call failed, saving to local sync:', err);
    }

    // Local storage sync as reliable cache/fallback
    if (typeof window !== 'undefined') {
      const localReview = result || {
        id: 'REV-' + Date.now(),
        ...reviewData,
        tags: Array.isArray(reviewData.tags) ? reviewData.tags.join(', ') : (reviewData.tags || ''),
        createdAt: new Date().toISOString()
      };
      const existingReviews = JSON.parse(localStorage.getItem('vendor_service_reviews') || '[]');
      const filtered = existingReviews.filter(r => r.bookingId !== reviewData.bookingId);
      filtered.unshift(localReview);
      localStorage.setItem('vendor_service_reviews', JSON.stringify(filtered));

      // Mark booking as reviewed
      const reviewedIds = JSON.parse(localStorage.getItem('reviewed_booking_ids') || '[]');
      if (!reviewedIds.includes(reviewData.bookingId)) {
        reviewedIds.push(reviewData.bookingId);
        localStorage.setItem('reviewed_booking_ids', JSON.stringify(reviewedIds));
      }
    }

    notifyServiceUpdate();
    notifyBookingUpdate();
    return result;
  },

  // Get reviews for a service
  getServiceReviews: async (serviceId) => {
    let remoteReviews = [];
    try {
      const response = await api.get(`/marketplace/services/${serviceId}/reviews`);
      if (Array.isArray(response.data)) {
        remoteReviews = response.data;
      }
    } catch {
      // ignore
    }

    let localReviews = [];
    if (typeof window !== 'undefined') {
      const stored = JSON.parse(localStorage.getItem('vendor_service_reviews') || '[]');
      localReviews = stored.filter(r => r.serviceId === serviceId);
    }

    // Merge without duplicates by bookingId or id
    const map = new Map();
    remoteReviews.forEach(r => map.set(r.bookingId || r.id, r));
    localReviews.forEach(r => {
      if (!map.has(r.bookingId || r.id)) {
        map.set(r.bookingId || r.id, r);
      }
    });
    return Array.from(map.values());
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
  }
};
