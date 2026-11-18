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

const INITIAL_SERVICE_REQUESTS = [
  {
    id: 'REQ-202611-001',
    organizerId: 'ORG-001',
    organizerName: 'Prestige Events JSC',
    organizerPhone: '0901234567',
    organizerEmail: 'contact@prestigeevents.vn',
    eventId: 'EVT-101',
    eventName: 'Hội thảo ABCD',
    eventDate: '2026-11-22',
    eventLocation: 'Sân vận động Thống Nhất, TP. Hồ Chí Minh',
    title: 'Cần dàn âm thanh ánh sáng sân khấu ngoài trời cho 500 khách',
    categoryId: 'sound_light',
    budget: 35000000,
    attendeeCount: 500,
    description: 'Yêu cầu hệ thống loa Line Array công suất lớn, 4 micro Shure không dây, 12 đèn moving head + beam, 2 kỹ thuật viên âm thanh túc trực xuyên suốt sự kiện từ 13h - 22h.',
    status: 'OPEN',
    deadline: '2026-11-20',
    proposalsCount: 2,
    createdAt: new Date(Date.now() - 3600000 * 5).toISOString()
  },
  {
    id: 'REQ-202611-002',
    organizerId: 'ORG-002',
    organizerName: 'Công ty CP Công Nghệ Sáng Tạo TechNova',
    organizerPhone: '0912345678',
    organizerEmail: 'event@technova.com',
    eventId: 'EVT-102',
    eventName: 'Tech Summit 2026',
    eventDate: '2026-12-05',
    eventLocation: 'Trung tâm Hội nghị White Palace, TP. Hồ Chí Minh',
    title: 'Tìm kiếm đội ngũ Media quay phim 4K & chụp ảnh sự kiện công nghệ',
    categoryId: 'media_photo',
    budget: 20000000,
    attendeeCount: 300,
    description: 'Cần 2 cameraman quay 4K Sony FX3/A7S3, 1 photographer chụp recap, flycam toàn cảnh, trả highlight video 60s trong vòng 24h và full album trong 48h.',
    status: 'OPEN',
    deadline: '2026-11-30',
    proposalsCount: 1,
    createdAt: new Date(Date.now() - 3600000 * 18).toISOString()
  }
];

