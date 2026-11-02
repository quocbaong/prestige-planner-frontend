import { marketplaceService } from '@/services/vendor/marketplaceService';
import { eventService } from '@/services/events/eventService';

const STORAGE_PREFIX = 'prestige_chat_real_v2_';

// Auto-purge old obsolete mock data caches from previous whelp/template runs
const purgeObsoleteMocks = () => {
  if (typeof window === 'undefined') return;
  try {
    const obsoleteKeys = [
      'prestige_chat_whelp_v4_ORGANIZER',
      'prestige_chat_whelp_v4_VENDOR',
      'prestige_chat_whelp_v3_ORGANIZER',
      'prestige_chat_whelp_v3_VENDOR',
      'prestige_chat_conversations',
      'prestige_chat_mock_v1'
    ];
    obsoleteKeys.forEach((key) => localStorage.removeItem(key));
  } catch (e) {
    console.warn('Failed to clear obsolete mock caches:', e);
  }
};

purgeObsoleteMocks();

// Helper to format currency
const formatVND = (num) => {
  if (!num && num !== 0) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
};

// Initial Vietnamese seed conversations when backend has not recorded bookings yet
const SEED_ORGANIZER_CONVERSATIONS = [
  {
    id: 'conv-vendor-sound',
    partnerId: 'vendor-sound-01',
    partnerName: 'Lê Phan Quốc Đại',
    partnerRole: 'Giám đốc Kỹ thuật & Vận hành',
    partnerCompany: 'Prestige Sound & Stage Solutions',
    partnerAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    partnerInitials: 'QĐ',
    partnerPhone: '0904 444 444',
    partnerEmail: 'vendor@prestigeplanner.com',
    partnerWorkingHours: 'Thứ 2 - Thứ 7: 08:00 - 18:00',
    partnerOnline: true,
    eventName: 'Hội nghị Công nghệ & Chuyển đổi số 2026',
    eventDate: '15/11/2026 - 17/11/2026',
    eventVenue: 'Trung tâm Hội chợ & Triển lãm Sài Gòn (SECC), Q.7, TP.HCM',
    servicePackage: 'Gói Âm thanh - Ánh sáng Sân khấu Line Array 1200 khách',
    contractValue: '₫68,000,000',
    contractStatus: 'ĐÃ TIẾP NHẬN',
    unreadCount: 0,
    isPinned: true,
    lastMessageSnippet: 'Dạ bên em đã sẵn sàng kỹ thuật viên setup từ 13h30 rồi ạ!',
    lastMessageTime: '14:44',
    messages: [
      {
        id: 'msg-s1',
        sender: 'partner',
        text: 'Chào Ban Tổ Chức Prestige Events! Bên em đã nhận được yêu cầu kỹ thuật cho sự kiện tại SECC vào ngày 15/11.',
        time: '14:30',
        rawTime: '14:30'
      },
      {
        id: 'msg-s2',
        sender: 'me',
        text: 'Chào anh Đại, SECC sẽ bắt đầu bàn giao mặt bằng từ 14h. Các bạn có thể điều phối đội setup xong trước 20h cùng ngày để tổng duyệt không?',
        time: '14:35',
        rawTime: '14:35'
      },
      {
        id: 'msg-s3',
        sender: 'me',
        attachment: {
          name: 'So_do_mat_bang_SECC_HallA.pdf',
          size: '1.45 MB',
          type: 'pdf'
        },
        time: '14:38',
        rawTime: '14:38'
      },
      {
        id: 'msg-s4',
        sender: 'partner',
        text: 'Cảm ơn anh Tuấn đã gửi sơ đồ mặt bằng chi tiết. Đội kỹ thuật đã kiểm tra nguồn điện 3 pha và vị trí treo loa Line Array.',
        time: '14:41',
        rawTime: '14:41'
      },
      {
        id: 'msg-s5',
        sender: 'partner',
        text: 'Dạ bên em đã sẵn sàng kỹ thuật viên setup từ 13h30 rồi ạ!',
        time: '14:44',
        rawTime: '14:44'
      }
    ]
  },
  {
    id: 'conv-vendor-led',
    partnerId: 'vendor-led-02',
    partnerName: 'Trần Hoàng Nam',
    partnerRole: 'Phụ trách Kỹ thuật Màn hình',
    partnerCompany: 'Hoàng Nam Visual & LED Display',
    partnerAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    partnerInitials: 'HN',
    partnerPhone: '0912 345 678',
    partnerEmail: 'hoangnam.led@prestigeplanner.com',
    partnerWorkingHours: 'Thứ 2 - Thứ 6: 08:30 - 17:30',
    partnerOnline: true,
    eventName: 'Lễ Ra Mắt Sản Phẩm & Tri Ân Khách Hàng 2026',
    eventDate: '22/11/2026',
    eventVenue: 'White Palace Hoàng Văn Thụ, Q. Phú Nhuận, TP.HCM',
    servicePackage: 'Màn hình LED P2.5 Indoor cong 40m² độ nét cao',
    contractValue: '₫42,000,000',
    contractStatus: 'CHỜ DUYỆT',
    unreadCount: 1,
    lastMessageSnippet: 'Bên em vừa xuất bản thiết kế 3D màn hình LED, anh xem qua nhé.',
    lastMessageTime: '10:15',
    messages: [
      {
        id: 'msg-l1',
        sender: 'partner',
        text: 'Chào Ban Tổ Chức, bên em đã lên layout màn hình LED P2.5 cong 40m² với tỷ lệ chuẩn 16:9 cho bài thuyết trình.',
        time: '10:12',
        rawTime: '10:12'
      },
      {
        id: 'msg-l2',
        sender: 'partner',
        text: 'Bên em vừa xuất bản thiết kế 3D màn hình LED, anh xem qua nhé.',
        time: '10:15',
        rawTime: '10:15'
      }
    ]
  },
  {
    id: 'conv-system-support',
    partnerId: 'support-cskh',
    partnerName: 'Hỗ Trợ Kỹ Thuật Prestige Planner',
    partnerRole: 'Trung Tâm Chăm Sóc Khách Hàng Sàn',
    partnerCompany: 'Prestige Planner Support Operations',
    partnerAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
    partnerInitials: 'PP',
    partnerPhone: '1900 6868',
    partnerEmail: 'support@prestigeplanner.com',
    partnerWorkingHours: 'Hỗ trợ 24/7 trực tuyến',
    partnerOnline: true,
    eventName: 'Hệ thống Quản lý Sự kiện & Chợ Dịch vụ',
    eventDate: 'Toàn thời gian',
    eventVenue: 'Trung tâm Vận hành Sàn Prestige Planner',
    servicePackage: 'Kênh Chăm sóc Đối tác & Ban Tổ Chức',
    contractValue: 'Miễn phí',
    contractStatus: 'HOẠT ĐỘNG',
    unreadCount: 0,
    lastMessageSnippet: 'Chúc quý khách có những sự kiện thành công và bùng nổ!',
    lastMessageTime: '08:00',
    messages: [
      {
        id: 'msg-sup1',
        sender: 'partner',
        text: 'Chào mừng quý khách đến với hệ thống Prestige Planner! Kênh liên lạc trực tiếp giữa Nhà tổ chức và Đối tác cung cấp dịch vụ luôn sẵn sàng phục vụ 24/7.',
        time: '08:00',
        rawTime: '08:00'
      },
      {
        id: 'msg-sup2',
        sender: 'partner',
        text: 'Chúc quý khách có những sự kiện thành công và bùng nổ!',
        time: '08:00',
        rawTime: '08:00'
      }
    ]
  }
];

