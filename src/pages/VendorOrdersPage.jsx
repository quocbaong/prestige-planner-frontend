import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  Search,
  Filter,
  Calendar,
  Clock,
  MapPin,
  User,
  Phone,
  MessageSquare,
  Eye,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowUpDown,
  ChevronRight,
  ShieldCheck,
  FileText,
  DollarSign,
  Layers,
  Sparkles,
  Send,
  X,
  CreditCard,
  Building,
  Check
} from 'lucide-react';
import toast from 'react-hot-toast';

// Danh sách trạng thái đơn hàng dịch vụ trên Sàn
const ORDER_STATUSES = {
  ALL: { label: 'Tất cả đơn', badge: '' },
  PENDING: {
    label: 'Chờ xác nhận',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
    step: 1
  },
  CONFIRMED: {
    label: 'Đã cọc - Chuẩn bị',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
    step: 2
  },
  IN_PROGRESS: {
    label: 'Đang triển khai',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dot: 'bg-indigo-500',
    step: 3
  },
  COMPLETED: {
    label: 'Đã hoàn thành',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    step: 4
  },
  CANCELLED: {
    label: 'Đã hủy',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500',
    step: 0
  }
};

const INITIAL_ORDERS = [
  {
    id: 'ORD-2026-881',
    createdAt: '24/09/2026 14:30',
    eventName: 'Gala Dinner Kỷ Niệm 10 Năm FPT Telecom',
    eventType: 'Hội nghị & Gala Doanh Nghiệp',
    eventDate: '28/09/2026',
    eventTime: '17:30 - 22:00',
    location: 'GEM Center, 08 Nguyễn Bỉnh Khiêm, Q.1, TP.HCM',
    organizer: {
      name: 'Emma Nguyễn (Phạm Thị Kim)',
      company: 'FPT Telecom Event Team',
      phone: '0908 123 456',
      email: 'emma.nguyen@fpt.vn',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'
    },
    service: {
      id: 'SRV-001',
      name: 'Gói âm thanh biểu diễn sân khấu ngoài trời (Quy mô 500 khách)',
      category: 'Âm thanh & Ánh sáng',
      imageUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=400&q=80',
      price: 18500000,
      priceUnit: 'gói trọn gói'
    },
    depositPaid: 5550000, // 30%
    remainingAmount: 12950000,
    totalAmount: 18500000,
    status: 'PENDING',
    paymentStatus: 'Đã ký quỹ cọc 30% qua Sàn',
    setupDeadline: '14:30 ngày 28/09 (Trước giờ G 3 tiếng)',
    note: 'Ban tổ chức yêu cầu có thêm 2 micro dự phòng cho ban giám khảo và 1 line nhạc riêng cho ban nhạc acoustic biểu diễn khai mạc.'
  },
  {
    id: 'ORD-2026-879',
    createdAt: '22/09/2026 09:15',
    eventName: 'Lễ Cưới Cổ Tích - Hoàng Long & Mai Anh',
    eventType: 'Tiệc Cưới Cao Cấp',
    eventDate: '30/09/2026',
    eventTime: '11:00 - 15:30',
    location: 'White Palace Hoàng Văn Thụ, Phú Nhuận, TP.HCM',
    organizer: {
      name: 'Linh Trần (Wedding Planner)',
      company: 'The Bliss Wedding & Event',
      phone: '0912 888 999',
      email: 'linhtran@thebliss.vn',
      avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=200&q=80'
    },
    service: {
      id: 'SRV-002',
      name: 'Gói trang trí Backdrop & Không gian Check-in Floral Luxury',
      category: 'Sân khấu & Trang trí',
      imageUrl: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=400&q=80',
      price: 24000000,
      priceUnit: 'gói trọn gói'
    },
    depositPaid: 9600000, // 40%
    remainingAmount: 14400000,
    totalAmount: 24000000,
    status: 'CONFIRMED',
    paymentStatus: 'Đã giữ cọc 40% trên Sàn',
    setupDeadline: '06:00 ngày 30/09 (Thi công xuyên đêm)',
    note: 'Tone màu chủ đạo: Trắng & Hồng Pastel. Cần bàn giao chụp ảnh test sáng trước 09:30 sáng.'
  },
  {
    id: 'ORD-2026-865',
    createdAt: '18/09/2026 16:45',
    eventName: 'Hội Thảo Công Nghệ AI Summit Vietnam 2026',
    eventType: 'Hội Thảo Quốc Tế',
    eventDate: '26/09/2026',
    eventTime: '08:00 - 17:00',
    location: 'Trung tâm Hội nghị Quốc gia, Q. Nam Từ Liêm, Hà Nội',
    organizer: {
      name: 'Vũ Đức Nam',
      company: 'Vietnam AI Association',
      phone: '0934 567 890',
      email: 'nam.vu@vietnamai.org',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80'
    },
    service: {
      id: 'SRV-003',
      name: 'MC Song ngữ Anh - Việt sự kiện Hội nghị Doanh nghiệp & Gala',
      category: 'MC & Hoạt náo',
      imageUrl: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=400&q=80',
      price: 8500000,
      priceUnit: 'buổi (4 giờ)'
    },
    depositPaid: 4250000, // 50%
    remainingAmount: 4250000,
    totalAmount: 8500000,
    status: 'IN_PROGRESS',
    paymentStatus: 'Đã tạm giữ cọc 50%',
    setupDeadline: '07:00 ngày 26/09 (Test âm thanh & MC)',
    note: 'MC dẫn dắt bằng cả 2 thứ tiếng. Kịch bản đã thống nhất ngày 24/09.'
  },
  {
    id: 'ORD-2026-842',
    createdAt: '10/09/2026 11:20',
    eventName: 'Lễ Khánh Thành Nhà Máy Dược Phẩm MediCare',
    eventType: 'Lễ Khai Trương / Khánh Thành',
    eventDate: '20/09/2026',
    eventTime: '08:30 - 12:00',
    location: 'Khu công nghiệp VSIP 2, Tân Uyên, Bình Dương',
    organizer: {
      name: 'Nguyễn Văn Hùng',
      company: 'MediCare Pharma JSC',
      phone: '0918 234 567',
      email: 'hung.nguyen@medicare.vn',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80'
    },
    service: {
      id: 'SRV-005',
      name: 'Tiệc Teabreak bánh ngọt cao cấp & Trà thảo mộc tự nhiên',
      category: 'Tiệc & Ẩm thực',
      imageUrl: 'https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=400&q=80',
      price: 12750000,
      priceUnit: '150 suất'
    },
    depositPaid: 6375000,
    remainingAmount: 6375000,
    totalAmount: 12750000,
    status: 'COMPLETED',
    paymentStatus: 'Đã hoàn tất thanh toán 100%',
    setupDeadline: '07:00 ngày 20/09',
    note: 'Đã nghiệm thu sạch sẽ, khách khen bánh tươi và decor rất lịch thiệp.'
  },
  {
    id: 'ORD-2026-830',
    createdAt: '05/09/2026 15:10',
    eventName: 'Pool Party Khởi Động Mùa Hè 2026',
    eventType: 'Tiệc Ngoài Trời',
    eventDate: '15/09/2026',
    eventTime: '15:00 - 21:00',
    location: 'Thảo Điền Village, TP. Thủ Đức, TP.HCM',
    organizer: {
      name: 'Trần Minh Quân',
      company: 'GenZ Beats Club',
      phone: '0977 111 222',
      email: 'quan.tm@genzbeats.com',
      avatar: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=200&q=80'
    },
    service: {
      id: 'SRV-006',
      name: 'Hệ thống ánh sáng Moving Head Beam & Par LED sân khấu',
      category: 'Âm thanh & Ánh sáng',
      imageUrl: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=400&q=80',
      price: 14500000,
      priceUnit: 'gói / buổi'
    },
    depositPaid: 4350000,
    remainingAmount: 10150000,
    totalAmount: 14500000,
    status: 'CANCELLED',
    paymentStatus: 'Đã hoàn 100% cọc theo chính sách báo trước 7 ngày',
    setupDeadline: '13:00 ngày 15/09',
    note: 'BTC hoãn do dự báo bão đổ bộ khu vực miền Nam.'
  }
];