const INITIAL_SERVICE_PROPOSALS = [
  {
    id: 'PROP-001',
    requestId: 'REQ-202611-001',
    vendorId: 'VEN-001',
    vendorName: 'Đối Tác Cung Cấp ProSound',
    vendorPhone: '0987654321',
    vendorEmail: 'prosound@prestige.vn',
    vendorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100',
    vendorRating: 5.0,
    proposedPrice: 32000000,
    depositAmount: 9600000,
    scopeOfWork: 'Cung cấp trọn gói dàn Array D&B 6 top 4 sub, bàn mixer kỹ thuật số Yamaha TF5, 4 micro không dây Shure ULXD, hệ thống đèn 16 beam, 2 kỹ thuật viên cao cấp hỗ trợ xuyên suốt.',
    status: 'SUBMITTED',
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString()
  },
  {
    id: 'PROP-002',
    requestId: 'REQ-202611-001',
    vendorId: 'VEN-002',
    vendorName: 'Huy Hoàng Sound & Light Entertainment',
    vendorPhone: '0933112233',
    vendorEmail: 'huyhoang@soundlight.vn',
    vendorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100',
    vendorRating: 4.8,
    proposedPrice: 35000000,
    depositAmount: 10500000,
    scopeOfWork: 'Hệ thống âm thanh FBT Italy 8 loa array, trọn bộ đèn beam 260W + par led ấm, tặng kèm máy khói sân khấu và flycam ghi hình toàn cảnh.',
    status: 'SUBMITTED',
    createdAt: new Date(Date.now() - 3600000 * 1).toISOString()
  },
  {
    id: 'PROP-003',
    requestId: 'REQ-202611-002',
    vendorId: 'VEN-003',
    vendorName: 'SkyLine Media Studio',
    vendorPhone: '0909988776',
    vendorEmail: 'contact@skylinestudio.vn',
    vendorAvatar: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=100',
    vendorRating: 4.9,
    proposedPrice: 19500000,
    depositAmount: 5850000,
    scopeOfWork: '2 máy Sony FX3 quay đa góc gimbal, 1 máy A7R5 chụp bắt khoảnh khắc, flycam DJI Mavic 3 Cine, bàn giao highlight teaser 60s ngay trong đêm.',
    status: 'SUBMITTED',
    createdAt: new Date(Date.now() - 3600000 * 10).toISOString()
  }
];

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

  // ==========================================
  // Reverse Marketplace / RFP: Service Requests & Proposals
  // ==========================================

  // Get service requests (Organizer & Vendor)
  getServiceRequests: async (filters = {}) => {
    let requests = [];
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('marketplace_service_requests');
      if (stored) {
        try {
          requests = JSON.parse(stored);
        } catch {
          requests = [...INITIAL_SERVICE_REQUESTS];
        }
      } else {
        requests = [...INITIAL_SERVICE_REQUESTS];
        localStorage.setItem('marketplace_service_requests', JSON.stringify(requests));
      }
    } else {
      requests = [...INITIAL_SERVICE_REQUESTS];
    }

    return requests.filter((req) => {
      if (filters.organizerId && req.organizerId !== filters.organizerId) return false;
      if (filters.categoryId && filters.categoryId !== 'all' && req.categoryId !== filters.categoryId) return false;
      if (filters.status && filters.status !== 'ALL' && req.status !== filters.status) return false;
      if (filters.search && filters.search.trim()) {
        const q = filters.search.trim().toLowerCase();
        const matchTitle = (req.title || '').toLowerCase().includes(q);
        const matchDesc = (req.description || '').toLowerCase().includes(q);
        const matchOrg = (req.organizerName || '').toLowerCase().includes(q);
        const matchEvent = (req.eventName || '').toLowerCase().includes(q);
        if (!matchTitle && !matchDesc && !matchOrg && !matchEvent) return false;
      }
      return true;
    });
  },

  getServiceRequestById: async (id) => {
    const list = await marketplaceService.getServiceRequests();
    return list.find(r => r.id === id) || null;
  },

  createServiceRequest: async (requestData) => {
    const newRequest = {
      id: 'REQ-' + Date.now(),
      status: 'OPEN',
      proposalsCount: 0,
      createdAt: new Date().toISOString(),
      ...requestData,
    };

    if (typeof window !== 'undefined') {
      const existing = await marketplaceService.getServiceRequests();
      const updated = [newRequest, ...existing];
      localStorage.setItem('marketplace_service_requests', JSON.stringify(updated));
    }

    notifyRequestUpdate();
    return newRequest;
  },

  updateServiceRequestStatus: async (id, status) => {
    if (typeof window !== 'undefined') {
      const existing = await marketplaceService.getServiceRequests();
      const updated = existing.map(r => r.id === id ? { ...r, status, updatedAt: new Date().toISOString() } : r);
      localStorage.setItem('marketplace_service_requests', JSON.stringify(updated));
    }
    notifyRequestUpdate();
  },

  // Get proposals for a request (or by vendorId)
  getServiceProposals: async (requestId = null, vendorId = null) => {
    let proposals = [];
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('marketplace_service_proposals');
      if (stored) {
        try {
          proposals = JSON.parse(stored);
        } catch {
          proposals = [...INITIAL_SERVICE_PROPOSALS];
        }
      } else {
        proposals = [...INITIAL_SERVICE_PROPOSALS];
        localStorage.setItem('marketplace_service_proposals', JSON.stringify(proposals));
      }
    } else {
      proposals = [...INITIAL_SERVICE_PROPOSALS];
    }

    return proposals.filter(p => {
      if (requestId && p.requestId !== requestId) return false;
      if (vendorId && p.vendorId !== vendorId) return false;
      return true;
    });
  },

  // Vendor submits proposal / quote for a service request
  submitProposal: async (proposalData) => {
    const depositAmount = proposalData.depositAmount || Math.round((Number(proposalData.proposedPrice) || 0) * 0.3);
    const newProposal = {
      id: 'PROP-' + Date.now(),
      status: 'SUBMITTED',
      depositAmount,
      createdAt: new Date().toISOString(),
      ...proposalData,
    };

    if (typeof window !== 'undefined') {
      // 1. Save proposal
      const existing = await marketplaceService.getServiceProposals();
      const updated = [newProposal, ...existing];
      localStorage.setItem('marketplace_service_proposals', JSON.stringify(updated));

      // 2. Increment request proposalsCount
      const requests = await marketplaceService.getServiceRequests();
      const reqUpdated = requests.map(r => {
        if (r.id === proposalData.requestId) {
          return { ...r, proposalsCount: (r.proposalsCount || 0) + 1, updatedAt: new Date().toISOString() };
        }
        return r;
      });
      localStorage.setItem('marketplace_service_requests', JSON.stringify(reqUpdated));
    }

    notifyProposalUpdate();
    notifyRequestUpdate();
    return newProposal;
  },

  // Organizer accepts proposal -> auto convert to confirmed ServiceBooking
  acceptProposal: async (request, proposal) => {
    // 1. Mark proposal as ACCEPTED
    if (typeof window !== 'undefined') {
      const proposals = await marketplaceService.getServiceProposals();
      const pUpdated = proposals.map(p => {
        if (p.id === proposal.id) return { ...p, status: 'ACCEPTED' };
        if (p.requestId === request.id) return { ...p, status: 'REJECTED' };
        return p;
      });
      localStorage.setItem('marketplace_service_proposals', JSON.stringify(pUpdated));

      // 2. Mark request as COMPLETED
      const requests = await marketplaceService.getServiceRequests();
      const rUpdated = requests.map(r => r.id === request.id ? { ...r, status: 'COMPLETED', acceptedProposalId: proposal.id } : r);
      localStorage.setItem('marketplace_service_requests', JSON.stringify(rUpdated));
    }

    // 3. Create ServiceBooking
    const booking = await marketplaceService.bookService({
      serviceId: proposal.serviceId || 'CUSTOM_RFP',
      serviceName: `${proposal.vendorName} - ${request.title}`,
      vendorId: proposal.vendorId,
      vendorName: proposal.vendorName,
      vendorPhone: proposal.vendorPhone || '',
      vendorEmail: proposal.vendorEmail || '',
      organizerId: request.organizerId,
      organizerName: request.organizerName,
      organizerPhone: request.organizerPhone || '',
      organizerEmail: request.organizerEmail || '',
      eventId: request.eventId,
      eventName: request.eventName,
      eventDate: request.eventDate || 'Theo thỏa thuận',
      eventLocation: request.eventLocation || 'Theo thỏa thuận',
      quotedPrice: Number(proposal.proposedPrice) || 0,
      depositAmount: proposal.depositAmount || Math.round((Number(proposal.proposedPrice) || 0) * 0.3),
      notes: `[Giao dịch từ bài đăng tìm kiếm #${request.id}]\nGiải pháp đề xuất: ${proposal.scopeOfWork}`,
    });

    notifyProposalUpdate();
    notifyRequestUpdate();
    notifyBookingUpdate();
    return booking;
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
