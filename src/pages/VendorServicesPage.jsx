import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { marketplaceService } from '../services/marketplaceService';
import { createPortal } from 'react-dom';
import {
  BriefcaseBusiness,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  Edit3,
  Trash2,
  Power,
  Star,
  Users,
  Calendar,
  Layers,
  Sparkles,
  ArrowUpDown,
  Tag,
  DollarSign,
  ShieldCheck,
  FileText,
  X,
  ChevronDown,
  Info,
  Check,
  TrendingUp,
  Image as ImageIcon
} from 'lucide-react';
import toast from 'react-hot-toast';

// Danh mục dịch vụ chuẩn theo mô hình Sàn giao dịch dịch vụ sự kiện
const CATEGORIES = [
  { id: 'all', name: 'Tất cả danh mục', icon: Layers, count: 6 },
  { id: 'sound_light', name: 'Âm thanh & Ánh sáng', icon: Sparkles, count: 2 },
  { id: 'stage_decor', name: 'Sân khấu & Trang trí', icon: Layers, count: 1 },
  { id: 'mc_host', name: 'MC & Hoạt náo', icon: Users, count: 1 },
  { id: 'media_photo', name: 'Quay phim & Chụp ảnh', icon: ImageIcon, count: 1 },
  { id: 'catering', name: 'Tiệc & Ẩm thực', icon: Tag, count: 1 },
  { id: 'equipment', name: 'Màn hình LED & Thiết bị', icon: BriefcaseBusiness, count: 0 },
];

const INITIAL_SERVICES = [
  {
    id: 'SRV-001',
    name: 'Gói âm thanh biểu diễn sân khấu ngoài trời (Quy mô 500 khách)',
    categoryId: 'sound_light',
    categoryName: 'Âm thanh & Ánh sáng',
    price: 18500000,
    priceUnit: 'gói / buổi',
    depositRate: 30,
    status: 'ACTIVE', // ACTIVE, PENDING, PAUSED, REVISION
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
    createdAt: '15/08/2026'
  },
  {
    id: 'SRV-002',
    name: 'Gói trang trí Backdrop & Không gian Check-in Floral Luxury',
    categoryId: 'stage_decor',
    categoryName: 'Sân khấu & Trang trí',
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
    createdAt: '10/08/2026'
  },
  {
    id: 'SRV-003',
    name: 'MC Song ngữ Anh - Việt sự kiện Hội nghị Doanh nghiệp & Gala',
    categoryId: 'mc_host',
    categoryName: 'MC & Hoạt náo',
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
    createdAt: '01/09/2026'
  },
  {
    id: 'SRV-004',
    name: 'Gói chụp ảnh sự kiện phóng sự & Quay Highlight 4K Flycam',
    categoryId: 'media_photo',
    categoryName: 'Quay phim & Chụp ảnh',
    price: 12000000,
    priceUnit: 'gói 1 ngày',
    depositRate: 30,
    status: 'PENDING', // Đang chờ Sàn kiểm duyệt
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
    createdAt: '20/09/2026'
  },
  {
    id: 'SRV-005',
    name: 'Tiệc Teabreak bánh ngọt cao cấp & Trà thảo mộc tự nhiên',
    categoryId: 'catering',
    categoryName: 'Tiệc & Ẩm thực',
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
    createdAt: '12/08/2026'
  },
  {
    id: 'SRV-006',
    name: 'Hệ thống ánh sáng Moving Head Beam & Par LED sân khấu',
    categoryId: 'sound_light',
    categoryName: 'Âm thanh & Ánh sáng',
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
    createdAt: '05/08/2026'
  }
];

const statusStyles = {
  ACTIVE: {
    label: 'Đang hoạt động',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500'
  },
  PENDING: {
    label: 'Chờ duyệt sàn',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500'
  },
  PAUSED: {
    label: 'Tạm ngưng nhận lịch',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400'
  },
  REVISION: {
    label: 'Cần bổ sung thông tin',
    badge: 'bg-orange-50 text-orange-700 border-orange-200',
    dot: 'bg-orange-500'
  },
  REJECTED: {
    label: 'Từ chối duyệt',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500'
  }
};