const SEED_VENDOR_CONVERSATIONS = [
  {
    id: 'conv-organizer-prestige',
    partnerId: 'organizer-prestige-01',
    partnerName: 'Nguyễn Minh Tuấn',
    partnerRole: 'Trưởng ban Điều phối Sự kiện',
    partnerCompany: 'Prestige Events JSC',
    partnerAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
    partnerInitials: 'MT',
    partnerPhone: '0901 234 567',
    partnerEmail: 'organizer@prestigeplanner.com',
    partnerWorkingHours: 'Thứ 2 - Thứ 6: 08:30 - 17:30',
    partnerOnline: true,
    eventName: 'Hội nghị Công nghệ & Chuyển đổi số 2026',
    eventDate: '15/11/2026 - 17/11/2026',
    eventVenue: 'Trung tâm Hội chợ & Triển lãm Sài Gòn (SECC), Q.7, TP.HCM',
    servicePackage: 'Gói Âm thanh - Ánh sáng Sân khấu Line Array 1200 khách',
    contractValue: '₫68,000,000',
    contractStatus: 'ĐÃ KÝ HỢP ĐỒNG',
    unreadCount: 0,
    isPinned: true,
    lastMessageSnippet: 'Tuyệt vời, bên mình sẽ cử người đón đội kỹ thuật lúc 13h30 nhé!',
    lastMessageTime: '14:45',
    messages: [
      {
        id: 'msg-v1',
        sender: 'partner',
        text: 'Chào anh Đại, phía Ban Tổ Chức đã tiếp nhận gói âm thanh ánh sáng cho Tech Summit 2026 tại SECC.',
        time: '14:32',
        rawTime: '14:32'
      },
      {
        id: 'msg-v2',
        sender: 'me',
        text: 'Dạ chào anh Tuấn! Bên em đã chuẩn bị xong cấu hình loa d&b audiotechnik và bàn mixer kỹ thuật số Allen & Heath cho chương trình.',
        time: '14:36',
        rawTime: '14:36'
      },
      {
        id: 'msg-v3',
        sender: 'partner',
        text: 'Mặt bằng hội trường A sẽ bắt đầu mở cửa từ 14h ngày 15/11. Các bạn nhớ mang theo thẻ thi công và kiểm định an toàn điện nhé.',
        time: '14:40',
        rawTime: '14:40'
      },
      {
        id: 'msg-v4',
        sender: 'me',
        text: 'Dạ chắc chắn rồi ạ! Giấy tờ và chứng chỉ kỹ thuật viên bên em đã chuẩn bị đầy đủ.',
        time: '14:42',
        rawTime: '14:42'
      },
      {
        id: 'msg-v5',
        sender: 'partner',
        text: 'Tuyệt vời, bên mình sẽ cử người đón đội kỹ thuật lúc 13h30 nhé!',
        time: '14:45',
        rawTime: '14:45'
      }
    ]
  },
  {
    id: 'conv-organizer-techfest',
    partnerId: 'organizer-techfest-02',
    partnerName: 'Đặng Quỳnh Trang',
    partnerRole: 'Giám đốc Chương trình',
    partnerCompany: 'TechFest Innovation Hub Vietnam',
    partnerAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
    partnerInitials: 'QT',
    partnerPhone: '0938 112 233',
    partnerEmail: 'trang.dang@techfest.org',
    partnerWorkingHours: 'Thứ 2 - Thứ 6: 09:00 - 18:00',
    partnerOnline: true,
    eventName: 'TechFest Vietnam 2026 Innovation Awards',
    eventDate: '28/11/2026',
    eventVenue: 'Trung tâm Hội nghị Quốc gia, Hà Nội',
    servicePackage: 'Hệ thống Hiệu ứng Kỹ xảo & Ánh sáng Sân khấu Đêm Gala',
    contractValue: '₫85,000,000',
    contractStatus: 'CHỜ XÁC NHẬN',
    unreadCount: 1,
    lastMessageSnippet: 'Bên mình muốn trao đổi thêm về hiệu ứng pháo sáng lạnh cho phần trao giải.',
    lastMessageTime: '11:20',
    messages: [
      {
        id: 'msg-t1',
        sender: 'partner',
        text: 'Chào anh, Ban Tổ Chức TechFest 2026 đã xem hồ sơ năng lực của bên mình trên sàn Prestige Planner.',
        time: '11:18',
        rawTime: '11:18'
      },
      {
        id: 'msg-t2',
        sender: 'partner',
        text: 'Bên mình muốn trao đổi thêm về hiệu ứng pháo sáng lạnh cho phần trao giải.',
        time: '11:20',
        rawTime: '11:20'
      }
    ]
  },
  {
    id: 'conv-vendor-marketplace-support',
    partnerId: 'support-mp',
    partnerName: 'Điều Phối Đơn Hàng Sàn',
    partnerRole: 'Ban Quản Trị Sàn Cung Ứng',
    partnerCompany: 'Prestige Marketplace Management',
    partnerAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
    partnerInitials: 'PP',
    partnerPhone: '1900 6868',
    partnerEmail: 'marketplace@prestigeplanner.com',
    partnerWorkingHours: 'Hỗ trợ 24/7 trực tuyến',
    partnerOnline: true,
    eventName: 'Cổng Quản lý Đơn hàng & Hợp đồng Dịch vụ',
    eventDate: 'Toàn thời gian',
    eventVenue: 'Hệ thống Sàn Prestige Planner',
    servicePackage: 'Thông báo & Xác nhận Hợp đồng',
    contractValue: 'Miễn phí',
    contractStatus: 'HOẠT ĐỘNG',
    unreadCount: 0,
    lastMessageSnippet: 'Hệ thống đã tự động bảo đảm thanh toán tạm giữ ký quỹ cho đơn hàng của bạn.',
    lastMessageTime: '09:00',
    messages: [
      {
        id: 'msg-mv1',
        sender: 'partner',
        text: 'Chào mừng quý Nhà cung cấp! Khi Ban Tổ Chức gửi yêu cầu thuê, thông tin và chi tiết đơn hàng sẽ tự động xuất hiện tại đây để đôi bên trao đổi kỹ thuật.',
        time: '09:00',
        rawTime: '09:00'
      },
      {
        id: 'msg-mv2',
        sender: 'partner',
        text: 'Hệ thống đã tự động bảo đảm thanh toán tạm giữ ký quỹ cho đơn hàng của bạn.',
        time: '09:00',
        rawTime: '09:00'
      }
    ]
  }
];

