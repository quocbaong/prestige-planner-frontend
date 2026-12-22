import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import StatCard from '@/components/ui/StatCard';
import ConfirmActionModal from '@/components/modals/ConfirmActionModal';
import BookingComplianceModal, {
  getContractBadgeMeta,
  getSurveyBadgeMeta,
} from '@/components/modals/BookingComplianceModal';
import {
  ShoppingBag,
  Search,
  Filter,
  Calendar,
  ClipboardCheck,
  Clock,
  FileSignature,
  MapPin,
  Phone,
  MessageSquare,
  Eye,
  AlertTriangle,
  ArrowUpDown,
  ShieldCheck,
  DollarSign,
  Layers,
  X,
  Check,
  Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import {
  BOOKING_STATUS,
  getBookingStatusMeta,
  acceptanceRemaining,
  canCancel,
  isDepositPaid,
  formatBookingDateTime
} from '@/services/vendor/bookingStatus';
import { useAuth } from '@/stores/useAuth';
import { SERVICE_IMAGE_PLACEHOLDER } from '@/lib/eventImage';

const VENDOR_STATUS_TABS = [
  ['ALL', { label: 'Tất cả đơn' }],
  ...Object.entries(BOOKING_STATUS).map(([key, val]) => [
    key,
    key === 'COMPLETED' ? { ...val, label: 'Chờ nhà tổ chức nghiệm thu' } : val
  ])
];

const getVendorStatusMeta = (orderOrStatus) => {
  const meta = getBookingStatusMeta(orderOrStatus);
  const status = typeof orderOrStatus === 'string' ? orderOrStatus : orderOrStatus?.status;
  if (status === 'COMPLETED') {
    return { ...meta, label: 'Chờ nhà tổ chức nghiệm thu' };
  }
  return meta;
};

const extractApiError = (err, fallback) =>
  err?.response?.data?.message || err?.response?.data?.error || err?.message || fallback;

const mapBookingToOrder = (b, servicesMap = {}) => {
  const svc = servicesMap[b.serviceId] || {};
  const status = (b.status || 'REQUESTED').toUpperCase();

  // Parse event date and time
  const rawEventDate = b.eventDate || b.eventStartAt;
  let datePart = 'Theo thỏa thuận';
  let timePart = '';
  if (rawEventDate) {
    if (typeof rawEventDate === 'string' && rawEventDate.includes('(')) {
      const match = rawEventDate.match(/^(.*?)\s*\((.*?)\)$/);
      if (match) {
        datePart = match[1].trim();
        timePart = match[2].trim();
      } else {
        datePart = rawEventDate;
      }
    } else {
      datePart = formatBookingDateTime(rawEventDate, 'Theo thỏa thuận');
    }
  }

  // Format created date
  let createdStr = 'Vừa tạo';
  let rawCreatedAt = 0;
  if (b.createdAt) {
    const d = new Date(b.createdAt);
    if (!Number.isNaN(d.getTime())) {
      rawCreatedAt = d.getTime();
      createdStr = formatBookingDateTime(d, 'Vừa tạo');
    } else {
      createdStr = String(b.createdAt);
    }
  }

  const quotedPrice = Number(b.quotedPrice) || svc.price || 0;
  const depositAmount = Number(b.depositAmount) || 0;
  const depositPaid = isDepositPaid(b);
  const remainingAmount = Math.max(0, quotedPrice - depositAmount);

  let paymentStatus = 'Chưa thanh toán cọc';
  if (status === 'REQUESTED') {
    paymentStatus = 'Chờ nhà cung cấp tiếp nhận (chưa đặt cọc)';
  } else if (status === 'ACCEPTED') {
    paymentStatus = 'Đã tiếp nhận – chờ nhà tổ chức đặt cọc';
  } else if (status === 'CONFIRMED') {
    paymentStatus = 'Đã đặt cọc qua Sàn – sẵn sàng triển khai';
  } else if (status === 'IN_PROGRESS') {
    paymentStatus = 'Đã đặt cọc – đang triển khai dịch vụ';
  } else if (status === 'COMPLETED') {
    paymentStatus = 'Sự kiện đã kết thúc – chờ nhà tổ chức nghiệm thu';
  } else if (status === 'WORK_ACCEPTED') {
    paymentStatus = b.settledAt
      ? 'Đã nghiệm thu & quyết toán'
      : 'Đã nghiệm thu – đang chờ quyết toán';
  } else if (status === 'DISPUTED') {
    paymentStatus = 'Đang khiếu nại – chờ Ban Quản Trị xử lý';
  } else if (status === 'REFUNDED') {
    paymentStatus = 'Đã hoàn tiền cọc cho nhà tổ chức';
  } else if (status === 'CANCELLED') {
    paymentStatus =
      b.cancelledBy === 'SYSTEM'
        ? 'Đơn hết hạn do chưa đặt cọc'
        : 'Đơn đã hủy theo chính sách Sàn';
  }

  const fallbackImage = SERVICE_IMAGE_PLACEHOLDER;

    const notesText = b.notes || '';
    const setupMatch = notesText.match(/\[BÀN GIAO MẶT BẰNG & SETUP:\s*(.*?)\]/i);
    const setupDeadline = setupMatch
      ? setupMatch[1]
      : (svc.leadTime ? `Có mặt chuẩn bị: ${svc.leadTime}` : 'Bàn giao trước giờ G 2 tiếng');
    const cleanNotes = notesText.replace(/\[BÀN GIAO MẶT BẰNG & SETUP:\s*.*?\]\s*/i, '').trim();

    return {
      id: b.id,
      rawCreatedAt,
      createdAt: createdStr,
      eventName: b.eventName || 'Sự kiện doanh nghiệp',
      eventType: 'Sự kiện & Hội thảo',
      eventDate: datePart,
      eventTime: timePart,
      eventStartAt: b.eventStartAt || null,
      eventEndAt: b.eventEndAt || null,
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
      depositAmount,
      isDepositPaid: depositPaid,
      depositPaidAt: b.depositPaidAt || null,
      remainingAmount,
      totalAmount: quotedPrice,
      status,
      autoAccepted: Boolean(b.autoAccepted),
      cancelledBy: b.cancelledBy || null,
      acceptanceDeadline: b.acceptanceDeadline || null,
      settledAt: b.settledAt || null,
      disputeReason: b.disputeReason || null,
      disputeResolution: b.disputeResolution || null,
      disputeResolutionNote: b.disputeResolutionNote || null,
      paymentStatus,
      setupDeadline,
      note: cleanNotes || notesText,
      serviceName: b.serviceName || svc.name || 'Gói dịch vụ sự kiện',
      surveyStatus: b.surveyStatus || null,
      contractStatus: b.contractStatus || null,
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
  const [complianceModal, setComplianceModal] = useState({ isOpen: false, order: null, tab: 'survey' });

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
      toast.error(extractApiError(err, 'Không thể tải danh sách đơn đặt'));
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
    const pending = orders.filter((o) => o.status === 'REQUESTED' || o.status === 'ACCEPTED').length;
    const active = orders.filter((o) => o.status === 'CONFIRMED' || o.status === 'IN_PROGRESS').length;
    const completed = orders.filter((o) => o.status === 'WORK_ACCEPTED' || Boolean(o.settledAt)).length;
    const totalRevenue = orders
      .filter((o) => o.status !== 'CANCELLED' && o.status !== 'REFUNDED')
      .reduce((acc, curr) => acc + curr.totalAmount, 0);
    return { total, pending, active, completed, totalRevenue };
  }, [orders]);

  // Xử lý tiếp nhận đơn đặt (Chuyển sang ACCEPTED)
  const handleConfirmOrder = async (orderId) => {
    try {
      await marketplaceService.updateBookingStatus(orderId, 'ACCEPTED');
      toast.success(`Đã tiếp nhận đơn hàng ${orderId}, chờ Nhà tổ chức đặt cọc`);
      if (selectedDetailOrder?.id === orderId) {
        setSelectedDetailOrder((prev) => (prev ? { ...prev, status: 'ACCEPTED' } : null));
      }
      await loadOrders();
    } catch (err) {
      console.error('Lỗi khi tiếp nhận đơn:', err);
      toast.error(extractApiError(err, 'Có lỗi khi tiếp nhận đơn hàng'));
    }
  };

  // Cập nhật trạng thái đơn (chuyển sang IN_PROGRESS)
  const handleUpdateStatus = async (orderId, newStatus) => {
    try {
      await marketplaceService.updateBookingStatus(orderId, newStatus);
      const statusLabel = getVendorStatusMeta(newStatus).label;
      toast.success(`Đã cập nhật trạng thái đơn ${orderId} sang "${statusLabel}"`);
      if (selectedDetailOrder?.id === orderId) {
        setSelectedDetailOrder((prev) => (prev ? { ...prev, status: newStatus } : null));
      }
      await loadOrders();
    } catch (err) {
      console.error('Lỗi khi cập nhật trạng thái đơn:', err);
      toast.error(extractApiError(err, 'Có lỗi khi cập nhật trạng thái đơn'));
    }
  };

  const [cancelConfirmData, setCancelConfirmData] = useState(null);
  const [isCancellingOrder, setIsCancellingOrder] = useState(false);

  // Từ chối / Hủy đơn
  const executeCancelOrReject = (order, confirmMessage, successMessage) => {
    const orderId = typeof order === 'string' ? order : order?.id;
    if (!orderId) return;
    setCancelConfirmData({ orderId, confirmMessage, successMessage });
  };

  const confirmCancelOrReject = async () => {
    if (!cancelConfirmData) return;
    const { orderId, successMessage } = cancelConfirmData;
    try {
      setIsCancellingOrder(true);
      await marketplaceService.updateBookingStatus(orderId, 'CANCELLED');
      toast.success(successMessage(orderId));
      setCancelConfirmData(null);
      if (selectedDetailOrder?.id === orderId) {
        setSelectedDetailOrder((prev) => (prev ? { ...prev, status: 'CANCELLED' } : null));
      }
      await loadOrders();
    } catch (err) {
      console.error('Lỗi khi cập nhật hủy/từ chối đơn:', err);
      toast.error(extractApiError(err, 'Có lỗi khi thực hiện thao tác'));
    } finally {
      setIsCancellingOrder(false);
    }
  };

  const handleCancelOrder = (order) =>
    executeCancelOrReject(
      order,
      'Bạn có chắc chắn muốn hủy đơn đặt này? Sau khi đã đặt cọc, tiền cọc sẽ được hoàn lại cho Nhà tổ chức theo chính sách Sàn.',
      (orderId) => `Đã cập nhật đơn ${orderId} sang trạng thái Hủy.`
    );

  const handleRejectOrder = (order) =>
    executeCancelOrReject(
      order,
      'Bạn có chắc chắn muốn từ chối (không tiếp nhận) yêu cầu đặt dịch vụ này không?',
      (orderId) => `Đã từ chối tiếp nhận đơn ${orderId}.`
    );

  return (
    <div className="space-y-8 pb-12">
      {/* 1. Header Banner */}
      <section className="relative overflow-hidden rounded-[32px] border border-blue-500/20 bg-gradient-to-r from-blue-700 via-indigo-600 to-indigo-800 p-6 text-white shadow-xl shadow-indigo-500/10 sm:p-8">
        <div className="absolute -right-12 -top-12 h-64 w-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-12 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl lg:text-4xl text-white">
              Danh mục đơn đặt dịch vụ
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-blue-100/90 sm:text-base">
              Theo dõi tiến độ từ lúc Organizer đặt lịch, kiểm duyệt cọc bảo chứng trên Sàn, điều phối lịch thi công và hoàn tất quyết toán hợp đồng.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Hàng 4 StatCard thống kê đơn */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Tổng số đơn"
          value={stats.total}
          icon={ShoppingBag}
          iconBg="bg-indigo-50"
          iconColor="text-indigo-600"
        />
        <StatCard
          title="Chờ xác nhận"
          value={stats.pending}
          icon={Clock}
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
          valueColor="text-amber-600"
        />
        <StatCard
          title="Đang chuẩn bị / Triển khai"
          value={stats.active}
          icon={Layers}
          iconBg="bg-sky-50"
          iconColor="text-sky-600"
          valueColor="text-sky-600"
        />
        <StatCard
          title="Tổng doanh thu chốt"
          value={
            stats.totalRevenue >= 1000000000
              ? `${(stats.totalRevenue / 1000000000).toFixed(1)}B đ`
              : stats.totalRevenue >= 1000000
              ? `${(stats.totalRevenue / 1000000).toFixed(1)}M đ`
              : `${stats.totalRevenue.toLocaleString('vi-VN')} đ`
          }
          icon={DollarSign}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
        />
      </section>

      {/* 2. Tìm kiếm & Lọc nâng cao */}
      <section className="flex flex-col gap-3 rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo mã đơn (SB-...), tên sự kiện, tên Organizer..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Lọc trạng thái */}
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <Layers className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer max-w-[230px]"
            >
              {VENDOR_STATUS_TABS.map(([key, item]) => {
                const count =
                  key === 'ALL'
                    ? orders.length
                    : orders.filter((o) => o.status === key).length;
                return (
                  <option key={key} value={key}>
                    {item.label} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          {/* Lọc danh mục */}
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <Filter className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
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
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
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
          const statusInfo = getVendorStatusMeta(order);
          const isRequested = order.status === 'REQUESTED';
          const isConfirmed = order.status === 'CONFIRMED';
          const isCompletedAwaiting = order.status === 'COMPLETED';
          const remaining = isCompletedAwaiting ? acceptanceRemaining(order.acceptanceDeadline) : null;
          const showCancel = canCancel(order);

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
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pt-1">
                      <span className="inline-flex items-center gap-1 text-indigo-600 font-semibold">
                        <Calendar className="h-3.5 w-3.5" />
                        {order.eventDate}{order.eventTime ? ` (${order.eventTime})` : ''}
                      </span>
                      {order.setupDeadline && (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200 text-[11px]">
                          <Clock className="h-3 w-3 text-amber-600" />
                          Setup: {order.setupDeadline}
                        </span>
                      )}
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
                      {order.totalAmount.toLocaleString('vi-VN')} đ
                    </p>
                  </div>
                  <div className="pt-2 border-t border-slate-200/60 text-[11px]">
                    {order.isDepositPaid ? (
                      <span className="text-emerald-600 font-bold block">
                        Đã cọc: {order.depositAmount.toLocaleString('vi-VN')} đ
                      </span>
                    ) : (
                      <span className="text-amber-600 font-bold block">
                        Cọc cần đóng: {order.depositAmount.toLocaleString('vi-VN')} đ
                      </span>
                    )}
                    <span className="text-slate-400">
                      Còn lại: {order.remainingAmount.toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                </div>
              </div>

                  {/* Thanh hành động (Action Buttons) */}
              {isCompletedAwaiting && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-xs font-semibold text-orange-800">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 shrink-0 text-orange-600" />
                    <span>
                      Chờ nhà tổ chức nghiệm thu
                      {remaining && !remaining.expired
                        ? ` • Còn ${remaining.hours}h ${remaining.minutes}m`
                        : ' • Đã hết hạn nghiệm thu (đang chờ tự động nghiệm thu)'}
                    </span>
                  </div>
                  {order.acceptanceDeadline && (
                    <span className="text-[11px] text-orange-700">
                      Hạn nghiệm thu: {formatBookingDateTime(order.acceptanceDeadline)}
                    </span>
                  )}
                </div>
              )}

              {order.status === 'DISPUTED' && order.disputeReason && (
                <div className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>
                    <strong>Lý do khiếu nại:</strong> {order.disputeReason}
                  </span>
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="h-4 w-4 text-indigo-500" />
                  <span>{order.paymentStatus}</span>
                  {order.surveyStatus && (
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getSurveyBadgeMeta(order.surveyStatus).badge}`}>
                      <ClipboardCheck className="h-3 w-3" />
                      {getSurveyBadgeMeta(order.surveyStatus).label}
                    </span>
                  )}
                  {order.contractStatus && (
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getContractBadgeMeta(order.contractStatus).badge}`}>
                      <FileSignature className="h-3 w-3" />
                      {getContractBadgeMeta(order.contractStatus).label}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(order.surveyStatus || order.contractStatus) && order.status !== 'CANCELLED' && (
                    <button
                      type="button"
                      onClick={() =>
                        setComplianceModal({
                          isOpen: true,
                          order,
                          tab: order.surveyStatus === 'SUBMITTED' ? 'survey' : 'contract',
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
                    >
                      <FileSignature className="h-3.5 w-3.5" />
                      Khảo sát &amp; Hợp đồng
                    </button>
                  )}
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

                  {showCancel && !isRequested && (
                    <button
                      onClick={() => handleCancelOrder(order)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    >
                      Hủy đơn
                    </button>
                  )}

                  {/* Nút hành động tương ứng với từng trạng thái */}
                  {isRequested && (
                    <>
                      <button
                        onClick={() => handleRejectOrder(order)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-100 transition cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        Không tiếp nhận
                      </button>
                      <button
                        onClick={() => handleConfirmOrder(order.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary/95 transition cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Tiếp nhận đơn
                      </button>
                    </>
                  )}

                  {isConfirmed && (
                    <button
                      onClick={() => handleUpdateStatus(order.id, 'IN_PROGRESS')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700 transition"
                    >
                      Bắt đầu triển khai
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
                      getVendorStatusMeta(selectedDetailOrder).badge
                    }`}
                  >
                    {getVendorStatusMeta(selectedDetailOrder).label}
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
                    {selectedDetailOrder.eventDate}{selectedDetailOrder.eventTime ? ` (${selectedDetailOrder.eventTime})` : ''}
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
                      Đơn giá niêm yết: {(selectedDetailOrder.service.price || 0).toLocaleString('vi-VN')} đ / {selectedDetailOrder.service.priceUnit}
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
                      {(selectedDetailOrder.totalAmount || 0).toLocaleString('vi-VN')} đ
                    </strong>
                  </div>
                  {selectedDetailOrder.isDepositPaid ? (
                    <div className="flex justify-between text-emerald-600">
                      <span>Đã đặt cọc (Bảo chứng qua Sàn):</span>
                      <strong className="font-bold">
                        {(selectedDetailOrder.depositAmount || 0).toLocaleString('vi-VN')} đ
                      </strong>
                    </div>
                  ) : (
                    <div className="flex justify-between text-amber-600">
                      <span>Cọc cần đóng (chưa thanh toán):</span>
                      <strong className="font-bold">
                        {(selectedDetailOrder.depositAmount || 0).toLocaleString('vi-VN')} đ
                      </strong>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600 border-t border-slate-200 pt-2 font-bold text-sm">
                    <span>Số tiền còn lại giải ngân sau nghiệm thu:</span>
                    <span className="text-primary font-bold">
                      {(selectedDetailOrder.remainingAmount || 0).toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                </div>
              </div>

              {selectedDetailOrder.status === 'COMPLETED' && (() => {
                const detailRemaining = acceptanceRemaining(selectedDetailOrder.acceptanceDeadline);
                return (
                  <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4 text-xs text-orange-800 space-y-1">
                    <div className="flex items-center gap-2 font-bold">
                      <Clock className="h-4 w-4 shrink-0 text-orange-600" />
                      <span>
                        Chờ nhà tổ chức nghiệm thu
                        {!detailRemaining.expired
                          ? ` • Còn ${detailRemaining.hours}h ${detailRemaining.minutes}m`
                          : ' • Đã hết hạn nghiệm thu (đang chờ tự động nghiệm thu)'}
                      </span>
                    </div>
                    {selectedDetailOrder.acceptanceDeadline && (
                      <p className="text-orange-700">
                        Hạn nghiệm thu: {formatBookingDateTime(selectedDetailOrder.acceptanceDeadline)}
                      </p>
                    )}
                  </div>
                );
              })()}

              {selectedDetailOrder.status === 'DISPUTED' && selectedDetailOrder.disputeReason && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 space-y-1">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                    <span>Đang khiếu nại – chờ Ban Quản Trị xử lý</span>
                  </div>
                  <p>
                    <strong>Lý do khiếu nại:</strong> {selectedDetailOrder.disputeReason}
                  </p>
                </div>
              )}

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
              {canCancel(selectedDetailOrder) && selectedDetailOrder.status !== 'REQUESTED' ? (
                <button
                  type="button"
                  onClick={() => handleCancelOrder(selectedDetailOrder)}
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

                {selectedDetailOrder.status === 'REQUESTED' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleRejectOrder(selectedDetailOrder)}
                      className="inline-flex items-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-100 transition cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      Không tiếp nhận
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmOrder(selectedDetailOrder.id)}
                      className="rounded-2xl bg-primary px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary/95 transition cursor-pointer"
                    >
                      Tiếp nhận đơn ngay
                    </button>
                  </>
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
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
      <ConfirmActionModal
        isOpen={Boolean(cancelConfirmData)}
        onClose={() => !isCancellingOrder && setCancelConfirmData(null)}
        onConfirm={confirmCancelOrReject}
        actionType="suspend"
        badgeText="Xác nhận thao tác"
        title="Hủy / Từ chối đơn đặt dịch vụ"
        message={cancelConfirmData?.confirmMessage}
        confirmText="Xác nhận"
        isLoading={isCancellingOrder}
      />
      <BookingComplianceModal
        isOpen={complianceModal.isOpen}
        initialTab={complianceModal.tab}
        booking={complianceModal.order}
        role="VENDOR"
        currentUserName={user?.fullName || user?.name || ''}
        onClose={() => setComplianceModal({ isOpen: false, order: null, tab: 'survey' })}
        onUpdated={loadOrders}
      />
    </div>
  );
};

export default VendorOrdersPage;