const VendorServicesPage = () => {
  const [services, setServices] = useState(() => marketplaceService.getServices());
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('newest');

  useEffect(() => {
    const list = marketplaceService.getServices();
    setServices(list);
    const unsubscribe = marketplaceService.subscribe(() => {
      setServices(marketplaceService.getServices());
    });
    return () => unsubscribe();
  }, []);

  // Modals
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [selectedDetailService, setSelectedDetailService] = useState(null);
  const [editingService, setEditingService] = useState(null);

  // Form State cho "Gửi đăng ký dịch vụ"
  const [formData, setFormData] = useState({
    name: '',
    categoryId: 'sound_light',
    price: '',
    priceUnit: 'gói trọn gói',
    depositRate: 30,
    leadTime: '2 giờ trước sự kiện',
    capacity: '100 - 300 khách',
    description: '',
    imageUrl: '',
    includedItemsInput: '',
    cancellationPolicy: 'Hoàn 100% cọc trước 7 ngày, hoàn 50% trước 3 ngày, không hoàn sau 48h.'
  });

  // Filtered & Sorted Services
  const filteredServices = useMemo(() => {
    return services
      .filter((s) => {
        const matchCategory = selectedCategory === 'all' || s.categoryId === selectedCategory;
        const matchStatus = statusFilter === 'ALL' || s.status === statusFilter;
        const query = searchQuery.trim().toLowerCase();
        const matchSearch =
          !query ||
          s.name.toLowerCase().includes(query) ||
          s.categoryName.toLowerCase().includes(query) ||
          s.description.toLowerCase().includes(query);
        return matchCategory && matchStatus && matchSearch;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        if (sortBy === 'bookings') return b.bookingsCount - a.bookingsCount;
        if (sortBy === 'rating') return b.rating - a.rating;
        return 0; // default newest
      });
  }, [services, selectedCategory, statusFilter, searchQuery, sortBy]);

  // Thống kê nhanh
  const stats = useMemo(() => {
    const total = services.length;
    const active = services.filter((s) => s.status === 'ACTIVE').length;
    const pending = services.filter((s) => s.status === 'PENDING').length;
    const totalBookings = services.reduce((acc, curr) => acc + (curr.bookingsCount || 0), 0);
    return { total, active, pending, totalBookings };
  }, [services]);

  // Hành động Bật/Tắt trạng thái nhận khách
  const handleToggleStatus = (id) => {
    const updated = marketplaceService.toggleStatus(id);
    if (updated) {
      toast.success(
        updated.status === 'ACTIVE'
          ? `Đã kích hoạt nhận lịch cho: ${updated.name}`
          : `Đã tạm dừng nhận lịch cho: ${updated.name}`
      );
      setServices(marketplaceService.getServices());
    }
  };

  // Xóa dịch vụ
  const handleDeleteService = (id) => {
    if (window.confirm('Bạn có chắc muốn xóa dịch vụ này khỏi danh sách quản lý?')) {
      marketplaceService.deleteService(id);
      setServices(marketplaceService.getServices());
      toast.success('Đã xóa dịch vụ thành công');
      if (selectedDetailService?.id === id) setSelectedDetailService(null);
    }
  };

  // Xử lý gửi Form Đăng ký dịch vụ mới (Use Case: Gửi đăng ký dịch vụ)
  const handleRegisterSubmit = (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.price) {
      toast.error('Vui lòng nhập tên dịch vụ và giá niêm yết!');
      return;
    }

    const categoryObj = CATEGORIES.find((c) => c.id === formData.categoryId) || CATEGORIES[1];
    const itemsArray = formData.includedItemsInput
      ? formData.includedItemsInput
          .split('\n')
          .map((i) => i.trim())
          .filter(Boolean)
      : ['Bàn giao đúng giờ', 'Hỗ trợ kỹ thuật trực tiếp'];

    marketplaceService.createService({
      name: formData.name,
      categoryId: formData.categoryId,
      categoryName: categoryObj.name,
      price: Number(formData.price),
      priceUnit: formData.priceUnit,
      depositRate: Number(formData.depositRate),
      leadTime: formData.leadTime,
      capacity: formData.capacity,
      imageUrl:
        formData.imageUrl ||
        'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80',
      description: formData.description || 'Dịch vụ chất lượng cao được cung cấp bởi đối tác uy tín của Prestige Planner.',
      includedItems: itemsArray,
      cancellationPolicy: formData.cancellationPolicy,
    });

    setServices(marketplaceService.getServices());
    setIsRegisterModalOpen(false);
    toast.success('🎉 Đã gửi hồ sơ đăng ký dịch vụ lên Ban Quản Trị Sàn để kiểm duyệt!');

    // Reset Form
    setFormData({
      name: '',
      categoryId: 'sound_light',
      price: '',
      priceUnit: 'gói trọn gói',
      depositRate: 30,
      leadTime: '2 giờ trước sự kiện',
      capacity: '100 - 300 khách',
      description: '',
      imageUrl: '',
      includedItemsInput: '',
      cancellationPolicy: 'Hoàn 100% cọc trước 7 ngày, hoàn 50% trước 3 ngày, không hoàn sau 48h.'
    });
  };

  // Xử lý cập nhật dịch vụ khi Edit
  const handleUpdateService = (e) => {
    e.preventDefault();
    if (!editingService) return;

    marketplaceService.updateService(editingService.id, editingService);
    setServices(marketplaceService.getServices());
    setEditingService(null);
    toast.success('Đã cập nhật thông tin dịch vụ thành công!');
  };

  return (
    <div className="space-y-8 pb-12">
      {/* 1. Header Banner & Stats */}
      <section className="relative overflow-hidden rounded-[32px] border border-slate-200 bg-gradient-to-br from-indigo-700 via-blue-600 to-sky-500 p-6 text-white shadow-xl shadow-indigo-500/15 sm:p-8">
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-blue-100 backdrop-blur-md">
              <BriefcaseBusiness className="h-3.5 w-3.5" />
              Sàn Giao Dịch Dịch Vụ Sự Kiện
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-4xl">
              Quản lý danh mục & dịch vụ cung cấp
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-blue-100 sm:text-base">
              Theo dõi tình trạng phê duyệt, tối ưu danh mục dịch vụ, quy định gói giá và gửi yêu cầu đăng ký dịch vụ mới tới ban quản trị sàn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setIsRegisterModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-sm font-bold text-primary shadow-lg shadow-blue-950/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-50 active:translate-y-0"
            >
              <Plus className="h-4 w-4" />
              Đăng ký dịch vụ mới
            </button>
          </div>
        </div>

        {/* Thống kê tổng quan nhỏ trong Banner */}
        <div className="relative z-10 mt-8 grid grid-cols-2 gap-3 border-t border-white/15 pt-6 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-md">
            <p className="text-xs font-medium text-blue-200">Tổng gói dịch vụ</p>
            <p className="mt-1 text-2xl font-extrabold">{stats.total}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-md">
            <p className="text-xs font-medium text-emerald-200">Đang hoạt động</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-300">{stats.active}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-md">
            <p className="text-xs font-medium text-amber-200">Chờ duyệt sàn</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-300">{stats.pending}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-md">
            <p className="text-xs font-medium text-sky-200">Tổng lượt đặt</p>
            <p className="mt-1 text-2xl font-extrabold text-sky-300">{stats.totalBookings}</p>
          </div>
        </div>
      </section>

      {/* 2. Thanh phân loại Danh mục dịch vụ sự kiện (Categories) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-800">Danh mục sự kiện</h2>
          <span className="text-xs font-medium text-slate-500">
            Hiển thị {filteredServices.length} trên tổng {services.length} dịch vụ
          </span>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition-all duration-200 ${
                  isSelected
                    ? 'bg-primary text-white shadow-md shadow-primary/20 scale-[1.02]'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{cat.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Bộ lọc, tìm kiếm và công cụ quản trị */}
      <section className="flex flex-col gap-3 rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        {/* Tìm kiếm */}
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo tên dịch vụ, hạng mục, từ khóa..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
          />
        </div>

        {/* Lọc trạng thái & Sắp xếp */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-1.5">
            <Filter className="h-3.5 w-3.5 text-slate-500" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="PENDING">Chờ kiểm duyệt</option>
              <option value="PAUSED">Tạm ngưng</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-1.5">
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="newest">Mới cập nhật</option>
              <option value="bookings">Lượt đặt nhiều nhất</option>
              <option value="rating">Đánh giá cao nhất</option>
              <option value="price_asc">Giá: Thấp đến cao</option>
              <option value="price_desc">Giá: Cao đến thấp</option>
            </select>
          </div>
        </div>
      </section>

      {/* 4. Danh sách các gói dịch vụ (Grid Cards) */}
      <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {filteredServices.map((service) => {
          const statusInfo = statusStyles[service.status] || statusStyles.ACTIVE;
          const isPaused = service.status === 'PAUSED';

          return (
            <div
              key={service.id}
              className={`group flex flex-col justify-between overflow-hidden rounded-[28px] border bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-200/50 ${
                isPaused ? 'border-slate-200 opacity-80' : 'border-slate-200'
              }`}
            >
              {/* Ảnh & Badges */}
              <div className="relative h-52 w-full overflow-hidden bg-slate-100">
                <img
                  src={service.imageUrl}
                  alt={service.name}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  onError={(e) => {
                    e.target.src = 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80';
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

                {/* Badge Danh mục */}
                <div className="absolute left-4 top-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-slate-800 shadow-sm backdrop-blur-md">
                    <Tag className="h-3 w-3 text-primary" />
                    {service.categoryName}
                  </span>
                </div>

                {/* Badge Trạng thái */}
                <div className="absolute right-4 top-4">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold backdrop-blur-md ${statusInfo.badge}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${statusInfo.dot}`} />
                    {statusInfo.label}
                  </span>
                </div>

                {/* Giá tiền nổi bật ở góc ảnh */}
                <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between text-white">
                  <div>
                    <span className="text-xs text-white/80">Giá niêm yết:</span>
                    <div className="flex items-baseline gap-1">
                      <span className="text-xl font-black tracking-tight">
                        ₫{service.price.toLocaleString('vi-VN')}
                      </span>
                      <span className="text-xs text-white/80">/ {service.priceUnit}</span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/40 px-2 py-1 text-right text-[11px] font-medium backdrop-blur-sm">
                    Cọc {service.depositRate}%
                  </div>
                </div>
              </div>

              {/* Thông tin chi tiết dịch vụ */}
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono font-medium">{service.id}</span>
                  <div className="flex items-center gap-1 text-amber-500 font-bold">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    <span>{service.rating}</span>
                    <span className="font-normal text-slate-400">({service.reviewCount})</span>
                  </div>
                </div>

                <h3 className="mt-2 line-clamp-2 text-base font-bold text-slate-900 group-hover:text-primary transition-colors">
                  {service.name}
                </h3>

                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {service.description}
                </p>

                {/* Điểm nổi bật & Thông số */}
                <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Quy mô phục vụ:</span>
                    <span className="font-semibold text-slate-800">{service.capacity}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Chuẩn bị trước:</span>
                    <span className="font-semibold text-slate-800">{service.leadTime}</span>
                  </div>
                </div>

                {/* Hạng mục nổi bật */}
                <div className="mt-3 flex flex-wrap gap-1">
                  {service.includedItems.slice(0, 2).map((item, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-50/60 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                    >
                      <Check className="h-3 w-3 text-indigo-500" />
                      <span className="line-clamp-1">{item}</span>
                    </span>
                  ))}
                  {service.includedItems.length > 2 && (
                    <span className="rounded-lg bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                      +{service.includedItems.length - 2} mục khác
                    </span>
                  )}
                </div>

                {/* Thống kê đơn hàng */}
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span>Lượt đặt: <strong className="text-slate-800">{service.bookingsCount}</strong></span>
                  <span>Doanh thu: <strong className="text-emerald-600">₫{service.revenue}</strong></span>
                </div>

                {/* Admin Feedback Notice */}
                {service.revisionReason && (
                  <div className="mt-3 rounded-xl bg-orange-50 border border-orange-200 p-2.5 text-xs text-orange-800 flex items-start gap-1.5">
                    <AlertCircle className="h-4 w-4 shrink-0 text-orange-600 mt-0.5" />
                    <span><strong>Yêu cầu từ Admin:</strong> {service.revisionReason}</span>
                  </div>
                )}
                {service.rejectionReason && (
                  <div className="mt-3 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800 flex items-start gap-1.5">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                    <span><strong>Lý do từ chối:</strong> {service.rejectionReason}</span>
                  </div>
                )}
                {service.adminNote && service.status === 'ACTIVE' && (
                  <div className="mt-3 rounded-xl bg-emerald-50 border border-emerald-200 p-2 text-xs text-emerald-800 flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span className="truncate"><strong>Admin duyệt:</strong> {service.adminNote}</span>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/70 p-4">
                <button
                  onClick={() => setSelectedDetailService(service)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Xem chi tiết
                </button>

                <button
                  onClick={() => setEditingService({ ...service })}
                  className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 hover:text-primary"
                  title="Chỉnh sửa dịch vụ"
                >
                  <Edit3 className="h-4 w-4" />
                </button>

                <button
                  onClick={() => handleToggleStatus(service.id)}
                  className={`rounded-xl border p-2 transition ${
                    isPaused
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-amber-600'
                  }`}
                  title={isPaused ? 'Kích hoạt nhận khách' : 'Tạm dừng nhận khách'}
                >
                  <Power className="h-4 w-4" />
                </button>

                <button
                  onClick={() => handleDeleteService(service.id)}
                  className="rounded-xl border border-slate-200 bg-white p-2 text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                  title="Xóa dịch vụ"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Khi không tìm thấy dịch vụ nào */}
      {filteredServices.length === 0 && (
        <div className="rounded-[32px] border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Search className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-800">Không tìm thấy dịch vụ phù hợp</h3>
          <p className="mt-1 text-sm text-slate-500">
            Hãy thử thay đổi từ khóa tìm kiếm hoặc chọn danh mục khác.
          </p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
              setStatusFilter('ALL');
            }}
            className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. MODAL: Gửi đăng ký dịch vụ mới (Use case: Gửi đăng ký dịch vụ) */}
      {/* ======================================================== */}
      {isRegisterModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
          <div className="relative flex w-full max-w-3xl max-h-[90vh] flex-col rounded-[28px] border border-slate-200 bg-white shadow-2xl overflow-hidden">
            {/* Header Cố định */}
            <div className="flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5 sm:px-8 shrink-0">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-0.5 text-xs font-bold text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Kiểm duyệt dịch vụ Sàn
                </span>
                <h2 className="text-xl font-black text-slate-900 sm:text-2xl">
                  Đăng ký dịch vụ mới lên Sàn
                </h2>
                <p className="text-xs text-slate-500">
                  Hồ sơ dịch vụ của bạn sẽ được gửi tới Ban Quản Trị để kiểm duyệt tiêu chuẩn chất lượng trước khi hiển thị cho các Nhà tổ chức sự kiện (Organizer).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRegisterModalOpen(false)}
                className="rounded-full border border-slate-200 p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form chứa Body cuộn và Footer cố định */}
            <form onSubmit={handleRegisterSubmit} className="flex flex-1 flex-col overflow-hidden">
              {/* Body cuộn */}
              <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 space-y-5">
                {/* Tên dịch vụ & Danh mục */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Tên gói dịch vụ <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Gói âm thanh biểu diễn ngoài trời 500 khách"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Danh mục dịch vụ sự kiện <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={formData.categoryId}
                      onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    >
                      {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Bảng giá & Điều kiện cung cấp */}
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Giá niêm yết (VNĐ) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      placeholder="VD: 15000000"
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Đơn vị tính</label>
                    <input
                      type="text"
                      placeholder="VD: gói trọn gói, buổi, ngày"
                      value={formData.priceUnit}
                      onChange={(e) => setFormData({ ...formData, priceUnit: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Cọc tối thiểu (%)</label>
                    <input
                      type="number"
                      min="10"
                      max="100"
                      value={formData.depositRate}
                      onChange={(e) => setFormData({ ...formData, depositRate: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    />
                  </div>
                </div>

                {/* Quy mô & Thời gian chuẩn bị */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Quy mô phục vụ</label>
                    <input
                      type="text"
                      placeholder="VD: 100 - 500 khách hoặc Sân khấu 50m²"
                      value={formData.capacity}
                      onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Thời gian chuẩn bị trước giờ G</label>
                    <input
                      type="text"
                      placeholder="VD: 3 giờ trước sự kiện"
                      value={formData.leadTime}
                      onChange={(e) => setFormData({ ...formData, leadTime: e.target.value })}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                    />
                  </div>
                </div>

                {/* Ảnh minh họa URL */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">URL ảnh đại diện / Portfolio dịch vụ</label>
                  <input
                    type="url"
                    placeholder="https://images.unsplash.com/..."
                    value={formData.imageUrl}
                    onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                  />
                </div>

                {/* Mô tả chi tiết */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Mô tả tổng quan dịch vụ</label>
                  <textarea
                    rows={3}
                    placeholder="Giới thiệu điểm mạnh, kinh nghiệm thực hiện và tiêu chuẩn phục vụ..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                  />
                </div>

                {/* Các hạng mục bao gồm */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Hạng mục bàn giao / Thiết bị kèm theo (mỗi dòng 1 hạng mục)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="04 Loa Line Array RCF&#10;Bàn mixer Behringer X32&#10;02 Kỹ thuật viên sound engineer trực tiếp"
                    value={formData.includedItemsInput}
                    onChange={(e) => setFormData({ ...formData, includedItemsInput: e.target.value })}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                  />
                </div>

                {/* Chính sách hoàn hủy */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Chính sách hủy & hoàn cọc</label>
                  <input
                    type="text"
                    value={formData.cancellationPolicy}
                    onChange={(e) => setFormData({ ...formData, cancellationPolicy: e.target.value })}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                  />
                </div>
              </div>

              {/* Footer Cố định */}
              <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/90 px-6 py-4 sm:px-8 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsRegisterModalOpen(false)}
                  className="rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-2xl bg-primary px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-primary/25 hover:bg-primary/95 transition-all"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Gửi duyệt lên Sàn
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* 6. MODAL: Xem chi tiết dịch vụ (Use case: Xem chi tiết dịch vụ) */}
      {/* ======================================================== */}
      {selectedDetailService && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
          <div className="relative flex w-full max-w-2xl max-h-[90vh] flex-col rounded-[28px] border border-slate-200 bg-white shadow-2xl overflow-hidden">
            {/* Header Cố định */}
            <div className="flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5 sm:px-8 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-primary/10 px-3 py-0.5 text-xs font-bold text-primary">
                    {selectedDetailService.categoryName}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      statusStyles[selectedDetailService.status]?.badge
                    }`}
                  >
                    {statusStyles[selectedDetailService.status]?.label}
                  </span>
                </div>
                <h2 className="mt-2 text-xl font-black text-slate-900 sm:text-2xl">
                  {selectedDetailService.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailService(null)}
                className="rounded-full border border-slate-200 p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body cuộn */}
            <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 space-y-5">
              <div className="flex items-center gap-6 text-sm text-slate-500">
                <div>
                  Giá: <strong className="text-lg font-bold text-slate-900">₫{selectedDetailService.price.toLocaleString('vi-VN')}</strong> / {selectedDetailService.priceUnit}
                </div>
                <div>
                  Đã đặt: <strong className="text-slate-800">{selectedDetailService.bookingsCount} lần</strong>
                </div>
                <div className="flex items-center gap-1 text-amber-500 font-bold">
                  <Star className="h-4 w-4 fill-current" />
                  <span>{selectedDetailService.rating}</span>
                </div>
              </div>

              {/* Ảnh đại diện */}
              <div className="h-64 w-full overflow-hidden rounded-2xl bg-slate-100">
                <img
                  src={selectedDetailService.imageUrl}
                  alt={selectedDetailService.name}
                  className="h-full w-full object-cover"
                />
              </div>

              {/* Nội dung chi tiết */}
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Mô tả dịch vụ
                  </h4>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">
                    {selectedDetailService.description}
                  </p>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Hạng mục chi tiết trong gói
                  </h4>
                  <ul className="mt-2 space-y-2">
                    {selectedDetailService.includedItems.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="grid grid-cols-2 gap-4 rounded-2xl bg-slate-50 p-4 text-xs">
                  <div>
                    <span className="text-slate-400">Thời gian chuẩn bị:</span>
                    <p className="mt-0.5 font-bold text-slate-800">{selectedDetailService.leadTime}</p>
                  </div>
                  <div>
                    <span className="text-slate-400">Chính sách hủy:</span>
                    <p className="mt-0.5 font-bold text-slate-800">{selectedDetailService.cancellationPolicy}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Cố định */}
            <div className="flex items-center justify-end border-t border-slate-100 bg-slate-50/90 px-6 py-4 sm:px-8 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedDetailService(null)}
                className="rounded-2xl bg-white border border-slate-200 px-6 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* 7. MODAL: Chỉnh sửa dịch vụ (Use case: Quản lý dịch vụ) */}
      {/* ======================================================== */}
      {editingService && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
          <div className="relative flex w-full max-w-2xl max-h-[90vh] flex-col rounded-[28px] border border-slate-200 bg-white shadow-2xl overflow-hidden">
            {/* Header Cố định */}
            <div className="flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5 sm:px-8 shrink-0">
              <div>
                <h2 className="text-xl font-black text-slate-900 sm:text-2xl">
                  Chỉnh sửa thông tin dịch vụ
                </h2>
                <p className="text-xs text-slate-500">
                  Cập nhật giá, quy mô và điều kiện cung cấp dịch vụ của bạn.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingService(null)}
                className="rounded-full border border-slate-200 p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form chứa Body cuộn và Footer cố định */}
            <form onSubmit={handleUpdateService} className="flex flex-1 flex-col overflow-hidden">
              {/* Body cuộn */}
              <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-700">Tên dịch vụ</label>
                  <input
                    type="text"
                    required
                    value={editingService.name}
                    onChange={(e) => setEditingService({ ...editingService, name: e.target.value })}
                    className="mt-1 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold text-slate-700">Giá niêm yết (VNĐ)</label>
                    <input
                      type="number"
                      required
                      value={editingService.price}
                      onChange={(e) => setEditingService({ ...editingService, price: Number(e.target.value) })}
                      className="mt-1 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700">Đơn vị tính</label>
                    <input
                      type="text"
                      value={editingService.priceUnit}
                      onChange={(e) => setEditingService({ ...editingService, priceUnit: e.target.value })}
                      className="mt-1 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold text-slate-700">Trạng thái nhận khách</label>
                    <select
                      value={editingService.status}
                      onChange={(e) => setEditingService({ ...editingService, status: e.target.value })}
                      className="mt-1 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary"
                    >
                      <option value="ACTIVE">Đang hoạt động</option>
                      <option value="PAUSED">Tạm ngưng</option>
                      <option value="PENDING">Chờ kiểm duyệt</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700">Tỷ lệ cọc (%)</label>
                    <input
                      type="number"
                      value={editingService.depositRate}
                      onChange={(e) => setEditingService({ ...editingService, depositRate: Number(e.target.value) })}
                      className="mt-1 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700">Mô tả dịch vụ</label>
                  <textarea
                    rows={3}
                    value={editingService.description}
                    onChange={(e) => setEditingService({ ...editingService, description: e.target.value })}
                    className="mt-1 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>

              {/* Footer Cố định */}
              <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/90 px-6 py-4 sm:px-8 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingService(null)}
                  className="rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="rounded-2xl bg-primary px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary/95 transition-all"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default VendorServicesPage;
