/**
 * Marketplace Service for Prestige Planner
 * Synchronizes vendor service packages, admin approvals, and organizer bookings.
 */

const STORAGE_KEY = 'prestige_marketplace_services_v2';
const BOOKINGS_STORAGE_KEY = 'prestige_marketplace_bookings_v2';
const SYNC_EVENT_NAME = 'marketplace_services_updated';
const BOOKINGS_SYNC_EVENT_NAME = 'marketplace_bookings_updated';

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

const DEFAULT_SERVICES = [
  {
    id: 'SRV-001',
    name: 'Gói âm thanh biểu diễn sân khấu ngoài trời (Quy mô 500 khách)',
    categoryId: 'sound_light',
    categoryName: 'Âm thanh & Ánh sáng',
    vendorId: 'VND-001',
    vendorName: 'SoundMaster Pro Vietnam',
    vendorPhone: '0912 345 678',
    vendorEmail: 'booking@soundmaster.vn',
    vendorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
    vendorRating: 4.9,
    vendorVerified: true,
    price: 18500000,
    priceUnit: 'gói / buổi',
    depositRate: 30,
    status: 'ACTIVE',
    leadTime: '3 giờ trước sự kiện',
    capacity: '300 - 600 khách',
    rating: 4.9,
    reviewCount: 42,
    bookingsCount: 78,
    revenue: '144.3M',
    imageUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=800&q=80',
    description: 'Hệ thống âm thanh Line Array RCF chuyên nghiệp chuẩn quốc tế, phù hợp cho lễ hội âm nhạc, gala dinner, hội nghị doanh nghiệp ngoài trời.',
    includedItems: [
      '04 Thùng Line Array RCF Active HDL-20A',
      '02 Subwoofer kép 18-inch công suất lớn',
      '04 Loa Monitor kiểm âm sân khấu',
      'Bàn Mixer Digital Behringer X32 kèm iPad điều khiển',
      '04 Micro không dây Shure ULX-D chuyên dụng vocal',
      '02 Kỹ thuật viên Sound Engineer phụ trách âm thanh trực tiếp'
    ],
    cancellationPolicy: 'Hoàn 100% cọc trước 7 ngày, hoàn 50% trước 3 ngày, không hoàn cọc trong vòng 48h trước sự kiện.',
    createdAt: '15/08/2026',
    approvedAt: '16/08/2026',
    adminNote: 'Hồ sơ kỹ thuật đầy đủ, thiết bị đạt tiêu chuẩn âm thanh sân khấu ngoài trời.'
  },
  {
    id: 'SRV-002',
    name: 'Gói trang trí Backdrop & Không gian Check-in Floral Luxury',
    categoryId: 'stage_decor',
    categoryName: 'Sân khấu & Trang trí',
    vendorId: 'VND-002',
    vendorName: 'ArtDeco Event Design',
    vendorPhone: '0938 112 233',
    vendorEmail: 'hello@artdecoevent.vn',
    vendorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
    vendorRating: 5.0,
    vendorVerified: true,
    price: 24000000,
    priceUnit: 'gói trọn gói',
    depositRate: 40,
    status: 'ACTIVE',
    leadTime: '5 giờ trước sự kiện',
    capacity: 'Không giới hạn',
    rating: 5.0,
    reviewCount: 36,
    bookingsCount: 52,
    revenue: '124.8M',
    imageUrl: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80',
    description: 'Thiết kế không gian đón khách và chụp ảnh lưu niệm phong cách hiện đại kết hợp hoa tươi 100%, bảng chữ mica đèn LED neon theo nhận diện thương hiệu.',
    includedItems: [
      'Backdrop kích thước 4m x 2.8m kết cấu khung ván định hình cao cấp',
      'Cụm hoa tươi nghệ thuật phối tone màu thương hiệu',
      'Logo nổi mica gương phát sáng LED viền Neon flex',
      '04 Đèn Spotlight chiếu sáng chụp ảnh chuyên nghiệp',
      'Thảm trải sàn đón khách màu đỏ/xanh/ghi cao cấp 10m',
      'Đội ngũ thi công và bàn giao trước giờ đón khách 1 giờ'
    ],
    cancellationPolicy: 'Hoàn cọc 70% trước 10 ngày do hoa tươi đã đặt trước tại vườn.',
    createdAt: '10/08/2026',
    approvedAt: '12/08/2026',
    adminNote: 'Thiết kế đẹp mắt, cam kết đúng chất liệu hoa tươi nhập khẩu.'
  },
  {
    id: 'SRV-003',
    name: 'MC Song ngữ Anh - Việt sự kiện Hội nghị Doanh nghiệp & Gala',
    categoryId: 'mc_host',
    categoryName: 'MC & Hoạt náo',
    vendorId: 'VND-003',
    vendorName: 'Minh Hoàng (Host & Moderator)',
    vendorPhone: '0909 888 777',
    vendorEmail: 'minhhoang.mc@gmail.com',
    vendorAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
    vendorRating: 4.8,
    vendorVerified: true,
    price: 8500000,
    priceUnit: 'buổi (4 giờ)',
    depositRate: 50,
    status: 'ACTIVE',
    leadTime: '1 giờ trước sự kiện',
    capacity: '100 - 1.000 khách',
    rating: 4.8,
    reviewCount: 29,
    bookingsCount: 64,
    revenue: '54.4M',
    imageUrl: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=800&q=80',
    description: 'MC dẫn dắt chuẩn phong thái truyền hình, khả năng ứng biến linh hoạt, phát âm tiếng Anh chuẩn bản xứ, kinh nghiệm trên 6 năm dẫn dắt hội nghị cấp cao.',
    includedItems: [
      'Họp duyệt kịch bản (Run-through) trực tiếp với BTC trước 1 ngày',
      'Trang phục Vest / Áo dài truyền thống trang trọng theo yêu cầu',
      'Điều phối minigame / lễ vinh danh / quay số trúng thưởng',
      'Hỗ trợ phiên dịch ngắn các câu hỏi thảo luận tọa đàm (Q&A)'
    ],
    cancellationPolicy: 'Đổi lịch miễn phí trước 5 ngày, hoàn cọc 80% nếu báo trước 7 ngày.',
    createdAt: '01/09/2026',
    approvedAt: '02/09/2026',
    adminNote: 'MC có hồ sơ chứng chỉ IELTS 8.0 và profile dẫn dắt truyền hình uy tín.'
  },
  {
    id: 'SRV-004',
    name: 'Gói chụp ảnh sự kiện phóng sự & Quay Highlight 4K Flycam',
    categoryId: 'media_photo',
    categoryName: 'Quay phim & Chụp ảnh',
    vendorId: 'VND-004',
    vendorName: 'Lumina Media Studio',
    vendorPhone: '0977 654 321',
    vendorEmail: 'lumina.media@gmail.com',
    vendorAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80',
    vendorRating: 4.9,
    vendorVerified: true,
    price: 12000000,
    priceUnit: 'gói 1 ngày',
    depositRate: 30,
    status: 'PENDING', // Đang chờ Admin Sàn kiểm duyệt
    leadTime: '1 giờ trước sự kiện',
    capacity: 'Toàn bộ sự kiện',
    rating: 4.9,
    reviewCount: 18,
    bookingsCount: 22,
    revenue: '26.4M',
    imageUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
    description: 'Đội ngũ 2 thợ ảnh Sony Alpha A7IV + 1 thợ quay video 4K kèm Flycam DJI Mavic 3 Pro, ghi trọn từng khoảnh khắc cảm xúc và khoảnh khắc quan trọng.',
    includedItems: [
      '02 Nhiếp ảnh gia chụp không giới hạn số lượng ảnh',
      '01 Quay phim chính ghi hình toàn bộ nghi thức & hội nghị',
      'Flycam trên cao ghi cảnh toàn thể khuôn viên sự kiện',
      'Trả toàn bộ ảnh gốc ngay sau khi kết thúc sự kiện',
      'Hậu kỳ 80-120 ảnh xuất sắc nhất trong vòng 24 giờ',
      '01 Video Clip Highlight thời lượng 3-5 phút Full HD/4K lồng nhạc'
    ],
    cancellationPolicy: 'Hoàn 100% nếu sự kiện bị hoãn do thời tiết bất khả kháng hoặc báo trước 7 ngày.',
    createdAt: '14/10/2026',
    adminNote: 'Chờ duyệt giấy phép bay Flycam tại khu vực trung tâm.'
  },
  {
    id: 'SRV-005',
    name: 'Tiệc Teabreak bánh ngọt cao cấp & Trà thảo mộc tự nhiên',
    categoryId: 'catering',
    categoryName: 'Tiệc & Ẩm thực',
    vendorId: 'VND-005',
    vendorName: 'Delight Catering & Bakery',
    vendorPhone: '0903 445 566',
    vendorEmail: 'contact@delightcatering.vn',
    vendorAvatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=200&q=80',
    vendorRating: 4.7,
    vendorVerified: true,
    price: 85000,
    priceUnit: 'người (tối thiểu 50 suất)',
    depositRate: 50,
    status: 'ACTIVE',
    leadTime: '2 giờ trước giờ nghỉ',
    capacity: '50 - 500 khách',
    rating: 4.7,
    reviewCount: 24,
    bookingsCount: 45,
    revenue: '38.2M',
    imageUrl: 'https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=800&q=80',
    description: 'Bàn tiệc trà bánh phong cách Âu thanh lịch, 8 món bánh mặn ngọt tươi trong ngày cùng hoa quả tươi theo mùa và trà Earl Grey/nước ép nguyên chất.',
    includedItems: [
      '04 Loại bánh mặn (Croissant trứng muối, mini burger, pate chaud...)',
      '04 Loại bánh ngọt (Tiramisu mini, mousse dâu tây, su kem, tart trái cây)',
      '03 Loại trái cây tươi gọt sẵn chuẩn bị lạnh',
      'Trà thảo mộc mật ong, cafe pha máy, nước cam ép tươi',
      'Dụng cụ tiệc đĩa sứ, nĩa bạc, ly thủy tinh và khăn trải bàn cao cấp',
      'Nhân viên phục vụ chỉnh trang bàn tiệc xuyên suốt giờ nghỉ'
    ],
    cancellationPolicy: 'Chốt số lượng suất ăn trước 48 giờ. Hủy trước 3 ngày hoàn 50% cọc.',
    createdAt: '12/08/2026',
    approvedAt: '13/08/2026',
    adminNote: 'Đã xuất trình Giấy chứng nhận cơ sở đủ điều kiện An toàn vệ sinh thực phẩm.'
  },
  {
    id: 'SRV-006',
    name: 'Hệ thống ánh sáng Moving Head Beam & Par LED sân khấu',
    categoryId: 'sound_light',
    categoryName: 'Âm thanh & Ánh sáng',
    vendorId: 'VND-001',
    vendorName: 'SoundMaster Pro Vietnam',
    vendorPhone: '0912 345 678',
    vendorEmail: 'booking@soundmaster.vn',
    vendorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
    vendorRating: 4.8,
    vendorVerified: true,
    price: 14500000,
    priceUnit: 'gói / buổi',
    depositRate: 30,
    status: 'PAUSED', // Tạm ngưng nhận khách
    leadTime: '3 giờ trước sự kiện',
    capacity: 'Sân khấu 60m²',
    rating: 4.8,
    reviewCount: 15,
    bookingsCount: 30,
    revenue: '43.5M',
    imageUrl: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=800&q=80',
    description: 'Gói hiệu ứng ánh sáng chuyên nghiệp điều khiển qua bàn DMX GrandMA, tạo không khí bùng nổ cho tiết mục nghệ thuật hoặc trang trọng cho lễ trao giải.',
    includedItems: [
      '08 Đèn Moving Head Beam 380W cực nét',
      '16 Đèn Par LED 54 bóng 3W nhuộm màu sân khấu',
      '04 Đèn Par COB 200W vàng nắng rọi mặt nhân vật',
      '02 Máy tạo khói Haze 3000W tạo luồng ánh sáng',
      'Bàn điều khiển DMX chuyên nghiệp lập trình theo nhạc'
    ],
    cancellationPolicy: 'Hoàn 100% trước 5 ngày.',
    createdAt: '05/08/2026',
    approvedAt: '06/08/2026',
    adminNote: 'Đã duyệt đạt chuẩn an toàn phòng cháy chữa cháy đối với đèn công suất cao.'
  },
  {
    id: 'SRV-007',
    name: 'Màn hình LED P3 Indoor Cabinet nhôm đúc (24m²) kèm Bộ xử lý 4K',
    categoryId: 'equipment',
    categoryName: 'Màn hình LED & Thiết bị',
    vendorId: 'VND-006',
    vendorName: 'VisionTech LED Solutions',
    vendorPhone: '0988 223 344',
    vendorEmail: 'info@visiontechled.vn',
    vendorAvatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80',
    vendorRating: 4.9,
    vendorVerified: true,
    price: 16800000,
    priceUnit: 'ngày (6m x 4m)',
    depositRate: 35,
    status: 'PENDING', // Đang chờ duyệt
    leadTime: '4 giờ trước sự kiện',
    capacity: 'Khán phòng 200 - 800 người',
    rating: 5.0,
    reviewCount: 9,
    bookingsCount: 14,
    revenue: '18.2M',
    imageUrl: 'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&w=800&q=80',
    description: 'Màn hình LED P3 độ phân giải cao, tần số quét 3840Hz chống sọc khi ghi hình, màu sắc sống động sắc nét cho trình chiếu slide và video doanh nghiệp.',
    includedItems: [
      '24m² Cabinet nhôm đúc P3 siêu phẳng',
      'Khung giàn truss chịu lực định vị an toàn',
      'Bộ xử lý hình ảnh Video Processor 4K Novastar',
      '01 Kỹ thuật viên vận hành hình ảnh trực tiếp suốt chương trình',
      'Dây tín hiệu quang học chống nhiễu chuyên dụng'
    ],
    cancellationPolicy: 'Hoàn 100% trước 7 ngày, hoàn 50% trước 3 ngày.',
    createdAt: '15/10/2026',
    adminNote: 'Mới gửi đăng ký sáng nay, cần kiểm tra kích thước lắp đặt thực tế.'
  },
  {
    id: 'SRV-008',
    name: 'Ban nhạc Acoustic & Ca sĩ biểu diễn tiệc Gala mở màn',
    categoryId: 'sound_light',
    categoryName: 'Âm thanh & Ánh sáng',
    vendorId: 'VND-007',
    vendorName: 'Harmonia Live Band',
    vendorPhone: '0945 778 899',
    vendorEmail: 'harmoniaband@gmail.com',
    vendorAvatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=200&q=80',
    vendorRating: 4.6,
    vendorVerified: false,
    price: 9000000,
    priceUnit: 'set 90 phút (4 thành viên)',
    depositRate: 40,
    status: 'REVISION', // Cần bổ sung thông tin
    leadTime: '1 giờ trước giờ diễn',
    capacity: 'Tiệc 50 - 300 khách',
    rating: 4.6,
    reviewCount: 12,
    bookingsCount: 20,
    revenue: '18.0M',
    imageUrl: 'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?auto=format&fit=crop&w=800&q=80',
    description: 'Band gồm 1 Ca sĩ chính (Nam/Nữ), 1 Guitarist, 1 Cajon/Drums và 1 Keyboardist trình diễn các bài hát Pop Ballad, Jazz nhẹ nhàng và nhạc trẻ sôi động.',
    includedItems: [
      'Biểu diễn liên tục 90 phút (2 set x 45 phút)',
      'Hát theo danh sách yêu cầu của BTC (đăng ký trước 3 ngày)',
      'Giao lưu đệm đàn cho khách tham gia hát góp vui',
      'Tự túc nhạc cụ cá nhân cao cấp'
    ],
    cancellationPolicy: 'Báo hoãn trước 5 ngày được dời lịch 1 lần miễn phí.',
    createdAt: '11/10/2026',
    revisionReason: 'Vui lòng bổ sung hồ sơ nghệ sĩ và link video sample trình diễn thực tế trên sân khấu để Ban Quản Trị thẩm định chất lượng nghệ thuật.'
  }
];