export const chatService = {
  /**
   * Load real conversations from Backend APIs + localStorage
   */
  loadRealConversations: async (role = 'ORGANIZER', currentUser = null) => {
    const isVendor = role === 'VENDOR';
    const storageKey = `${STORAGE_PREFIX}${role}`;

    // Read saved user messages from localStorage first
    let savedLocal = [];
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        savedLocal = JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Error reading chat localStorage:', e);
    }

    // Try to fetch real bookings from marketplace-service
    let realBookings = [];
    let realServices = [];
    let realEvents = [];

    try {
      const filterParams = isVendor
        ? (currentUser?.id ? { vendorId: currentUser.id } : {})
        : (currentUser?.id ? { organizerId: currentUser.id } : {});

      const [bookingsRes, servicesRes] = await Promise.all([
        marketplaceService.getBookings(filterParams).catch(() => []),
        marketplaceService.getServices({ status: 'ACTIVE' }).catch(() => [])
      ]);

      realBookings = Array.isArray(bookingsRes) ? bookingsRes : [];
      realServices = Array.isArray(servicesRes) ? servicesRes : [];

      if (!isVendor) {
        const eventsRes = await eventService.getEvents().catch(() => ({ data: [] }));
        realEvents = Array.isArray(eventsRes?.data) ? eventsRes.data : [];
      }
    } catch (err) {
      console.warn('Could not fetch real data from backend, falling back to local/seed:', err);
    }

    // Map real backend bookings to conversations
    const mappedFromBookings = realBookings.map((b) => {
      const matchedService = realServices.find((s) => s.id === b.serviceId);
      const convId = `conv-booking-${b.id}`;

      if (isVendor) {
        // As a Vendor, the partner is the Organizer who made this booking
        return {
          id: convId,
          bookingId: b.id,
          partnerId: b.organizerId || 'organizer-unknown',
          partnerName: b.organizerName || 'Nhà tổ chức Sự kiện',
          partnerRole: 'Ban Tổ Chức Sự Kiện',
          partnerCompany: b.organizerName || 'Prestige Events Partner',
          partnerAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
          partnerInitials: (b.organizerName || 'BTC').split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase(),
          partnerPhone: b.organizerPhone || '0901 234 567',
          partnerEmail: b.organizerEmail || 'organizer@prestigeplanner.com',
          partnerWorkingHours: 'Thứ 2 - Thứ 6: 08:30 - 17:30',
          partnerOnline: true,
          eventName: b.eventName || 'Sự kiện Doanh nghiệp',
          eventDate: b.eventDate || 'Theo thỏa thuận',
          eventVenue: b.eventLocation || 'Địa điểm tổ chức theo thỏa thuận',
          servicePackage: b.serviceName || matchedService?.name || 'Gói dịch vụ sự kiện',
          contractValue: formatVND(b.quotedPrice || matchedService?.price),
          contractStatus: b.status === 'CONFIRMED' ? 'ĐÃ TIẾP NHẬN' : (b.status === 'ACCEPTED' ? 'ĐÃ TIẾP NHẬN' : 'CHỜ XÁC NHẬN'),
          unreadCount: 0,
          lastMessageSnippet: b.notes ? `Ghi chú: ${b.notes}` : 'Yêu cầu dịch vụ mới từ Ban Tổ Chức',
          lastMessageTime: b.createdAt ? new Date(b.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Vừa xong',
          messages: [
            {
              id: `msg-init-${b.id}`,
              sender: 'partner',
              text: b.notes
                ? `Chào quý đối tác! Chúng tôi gửi yêu cầu thuê dịch vụ "${b.serviceName}". Ghi chú: ${b.notes}`
                : `Chào quý đối tác! Ban Tổ Chức gửi yêu cầu thuê dịch vụ "${b.serviceName}" cho sự kiện "${b.eventName}".`,
              time: 'Vừa xong',
              rawTime: new Date().toISOString()
            }
          ]
        };
      } else {
        // As an Organizer, the partner is the Vendor providing this service
        return {
          id: convId,
          bookingId: b.id,
          partnerId: b.vendorId || matchedService?.vendorId || 'vendor-unknown',
          partnerName: b.vendorName || matchedService?.vendorName || 'Đối Tác Cung Cấp Vendor',
          partnerRole: 'Nhà cung cấp Dịch vụ',
          partnerCompany: b.vendorName || matchedService?.vendorName || 'Đơn vị Dịch vụ Sự kiện',
          partnerAvatar: matchedService?.vendorAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
          partnerInitials: (b.vendorName || 'VD').split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase(),
          partnerPhone: b.vendorPhone || matchedService?.vendorPhone || '0904 444 444',
          partnerEmail: b.vendorEmail || matchedService?.vendorEmail || 'vendor@prestigeplanner.com',
          partnerWorkingHours: 'Thứ 2 - Thứ 7: 08:00 - 18:00',
          partnerOnline: true,
          eventName: b.eventName || 'Hội nghị Công nghệ & Chuyển đổi số 2026',
          eventDate: b.eventDate || 'Theo thỏa thuận',
          eventVenue: b.eventLocation || 'Trung tâm Hội chợ và Triển lãm Sài Gòn (SECC)',
          servicePackage: b.serviceName || matchedService?.name || 'Gói dịch vụ sự kiện',
          contractValue: formatVND(b.quotedPrice || matchedService?.price),
          contractStatus: b.status === 'CONFIRMED' ? 'ĐÃ TIẾP NHẬN' : (b.status === 'ACCEPTED' ? 'ĐÃ TIẾP NHẬN' : 'CHỜ DUYỆT'),
          unreadCount: 0,
          lastMessageSnippet: 'Yêu cầu dịch vụ sự kiện đã được gửi tới nhà cung cấp.',
          lastMessageTime: b.createdAt ? new Date(b.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Vừa xong',
          messages: [
            {
              id: `msg-init-${b.id}`,
              sender: 'me',
              text: `Chào đối tác ${b.vendorName}! Chúng tôi đã tạo yêu cầu thuê dịch vụ "${b.serviceName}" cho sự kiện "${b.eventName}". Mong sớm nhận được phản hồi kỹ thuật từ phía các bạn.`,
              time: 'Vừa xong',
              rawTime: new Date().toISOString()
            }
          ]
        };
      }
    });

    // Baseline seeds if backend is empty
    const seedList = isVendor ? SEED_VENDOR_CONVERSATIONS : SEED_ORGANIZER_CONVERSATIONS;

    // Merge: Combine mapped bookings with seedList, eliminating duplicates by ID
    const combined = [...mappedFromBookings];
    seedList.forEach((seed) => {
      if (!combined.some((c) => c.id === seed.id || (c.partnerEmail && c.partnerEmail === seed.partnerEmail))) {
        combined.push(seed);
      }
    });

    // Rehydrate any user messages already stored locally for these conversations
    if (Array.isArray(savedLocal) && savedLocal.length > 0) {
      return combined.map((conv) => {
        const localMatch = savedLocal.find((l) => l.id === conv.id || l.partnerEmail === conv.partnerEmail);
        if (localMatch) {
          return {
            ...conv,
            messages: Array.isArray(localMatch.messages) && localMatch.messages.length > 0 ? localMatch.messages : conv.messages,
            lastMessageSnippet: localMatch.lastMessageSnippet || conv.lastMessageSnippet,
            lastMessageTime: localMatch.lastMessageTime || conv.lastMessageTime,
            unreadCount: localMatch.unreadCount ?? conv.unreadCount,
            isPinned: localMatch.isPinned !== undefined ? localMatch.isPinned : (conv.isPinned || false)
          };
        }
        return conv;
      });
    }

    // Save initial cleaned version
    try {
      localStorage.setItem(storageKey, JSON.stringify(combined));
    } catch (e) {
      console.warn('Could not save real chat conversations:', e);
    }

    return combined;
  },

  /**
   * Save conversations state to localStorage
   */
  saveConversations: (role, conversations) => {
    if (typeof window === 'undefined') return;
    try {
      const storageKey = `${STORAGE_PREFIX}${role}`;
      localStorage.setItem(storageKey, JSON.stringify(conversations));
    } catch (e) {
      console.warn('Failed to save chat to localStorage:', e);
    }
  },

  /**
   * Send a new message in conversation
   */
  appendMessage: (conversations, convId, messageData) => {
    return conversations.map((conv) => {
      if (conv.id === convId) {
        const updatedMessages = [...(conv.messages || []), messageData];
        return {
          ...conv,
          messages: updatedMessages,
          lastMessageSnippet: messageData.text || messageData.attachment?.name || 'Đã gửi tệp',
          lastMessageTime: messageData.time || 'Vừa xong'
        };
      }
      return conv;
    });
  },

  /**
   * Create or open a conversation from an incoming Service or Order object
   */
  findOrCreateFromContext: (conversations, { service, order, initialMessage, currentRole }) => {
    const isVendor = currentRole === 'VENDOR';

    if (service) {
      // Find existing
      const existing = conversations.find(
        (c) => c.partnerId === service.vendorId || (service.vendorEmail && c.partnerEmail === service.vendorEmail)
      );

      if (existing) {
        if (initialMessage) {
          const newMsg = {
            id: `msg-direct-${Date.now()}`,
            sender: 'me',
            text: initialMessage,
            time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
            rawTime: new Date().toISOString()
          };
          const updatedConvs = conversations.map((c) =>
            c.id === existing.id
              ? {
                  ...c,
                  messages: [...(c.messages || []), newMsg],
                  lastMessageSnippet: initialMessage,
                  lastMessageTime: newMsg.time
                }
              : c
          );
          return { conversations: updatedConvs, activeId: existing.id };
        }
        return { conversations, activeId: existing.id };
      }

      // Create new conversation
      const newId = `conv-service-${service.id || Date.now()}`;
      const newConv = {
        id: newId,
        partnerId: service.vendorId || `vendor-${Date.now()}`,
        partnerName: service.vendorName || 'Đối tác Cung cấp',
        partnerRole: 'Nhà cung cấp Dịch vụ',
        partnerCompany: service.vendorName || 'Đơn vị Dịch vụ',
        partnerAvatar: service.vendorAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        partnerInitials: (service.vendorName || 'VD').split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase(),
        partnerPhone: service.vendorPhone || '0904 444 444',
        partnerEmail: service.vendorEmail || 'vendor@prestigeplanner.com',
        partnerWorkingHours: 'Thứ 2 - Thứ 7: 08:00 - 18:00',
        partnerOnline: true,
        eventName: 'Sự kiện trao đổi dịch vụ',
        eventDate: 'Theo thỏa thuận',
        eventVenue: 'Địa điểm tổ chức sự kiện',
        servicePackage: service.name || 'Gói dịch vụ sự kiện',
        contractValue: formatVND(service.price),
        contractStatus: 'ĐANG TRAO ĐỔI',
        unreadCount: 0,
        lastMessageSnippet: initialMessage || 'Bắt đầu cuộc trao đổi',
        lastMessageTime: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        messages: initialMessage
          ? [
              {
                id: `msg-direct-${Date.now()}`,
                sender: 'me',
                text: initialMessage,
                time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
                rawTime: new Date().toISOString()
              }
            ]
          : []
      };

      return {
        conversations: [newConv, ...conversations],
        activeId: newId
      };
    }

    if (order) {
      // Find existing
      const existing = conversations.find(
        (c) => c.bookingId === order.id || (order.organizer?.id && c.partnerId === order.organizer.id)
      );

      if (existing) {
        return { conversations, activeId: existing.id };
      }

      // Create new conversation from Order
      const newId = `conv-order-${order.id || Date.now()}`;
      const newConv = {
        id: newId,
        bookingId: order.id,
        partnerId: order.organizer?.id || `organizer-${Date.now()}`,
        partnerName: order.organizer?.name || 'Nhà tổ chức sự kiện',
        partnerRole: 'Ban Tổ Chức Sự Kiện',
        partnerCompany: order.organizer?.company || order.organizer?.name || 'Prestige Events Partner',
        partnerAvatar: order.organizer?.avatar || 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
        partnerInitials: (order.organizer?.name || 'BTC').split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase(),
        partnerPhone: order.organizer?.phone || '0901 234 567',
        partnerEmail: order.organizer?.email || 'organizer@prestigeplanner.com',
        partnerWorkingHours: 'Thứ 2 - Thứ 6: 08:30 - 17:30',
        partnerOnline: true,
        eventName: order.eventName || 'Sự kiện Doanh nghiệp',
        eventDate: order.eventDate || 'Theo thỏa thuận',
        eventVenue: order.location || 'Địa điểm theo thỏa thuận',
        servicePackage: order.service?.name || 'Gói dịch vụ sự kiện',
        contractValue: formatVND(order.totalAmount || order.quotedPrice),
        contractStatus: order.statusLabel || 'ĐÃ TIẾP NHẬN',
        unreadCount: 0,
        lastMessageSnippet: `Trao đổi về đơn hàng ${order.id}`,
        lastMessageTime: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        messages: [
          {
            id: `msg-ord-${Date.now()}`,
            sender: 'partner',
            text: `Chào đối tác! Ban Tổ Chức trao đổi chi tiết kỹ thuật cho đơn hàng "${order.service?.name}" tại sự kiện "${order.eventName}".`,
            time: 'Vừa xong',
            rawTime: new Date().toISOString()
          }
        ]
      };

      return {
        conversations: [newConv, ...conversations],
        activeId: newId
      };
    }

    return { conversations, activeId: conversations[0]?.id };
  }
};
