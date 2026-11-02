import React, { useState, useMemo, useEffect, useCallback } from 'react';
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
  Check,
  RotateCw,
  Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import { useAuth } from '@/stores/useAuth';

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

const mapBookingToOrder = (b, servicesMap = {}) => {
  const svc = servicesMap[b.serviceId] || {};

  // Status mapping
  let mappedStatus = 'PENDING';
  const rawStatus = (b.status || 'REQUESTED').toUpperCase();
  if (rawStatus === 'REQUESTED' || rawStatus === 'PENDING') {
    mappedStatus = 'PENDING';
  } else if (rawStatus === 'ACCEPTED' || rawStatus === 'CONFIRMED') {
    mappedStatus = 'CONFIRMED';
  } else if (rawStatus === 'IN_PROGRESS') {
    mappedStatus = 'IN_PROGRESS';
  } else if (rawStatus === 'COMPLETED') {
    mappedStatus = 'COMPLETED';
  } else if (rawStatus === 'CANCELLED') {
    mappedStatus = 'CANCELLED';
  }

  // Parse event date and time
  let datePart = b.eventDate || 'Theo thỏa thuận';
  let timePart = 'Trong ngày';
  if (b.eventDate && b.eventDate.includes('(')) {
    const match = b.eventDate.match(/^(.*?)\s*\((.*?)\)$/);
    if (match) {
      datePart = match[1].trim();
      timePart = match[2].trim();
    }
  }

  // Format created date
  let createdStr = 'Vừa tạo';
  let rawCreatedAt = 0;
  if (b.createdAt) {
    try {
      const d = new Date(b.createdAt);
      if (!isNaN(d.getTime())) {
        rawCreatedAt = d.getTime();
        const pad = (n) => String(n).padStart(2, '0');
        createdStr = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      } else {
        createdStr = String(b.createdAt);
      }
    } catch {
      createdStr = String(b.createdAt);
    }
  }

  const quotedPrice = Number(b.quotedPrice) || svc.price || 0;
  const depositPaid = Number(b.depositAmount) || Math.round(quotedPrice * 0.3);
  const remainingAmount = Math.max(0, quotedPrice - depositPaid);

  let paymentStatus = 'Đã ký quỹ cọc qua Sàn';
  if (mappedStatus === 'PENDING') {
    const rate = quotedPrice > 0 ? Math.round((depositPaid / quotedPrice) * 100) : 30;
    paymentStatus = `Đã ký quỹ cọc ${rate}% qua Sàn`;
  } else if (mappedStatus === 'CONFIRMED') {
    paymentStatus = 'Đã xác nhận & đang chuẩn bị vật tư';
  } else if (mappedStatus === 'IN_PROGRESS') {
    paymentStatus = 'Đang triển khai dịch vụ';
  } else if (mappedStatus === 'COMPLETED') {
    paymentStatus = 'Đã hoàn tất thanh toán & nghiệm thu';
  } else if (mappedStatus === 'CANCELLED') {
    paymentStatus = 'Đơn đã hủy theo chính sách Sàn';
  }

  const fallbackImage =
    'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=400&q=80';

  return {
    id: b.id,
    rawCreatedAt,
    createdAt: createdStr,
    eventName: b.eventName || 'Sự kiện doanh nghiệp',
    eventType: 'Sự kiện & Hội thảo',
    eventDate: datePart,
    eventTime: timePart,
    location: b.eventLocation || 'Địa điểm theo thỏa thuận',
    organizer: {
      id: b.organizerId,
      name: b.organizerName || 'Nhà tổ chức sự kiện',
      company: 'Prestige Events Partner',
      phone: b.organizerPhone || '0901234567',
      email: b.organizerEmail || 'organizer@prestigeplanner.com',
      avatar:
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'
    },
    service: {
      id: b.serviceId,
      name: b.serviceName || svc.name || 'Gói dịch vụ sự kiện',
      category: svc.categoryName || svc.category || 'Âm thanh & Ánh sáng',
      imageUrl: svc.imageUrl || fallbackImage,
      price: quotedPrice,
      priceUnit: svc.priceUnit || 'gói trọn gói'
    },
    depositPaid,
    remainingAmount,
    totalAmount: quotedPrice,
    status: mappedStatus,
    paymentStatus,
    setupDeadline: 'Bàn giao trước giờ G 2 tiếng',
    note: b.notes || ''
  };
};

const VendorOrdersPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [sortBy, setSortBy] = useState('newest');

  // Modals
  const [selectedDetailOrder, setSelectedDetailOrder] = useState(null);
  const [confirmingOrder, setConfirmingOrder] = useState(null);

  // Load real orders from backend
  const loadOrders = useCallback(async () => {
    try {
      setIsLoading(true);
      let bookings = [];

      // Query bookings for vendor
      if (user?.id) {
        try {
          bookings = await marketplaceService.getBookings({ vendorId: user.id });
        } catch (e) {
          console.warn('Query bookings by vendorId failed:', e);
        }
      }

      // If no bookings found for exact vendorId, or no user.id, check all bookings
      if (!bookings || bookings.length === 0) {
        const allBookings = await marketplaceService.getBookings();
        if (user?.id || user?.email) {
          const filtered = (allBookings || []).filter(
            (b) => b.vendorId === user?.id || (user?.email && b.vendorEmail === user?.email)
          );
          bookings = filtered.length > 0 ? filtered : allBookings;
        } else {
          bookings = allBookings || [];
        }
      }

      // Query services to enrich image, category, unit
      const servicesMap = {};
      try {
        const services = await marketplaceService.getServices();
        if (Array.isArray(services)) {
          services.forEach((s) => {
            if (s.id) servicesMap[s.id] = s;
          });
        }
      } catch (e) {
        console.warn('Could not load services for enrichment:', e);
      }

      const mapped = (bookings || []).map((b) => mapBookingToOrder(b, servicesMap));
      setOrders(mapped);
    } catch (err) {
      console.error('Failed to load vendor orders:', err);
      toast.error('Không thể tải danh sách đơn đặt');
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, user?.email]);

  useEffect(() => {
    loadOrders();
    const unsubscribe = marketplaceService.subscribeBookings(() => {
      loadOrders();
    });
    return () => unsubscribe();
  }, [loadOrders]);

  // Danh mục ngành hàng tự động từ orders
  const availableCategories = useMemo(() => {
    const cats = new Set();
    orders.forEach((o) => {
      if (o.service?.category) cats.add(o.service.category);
    });
    return Array.from(cats);
  }, [orders]);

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
        if (sortBy === 'newest') return (b.rawCreatedAt || 0) - (a.rawCreatedAt || 0);
        return 0;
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

  // Xử lý tiếp nhận đơn đặt (Chuyển sang CONFIRMED)
  const handleConfirmOrder = async (orderId) => {
    try {
      await marketplaceService.updateBookingStatus(orderId, 'CONFIRMED');
      toast.success(`Đã tiếp nhận và chốt lịch phục vụ cho đơn hàng: ${orderId}`);
      setConfirmingOrder(null);
      if (selectedDetailOrder?.id === orderId) {
        setSelectedDetailOrder((prev) => (prev ? { ...prev, status: 'CONFIRMED' } : null));
      }
      await loadOrders();
    } catch (err) {
      console.error('Lỗi khi tiếp nhận đơn:', err);
      toast.error(err?.response?.data?.message || 'Có lỗi khi tiếp nhận đơn hàng');
    }
  };

  // Cập nhật trạng thái đơn (chuyển sang In Progress hoặc Completed)
  const handleUpdateStatus = async (orderId, newStatus) => {
    try {
      await marketplaceService.updateBookingStatus(orderId, newStatus);
      const statusLabel = ORDER_STATUSES[newStatus]?.label || newStatus;
      toast.success(`Đã cập nhật trạng thái đơn ${orderId} sang "${statusLabel}"`);
      if (selectedDetailOrder?.id === orderId) {
        setSelectedDetailOrder((prev) => (prev ? { ...prev, status: newStatus } : null));
      }
      await loadOrders();
    } catch (err) {
      console.error('Lỗi khi cập nhật trạng thái đơn:', err);
      toast.error(err?.response?.data?.message || 'Có lỗi khi cập nhật trạng thái đơn');
    }
  };

  // Từ chối / Hủy đơn
  const handleCancelOrder = async (orderId) => {
    if (window.confirm('Bạn có chắc chắn muốn hủy đơn đặt này theo điều khoản hợp đồng Sàn?')) {
      try {
        await marketplaceService.updateBookingStatus(orderId, 'CANCELLED');
        toast.success(`Đã cập nhật đơn ${orderId} sang trạng thái Hủy.`);
        if (selectedDetailOrder?.id === orderId) {
          setSelectedDetailOrder((prev) => (prev ? { ...prev, status: 'CANCELLED' } : null));
        }
        await loadOrders();
      } catch (err) {
        console.error('Lỗi khi hủy đơn:', err);
        toast.error(err?.response?.data?.message || 'Có lỗi khi hủy đơn');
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
              onClick={loadOrders}
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white/20 px-4 py-3.5 text-sm font-bold text-white backdrop-blur-md transition-all hover:bg-white/30 cursor-pointer disabled:opacity-50"
              title="Làm mới dữ liệu từ hệ thống"
            >
              <RotateCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
              Đồng bộ
            </button>

            <button
              onClick={() => navigate('/vendor/chat')}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3.5 text-sm font-bold text-primary shadow-lg shadow-blue-950/20 transition-all hover:bg-blue-50 active:translate-y-0 cursor-pointer"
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
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              {!availableCategories.includes('Âm thanh & Ánh sáng') && (
                <option value="Âm thanh & Ánh sáng">Âm thanh & Ánh sáng</option>
              )}
              {!availableCategories.includes('Sân khấu & Trang trí') && (
                <option value="Sân khấu & Trang trí">Sân khấu & Trang trí</option>
              )}
              {!availableCategories.includes('MC & Hoạt náo') && (
                <option value="MC & Hoạt náo">MC & Hoạt náo</option>
              )}
              {!availableCategories.includes('Tiệc & Ẩm thực') && (
                <option value="Tiệc & Ẩm thực">Tiệc & Ẩm thực</option>
              )}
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
              <option value="newest">Mới nhất</option>
              <option value="amount_desc">Giá trị: Cao đến thấp</option>
              <option value="amount_asc">Giá trị: Thấp đến cao</option>
            </select>
          </div>
        </div>
      </section>

      {/* 4. Danh sách các đơn đặt (Order Cards) */}
      {isLoading && orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[32px] border border-slate-200 bg-white p-16 text-center shadow-sm">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <h3 className="mt-4 text-base font-bold text-slate-800">Đang đồng bộ đơn đặt từ hệ thống...</h3>
          <p className="mt-1 text-xs text-slate-500">Vui lòng đợi giây lát trong khi chúng tôi tải dữ liệu thực tế.</p>
        </div>
      ) : (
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
                    onClick={() => navigate('/vendor/chat', { state: { order } })}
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
      )}

      {/* Khi không có đơn nào phù hợp */}
      {!isLoading && filteredOrders.length === 0 && (
        <div className="rounded-[32px] border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-800">
            {orders.length === 0 ? 'Chưa có đơn đặt dịch vụ nào' : 'Không tìm thấy đơn hàng phù hợp'}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {orders.length === 0
              ? 'Khi Nhà tổ chức (Organizer) gửi yêu cầu thuê gói dịch vụ của bạn trên Sàn, đơn hàng sẽ hiển thị tại đây.'
              : 'Thử thay đổi từ khóa hoặc bộ lọc trạng thái để xem các đơn khác.'}
          </p>
          {orders.length > 0 && (
            <button
              onClick={() => {
                setSelectedStatus('ALL');
                setSelectedCategory('ALL');
                setSearchQuery('');
              }}
              className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
            >
              Đặt lại bộ lọc
            </button>
          )}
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
                        const targetOrder = selectedDetailOrder;
                        setSelectedDetailOrder(null);
                        navigate('/vendor/chat', { state: { order: targetOrder } });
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
              {selectedDetailOrder.status !== 'CANCELLED' && selectedDetailOrder.status !== 'COMPLETED' ? (
                <button
                  type="button"
                  onClick={() => handleCancelOrder(selectedDetailOrder.id)}
                  className="text-xs font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                >
                  Hủy đơn đặt này
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDetailOrder(null)}
                  className="rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  Đóng
                </button>

                {selectedDetailOrder.status === 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => handleConfirmOrder(selectedDetailOrder.id)}
                    className="rounded-2xl bg-primary px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary/95 transition cursor-pointer"
                  >
                    Tiếp nhận đơn ngay
                  </button>
                )}

                {selectedDetailOrder.status === 'CONFIRMED' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedDetailOrder.id, 'IN_PROGRESS')}
                    className="rounded-2xl bg-indigo-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700 transition cursor-pointer"
                  >
                    Bắt đầu triển khai
                  </button>
                )}

                {selectedDetailOrder.status === 'IN_PROGRESS' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedDetailOrder.id, 'COMPLETED')}
                    className="rounded-2xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition cursor-pointer"
                  >
                    Hoàn thành & Nghiệm thu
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