const DEFAULT_BOOKINGS = [
  {
    id: 'BKG-2026-001',
    serviceId: 'SRV-001',
    serviceName: 'Gói âm thanh biểu diễn sân khấu ngoài trời (Quy mô 500 khách)',
    vendorId: 'VND-001',
    vendorName: 'SoundMaster Pro Vietnam',
    vendorPhone: '0912 345 678',
    vendorEmail: 'booking@soundmaster.vn',
    organizerId: 'ORG-001',
    organizerName: 'Công ty Sự kiện Sài Gòn (Saigon Events)',
    organizerPhone: '0901 234 567',
    organizerEmail: 'organizer@prestigeplanner.com',
    eventId: 'EVT-001',
    eventName: 'Tech Vision Summit 2026',
    eventDate: '28/11/2026',
    eventLocation: 'Trung tâm Hội chợ và Triển lãm Sài Gòn (SECC), Q.7',
    quotedPrice: 18500000,
    depositAmount: 5550000,
    status: 'ACCEPTED', // REQUESTED, ACCEPTED, CONFIRMED, CANCELLED
    notes: 'Cần setup sớm trước 13h00 để tổng duyệt tiết mục văn nghệ mở màn cùng ban nhạc.',
    createdAt: '14/10/2026 15:30'
  },
  {
    id: 'BKG-2026-002',
    serviceId: 'SRV-003',
    serviceName: 'MC Song ngữ Anh - Việt sự kiện Hội nghị Doanh nghiệp & Gala',
    vendorId: 'VND-003',
    vendorName: 'Minh Hoàng (Host & Moderator)',
    vendorPhone: '0909 888 777',
    vendorEmail: 'minhhoang.mc@gmail.com',
    organizerId: 'ORG-001',
    organizerName: 'Công ty Sự kiện Sài Gòn (Saigon Events)',
    organizerPhone: '0901 234 567',
    organizerEmail: 'organizer@prestigeplanner.com',
    eventId: 'EVT-001',
    eventName: 'Tech Vision Summit 2026',
    eventDate: '28/11/2026',
    eventLocation: 'Trung tâm Hội nghị White Palace Hoàng Văn Thụ',
    quotedPrice: 8500000,
    depositAmount: 4250000,
    status: 'REQUESTED',
    notes: 'Dẫn dắt phiên tọa đàm bàn tròn (Panel discussion) có 3 diễn giả quốc tế người Singapore và Mỹ.',
    createdAt: '15/10/2026 09:20'
  }
];