const VendorOrdersPage = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState(INITIAL_ORDERS);
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [sortBy, setSortBy] = useState('date_asc');

  // Modals
  const [selectedDetailOrder, setSelectedDetailOrder] = useState(null);
  const [confirmingOrder, setConfirmingOrder] = useState(null);

  // Filter & Sort logic
  const filteredOrders = useMemo(() => {
    return orders
      .filter((o) => {
        const matchStatus = selectedStatus === 'ALL' || o.status === selectedStatus;
        const matchCategory = selectedCategory === 'ALL' || o.service.category === selectedCategory;
        const query = searchQuery.trim().toLowerCase();
        const matchSearch =
          !query ||
          o.id.toLowerCase().includes(query) ||
          o.eventName.toLowerCase().includes(query) ||
          o.organizer.name.toLowerCase().includes(query) ||
          o.service.name.toLowerCase().includes(query);
        return matchStatus && matchCategory && matchSearch;
      })
      .sort((a, b) => {
        if (sortBy === 'amount_desc') return b.totalAmount - a.totalAmount;
        if (sortBy === 'amount_asc') return a.totalAmount - b.totalAmount;
        return 0; // Default order
      });
  }, [orders, selectedStatus, selectedCategory, searchQuery, sortBy]);

  // Thống kê nhanh
  const stats = useMemo(() => {
    const total = orders.length;
    const pending = orders.filter((o) => o.status === 'PENDING').length;
    const active = orders.filter((o) => o.status === 'CONFIRMED' || o.status === 'IN_PROGRESS').length;
    const completed = orders.filter((o) => o.status === 'COMPLETED').length;
    const totalRevenue = orders
      .filter((o) => o.status !== 'CANCELLED')
      .reduce((acc, curr) => acc + curr.totalAmount, 0);
    return { total, pending, active, completed, totalRevenue };
  }, [orders]);

  // Xử lý xác nhận nhận đơn đặt
  const handleConfirmOrder = (orderId) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, status: 'CONFIRMED', paymentStatus: 'Đã xác nhận & đang chuẩn bị vật tư' }
          : o
      )
    );
    toast.success(`Đã tiếp nhận và chốt lịch phục vụ cho đơn hàng: ${orderId}`);
    setConfirmingOrder(null);
    if (selectedDetailOrder?.id === orderId) {
      setSelectedDetailOrder((prev) => ({ ...prev, status: 'CONFIRMED' }));
    }
  };

  // Cập nhật trạng thái đơn (chuyển sang In Progress hoặc Completed)
  const handleUpdateStatus = (orderId, newStatus) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
    );
    const statusLabel = ORDER_STATUSES[newStatus]?.label || newStatus;
    toast.success(`Đã cập nhật trạng thái đơn ${orderId} sang "${statusLabel}"`);
    if (selectedDetailOrder?.id === orderId) {
      setSelectedDetailOrder((prev) => ({ ...prev, status: newStatus }));
    }
  };

  // Từ chối / Hủy đơn
  const handleCancelOrder = (orderId) => {
    if (window.confirm('Bạn có chắc chắn muốn hủy đơn đặt này theo điều khoản hợp đồng Sàn?')) {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: 'CANCELLED' } : o))
      );
      toast.success(`Đã cập nhật đơn ${orderId} sang trạng thái Hủy.`);
      if (selectedDetailOrder?.id === orderId) {
        setSelectedDetailOrder((prev) => ({ ...prev, status: 'CANCELLED' }));
      }
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* 1. Header Banner & Quick Metrics */}
      <section className="relative overflow-hidden rounded-[32px] border border-slate-200 bg-gradient-to-br from-indigo-700 via-blue-600 to-sky-500 p-6 text-white shadow-xl shadow-indigo-500/15 sm:p-8">
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-blue-100 backdrop-blur-md">
              <ShoppingBag className="h-3.5 w-3.5" />
              Quản lý Đơn Hàng & Hợp Đồng Sàn
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-4xl">
              Danh mục đơn đặt dịch vụ
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-blue-100 sm:text-base">
              Theo dõi tiến độ từ lúc Organizer đặt lịch, kiểm duyệt cọc bảo chứng trên Sàn, điều phối lịch thi công và hoàn tất quyết toán hợp đồng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => navigate('/vendor/chat')}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3.5 text-sm font-bold text-primary shadow-lg shadow-blue-950/20 transition-all hover:bg-blue-50 active:translate-y-0"
            >
              <MessageSquare className="h-4 w-4" />
              Chat với Organizer
            </button>
          </div>
        </div>

        {/* 4 Chỉ số KPI thống kê đơn */}
        <div className="relative z-10 mt-8 grid grid-cols-2 gap-3 border-t border-white/15 pt-6 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-md">
            <p className="text-xs font-medium text-blue-200">Tổng số đơn</p>
            <p className="mt-1 text-2xl font-extrabold">{stats.total}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-md">
            <p className="text-xs font-medium text-amber-200">Chờ xác nhận</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-300">{stats.pending}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-md">
            <p className="text-xs font-medium text-sky-200">Đang chuẩn bị / Triển khai</p>
            <p className="mt-1 text-2xl font-extrabold text-sky-300">{stats.active}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-md">
            <p className="text-xs font-medium text-emerald-200">Tổng doanh thu chốt</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-300">
              ₫{(stats.totalRevenue / 1000000).toFixed(1)}M
            </p>
          </div>
        </div>
      </section>

      {/* 2. Thanh Tabs trạng thái đơn hàng */}
      <section className="space-y-3">
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {Object.entries(ORDER_STATUSES).map(([key, item]) => {
            const isSelected = selectedStatus === key;
            const count =
              key === 'ALL'
                ? orders.length
                : orders.filter((o) => o.status === key).length;

            return (
              <button
                key={key}
                onClick={() => setSelectedStatus(key)}
                className={`flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition-all duration-200 ${
                  isSelected
                    ? 'bg-primary text-white shadow-md shadow-primary/20 scale-[1.02]'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Tìm kiếm & Lọc nâng cao */}
      <section className="flex flex-col gap-3 rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo mã đơn (ORD-...), tên sự kiện, tên Organizer..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Lọc danh mục */}
          <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-1.5">
            <Filter className="h-3.5 w-3.5 text-slate-500" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="ALL">Tất cả ngành hàng</option>
              <option value="Âm thanh & Ánh sáng">Âm thanh & Ánh sáng</option>
              <option value="Sân khấu & Trang trí">Sân khấu & Trang trí</option>
              <option value="MC & Hoạt náo">MC & Hoạt náo</option>
              <option value="Tiệc & Ẩm thực">Tiệc & Ẩm thực</option>
            </select>
          </div>

          {/* Sắp xếp */}
          <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-1.5">
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="date_asc">Sự kiện gần nhất</option>
              <option value="amount_desc">Giá trị: Cao đến thấp</option>
              <option value="amount_asc">Giá trị: Thấp đến cao</option>
            </select>
          </div>
        </div>
      </section>

      {/* 4. Danh sách các đơn đặt (Order Cards) */}
      <section className="space-y-4">
        {filteredOrders.map((order) => {
          const statusInfo = ORDER_STATUSES[order.status] || ORDER_STATUSES.PENDING;
          const isPending = order.status === 'PENDING';
          const isInProgress = order.status === 'IN_PROGRESS';
          const isConfirmed = order.status === 'CONFIRMED';

          return (
            <div
              key={order.id}
              className="group overflow-hidden rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm transition-all duration-300 hover:border-slate-300 hover:shadow-md sm:p-6"
            >
              {/* Header của thẻ đơn hàng */}
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-extrabold text-primary">
                    {order.id}
                  </span>
                  <span className="text-xs text-slate-400">• Đặt lúc: {order.createdAt}</span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusInfo.badge}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${statusInfo.dot}`} />
                    {statusInfo.label}
                  </span>
                </div>
              </div>

              {/* Thông tin chính của Đơn */}
              <div className="mt-4 grid gap-6 lg:grid-cols-[1.5fr_1.2fr_1fr]">
                {/* Cột 1: Thông tin Sự kiện & Gói dịch vụ */}
                <div className="flex gap-4">
                  <img
                    src={order.service.imageUrl}
                    alt={order.service.name}
                    className="h-20 w-24 rounded-2xl object-cover shrink-0 shadow-sm"
                  />
                  <div className="space-y-1">
                    <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      {order.eventType}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 line-clamp-1 group-hover:text-primary transition-colors">
                      {order.eventName}
                    </h3>
                    <p className="text-xs text-slate-600 font-medium line-clamp-1">
                      Dịch vụ: <strong>{order.service.name}</strong>
                    </p>
                    <div className="flex items-center gap-4 text-xs text-slate-500 pt-1">
                      <span className="inline-flex items-center gap-1 text-indigo-600 font-semibold">
                        <Calendar className="h-3.5 w-3.5" />
                        {order.eventDate} ({order.eventTime})
                      </span>
                    </div>
                  </div>
                </div>

                {/* Cột 2: Organizer & Địa điểm tổ chức */}
                <div className="space-y-2 border-l border-slate-100 pl-0 lg:pl-6 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <img
                      src={order.organizer.avatar}
                      alt={order.organizer.name}
                      className="h-7 w-7 rounded-full object-cover border border-slate-200"
                    />
                    <div>
                      <p className="font-bold text-slate-800">{order.organizer.name}</p>
                      <p className="text-[11px] text-slate-400">{order.organizer.company}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-1.5 pt-1 text-slate-500">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400 mt-0.5" />
                    <span className="line-clamp-2 leading-relaxed">{order.location}</span>
                  </div>
                </div>

                {/* Cột 3: Giá trị & Trạng thái thanh toán */}
                <div className="flex flex-col justify-between rounded-2xl bg-slate-50 p-4 text-right">
                  <div>
                    <span className="text-[11px] text-slate-500">Tổng giá trị hợp đồng</span>
                    <p className="text-lg font-black text-slate-900">
                      ₫{order.totalAmount.toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-slate-200/60 text-[11px]">
                    <span className="text-emerald-600 font-bold block">
                      Đã cọc: ₫{order.depositPaid.toLocaleString('vi-VN')}
                    </span>
                    <span className="text-slate-400">
                      Còn lại: ₫{order.remainingAmount.toLocaleString('vi-VN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Thanh hành động (Action Buttons) */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="h-4 w-4 text-indigo-500" />
                  <span>{order.paymentStatus}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedDetailOrder(order)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Chi tiết đơn
                  </button>

                  <button
                    onClick={() => navigate('/vendor/chat')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Chat
                  </button>

                  {/* Nút hành động tương ứng với từng trạng thái */}
                  {isPending && (
                    <button
                      onClick={() => handleConfirmOrder(order.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary/95 transition"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Tiếp nhận đơn
                    </button>
                  )}

                  {isConfirmed && (
                    <button
                      onClick={() => handleUpdateStatus(order.id, 'IN_PROGRESS')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700 transition"
                    >
                      Bắt đầu triển khai
                    </button>
                  )}

                  {isInProgress && (
                    <button
                      onClick={() => handleUpdateStatus(order.id, 'COMPLETED')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Hoàn thành & Nghiệm thu
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Khi không có đơn nào phù hợp */}
      {filteredOrders.length === 0 && (
        <div className="rounded-[32px] border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-800">Không tìm thấy đơn hàng phù hợp</h3>
          <p className="mt-1 text-sm text-slate-500">
            Thử thay đổi từ khóa hoặc bộ lọc trạng thái để xem các đơn khác.
          </p>
          <button
            onClick={() => {
              setSelectedStatus('ALL');
              setSelectedCategory('ALL');
              setSearchQuery('');
            }}
            className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. MODAL: Chi tiết đơn hàng & Hợp đồng (Chống tràn màn hình) */}
      {/* ======================================================== */}
      {selectedDetailOrder && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
          <div className="relative flex w-full max-w-3xl max-h-[90vh] flex-col rounded-[28px] border border-slate-200 bg-white shadow-2xl overflow-hidden">
            {/* Header Cố định */}
            <div className="flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5 sm:px-8 shrink-0">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-extrabold text-primary">
                    {selectedDetailOrder.id}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      ORDER_STATUSES[selectedDetailOrder.status]?.badge
                    }`}
                  >
                    {ORDER_STATUSES[selectedDetailOrder.status]?.label}
                  </span>
                </div>
                <h2 className="text-xl font-black text-slate-900 sm:text-2xl">
                  {selectedDetailOrder.eventName}
                </h2>
                <p className="text-xs text-slate-500">
                  Thời gian tạo đơn: {selectedDetailOrder.createdAt}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDetailOrder(null)}
                className="rounded-full border border-slate-200 p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body cuộn độc lập */}
            <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 space-y-6">
              {/* Thông tin Organizer */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  Thông tin Nhà tổ chức (Organizer)
                </h4>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={selectedDetailOrder.organizer.avatar}
                      alt={selectedDetailOrder.organizer.name}
                      className="h-12 w-12 rounded-full object-cover border-2 border-white shadow-sm"
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {selectedDetailOrder.organizer.name}
                      </p>
                      <p className="text-xs text-slate-500">{selectedDetailOrder.organizer.company}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <a
                      href={`tel:${selectedDetailOrder.organizer.phone}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Phone className="h-3.5 w-3.5 text-emerald-600" />
                      {selectedDetailOrder.organizer.phone}
                    </a>
                    <button
                      onClick={() => {
                        setSelectedDetailOrder(null);
                        navigate('/vendor/chat');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-primary/10 px-3 py-2 font-bold text-primary hover:bg-primary/20"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Nhắn tin ngay
                    </button>
                  </div>
                </div>
              </div>

              {/* Thông tin Thời gian & Địa điểm */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1 text-xs">
                  <span className="text-slate-400 block font-medium">Thời gian diễn ra</span>
                  <p className="font-bold text-slate-800 text-sm">
                    {selectedDetailOrder.eventDate} ({selectedDetailOrder.eventTime})
                  </p>
                  <p className="text-[11px] text-amber-600 font-semibold pt-1">
                    Hạn chót bàn giao: {selectedDetailOrder.setupDeadline}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1 text-xs">
                  <span className="text-slate-400 block font-medium">Địa điểm tổ chức</span>
                  <p className="font-bold text-slate-800 text-sm leading-relaxed">
                    {selectedDetailOrder.location}
                  </p>
                </div>
              </div>

              {/* Chi tiết Dịch vụ đặt */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  Gói dịch vụ đã đặt
                </h4>
                <div className="flex gap-4 items-center">
                  <img
                    src={selectedDetailOrder.service.imageUrl}
                    alt={selectedDetailOrder.service.name}
                    className="h-16 w-20 rounded-xl object-cover shrink-0"
                  />
                  <div>
                    <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                      {selectedDetailOrder.service.category}
                    </span>
                    <h5 className="text-sm font-bold text-slate-900 mt-1">
                      {selectedDetailOrder.service.name}
                    </h5>
                    <p className="text-xs text-slate-500">
                      Đơn giá niêm yết: ₫{selectedDetailOrder.service.price.toLocaleString('vi-VN')} / {selectedDetailOrder.service.priceUnit}
                    </p>
                  </div>
                </div>
              </div>

              {/* Ký quỹ & Dòng tiền */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Thanh toán & Ký quỹ Sàn (Escrow)
                </h4>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Tổng chi phí dịch vụ:</span>
                    <strong className="text-slate-900 font-bold">
                      ₫{selectedDetailOrder.totalAmount.toLocaleString('vi-VN')}
                    </strong>
                  </div>
                  <div className="flex justify-between text-emerald-600">
                    <span>Đã đặt cọc (Bảo chứng qua Sàn):</span>
                    <strong className="font-bold">
                      ₫{selectedDetailOrder.depositPaid.toLocaleString('vi-VN')}
                    </strong>
                  </div>
                  <div className="flex justify-between text-slate-600 border-t border-slate-200 pt-2 font-bold text-sm">
                    <span>Số tiền còn lại giải ngân sau nghiệm thu:</span>
                    <span className="text-primary">
                      ₫{selectedDetailOrder.remainingAmount.toLocaleString('vi-VN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Yêu cầu đặc biệt từ khách */}
              {selectedDetailOrder.note && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 text-xs">
                  <h4 className="font-bold text-amber-800 mb-1">Ghi chú đặc biệt từ Organizer:</h4>
                  <p className="text-amber-900 leading-relaxed">{selectedDetailOrder.note}</p>
                </div>
              )}
            </div>

            {/* Footer Cố định */}
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/90 px-6 py-4 sm:px-8 shrink-0">
              <button
                type="button"
                onClick={() => handleCancelOrder(selectedDetailOrder.id)}
                className="text-xs font-bold text-rose-600 hover:text-rose-700"
              >
                Hủy đơn đặt này
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDetailOrder(null)}
                  className="rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
                >
                  Đóng
                </button>

                {selectedDetailOrder.status === 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => handleConfirmOrder(selectedDetailOrder.id)}
                    className="rounded-2xl bg-primary px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary/95 transition"
                  >
                    Tiếp nhận đơn ngay
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default VendorOrdersPage;