// Helper to safely load data
const loadServicesFromStorage = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_SERVICES));
      return DEFAULT_SERVICES;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_SERVICES));
      return DEFAULT_SERVICES;
    }
    return parsed;
  } catch (err) {
    console.error('Error loading services from localStorage:', err);
    return DEFAULT_SERVICES;
  }
};

const saveServicesToStorage = (services) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(services));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT_NAME, { detail: services }));
  } catch (err) {
    console.error('Error saving services to localStorage:', err);
  }
};

const loadBookingsFromStorage = () => {
  try {
    const raw = localStorage.getItem(BOOKINGS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify(DEFAULT_BOOKINGS));
      return DEFAULT_BOOKINGS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localStorage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify(DEFAULT_BOOKINGS));
      return DEFAULT_BOOKINGS;
    }
    return parsed;
  } catch (err) {
    console.error('Error loading bookings from localStorage:', err);
    return DEFAULT_BOOKINGS;
  }
};

const saveBookingsToStorage = (bookings) => {
  try {
    localStorage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify(bookings));
    window.dispatchEvent(new CustomEvent(BOOKINGS_SYNC_EVENT_NAME, { detail: bookings }));
  } catch (err) {
    console.error('Error saving bookings to localStorage:', err);
  }
};

export const marketplaceService = {
  // Get all services with optional filter
  getServices: (filters = {}) => {
    let list = loadServicesFromStorage();

    if (filters.status && filters.status !== 'ALL') {
      list = list.filter((s) => s.status === filters.status);
    }
    if (filters.categoryId && filters.categoryId !== 'all') {
      list = list.filter((s) => s.categoryId === filters.categoryId);
    }
    if (filters.vendorId) {
      list = list.filter((s) => s.vendorId === filters.vendorId);
    }
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.name?.toLowerCase().includes(q) ||
          s.categoryName?.toLowerCase().includes(q) ||
          s.vendorName?.toLowerCase().includes(q) ||
          s.description?.toLowerCase().includes(q)
      );
    }
    if (filters.maxPrice) {
      list = list.filter((s) => s.price <= Number(filters.maxPrice));
    }
    if (filters.minPrice) {
      list = list.filter((s) => s.price >= Number(filters.minPrice));
    }

    return list;
  },

  getServiceById: (id) => {
    const list = loadServicesFromStorage();
    return list.find((s) => s.id === id) || null;
  },

  // Create new service (From Vendor) -> default status is PENDING
  createService: (serviceData) => {
    const list = loadServicesFromStorage();
    const newId = `SRV-${String(list.length + 1).padStart(3, '0')}`;
    const newService = {
      id: newId,
      vendorId: serviceData.vendorId || 'VND-001',
      vendorName: serviceData.vendorName || 'Đối tác Cung Cấp Vendor',
      vendorPhone: serviceData.vendorPhone || '0901 234 567',
      vendorEmail: serviceData.vendorEmail || 'vendor@prestigeplanner.com',
      vendorAvatar: serviceData.vendorAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
      vendorRating: 5.0,
      vendorVerified: true,
      rating: 5.0,
      reviewCount: 0,
      bookingsCount: 0,
      revenue: '0M',
      createdAt: new Date().toLocaleDateString('vi-VN'),
      status: 'PENDING', // Waiting for Admin approval
      depositRate: Number(serviceData.depositRate || 30),
      ...serviceData,
    };

    const updated = [newService, ...list];
    saveServicesToStorage(updated);
    return newService;
  },

  // Update existing service
  updateService: (id, updates) => {
    const list = loadServicesFromStorage();
    const updated = list.map((s) => (s.id === id ? { ...s, ...updates } : s));
    saveServicesToStorage(updated);
    return updated.find((s) => s.id === id);
  },

  // Admin approves service -> ACTIVE
  approveService: (id, adminNote = 'Đã kiểm duyệt đạt tiêu chuẩn sàn Prestige Planner.') => {
    const list = loadServicesFromStorage();
    const nowStr = new Date().toLocaleDateString('vi-VN');
    const updated = list.map((s) => {
      if (s.id === id) {
        return {
          ...s,
          status: 'ACTIVE',
          approvedAt: nowStr,
          adminNote: adminNote,
          revisionReason: null,
          rejectionReason: null
        };
      }
      return s;
    });
    saveServicesToStorage(updated);
    return updated.find((s) => s.id === id);
  },

  // Admin requests revision -> REVISION
  requestRevision: (id, reason) => {
    const list = loadServicesFromStorage();
    const updated = list.map((s) => {
      if (s.id === id) {
        return {
          ...s,
          status: 'REVISION',
          revisionReason: reason || 'Vui lòng bổ sung thêm thông số kỹ thuật và giấy tờ kiểm định.'
        };
      }
      return s;
    });
    saveServicesToStorage(updated);
    return updated.find((s) => s.id === id);
  },

  // Admin rejects service -> REJECTED
  rejectService: (id, reason) => {
    const list = loadServicesFromStorage();
    const updated = list.map((s) => {
      if (s.id === id) {
        return {
          ...s,
          status: 'REJECTED',
          rejectionReason: reason || 'Dịch vụ không đáp ứng tiêu chuẩn của sàn.'
        };
      }
      return s;
    });
    saveServicesToStorage(updated);
    return updated.find((s) => s.id === id);
  },

  // Bulk approve multiple services
  bulkApprove: (ids, adminNote) => {
    const list = loadServicesFromStorage();
    const nowStr = new Date().toLocaleDateString('vi-VN');
    const updated = list.map((s) => {
      if (ids.includes(s.id)) {
        return {
          ...s,
          status: 'ACTIVE',
          approvedAt: nowStr,
          adminNote: adminNote || 'Đã duyệt hàng loạt bởi Admin.'
        };
      }
      return s;
    });
    saveServicesToStorage(updated);
    return updated;
  },

  // Toggle active/paused status (by Vendor or Admin)
  toggleStatus: (id) => {
    const list = loadServicesFromStorage();
    const updated = list.map((s) => {
      if (s.id === id) {
        const nextStatus = s.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
        return { ...s, status: nextStatus };
      }
      return s;
    });
    saveServicesToStorage(updated);
    return updated.find((s) => s.id === id);
  },

  // Delete service
  deleteService: (id) => {
    const list = loadServicesFromStorage();
    const updated = list.filter((s) => s.id !== id);
    saveServicesToStorage(updated);
    return true;
  },

  // Statistics for Dashboard
  getStats: () => {
    const list = loadServicesFromStorage();
    const total = list.length;
    const pending = list.filter((s) => s.status === 'PENDING').length;
    const active = list.filter((s) => s.status === 'ACTIVE').length;
    const paused = list.filter((s) => s.status === 'PAUSED').length;
    const revision = list.filter((s) => s.status === 'REVISION').length;
    const rejected = list.filter((s) => s.status === 'REJECTED').length;
    const totalBookings = list.reduce((acc, curr) => acc + (curr.bookingsCount || 0), 0);

    return { total, pending, active, paused, revision, rejected, totalBookings };
  },

  // Organizer Books / Inquires about a Service for an Event
  bookService: (bookingData) => {
    const bookings = loadBookingsFromStorage();
    const newBookingId = `BKG-2026-${String(bookings.length + 1).padStart(3, '0')}`;
    const nowStr = new Date().toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

    const newBooking = {
      id: newBookingId,
      status: 'REQUESTED',
      createdAt: nowStr,
      ...bookingData
    };

    const updated = [newBooking, ...bookings];
    saveBookingsToStorage(updated);
    return newBooking;
  },

  getBookings: (filters = {}) => {
    let list = loadBookingsFromStorage();
    if (filters.organizerId) {
      list = list.filter((b) => b.organizerId === filters.organizerId);
    }
    if (filters.vendorId) {
      list = list.filter((b) => b.vendorId === filters.vendorId);
    }
    if (filters.eventId) {
      list = list.filter((b) => b.eventId === filters.eventId);
    }
    if (filters.status && filters.status !== 'ALL') {
      list = list.filter((b) => b.status === filters.status);
    }
    return list;
  },

  updateBookingStatus: (bookingId, status) => {
    const list = loadBookingsFromStorage();
    const updated = list.map((b) => (b.id === bookingId ? { ...b, status } : b));
    saveBookingsToStorage(updated);
    return updated.find((b) => b.id === bookingId);
  },

  // Event listener subscription helper
  subscribe: (callback) => {
    const handler = () => callback(loadServicesFromStorage());
    window.addEventListener(SYNC_EVENT_NAME, handler);
    window.addEventListener('storage', handler);
    return () => {
      window.removeEventListener(SYNC_EVENT_NAME, handler);
      window.removeEventListener('storage', handler);
    };
  },

  subscribeBookings: (callback) => {
    const handler = () => callback(loadBookingsFromStorage());
    window.addEventListener(BOOKINGS_SYNC_EVENT_NAME, handler);
    window.addEventListener('storage', handler);
    return () => {
      window.removeEventListener(BOOKINGS_SYNC_EVENT_NAME, handler);
      window.removeEventListener('storage', handler);
    };
  }
};
