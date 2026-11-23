import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  BriefcaseBusiness,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Search,
  Filter,
  Check,
  X,
  Eye,
  Layers,
  ShieldCheck,
  DollarSign,
  Building2,
  Sparkles,
  FileText,
  Phone,
  Mail,
  Calendar,
  ChevronRight,
  Info,
  SlidersHorizontal,
  ChevronDown,
  Star,
  Users,
  AlertCircle
} from 'lucide-react';
import toast from 'react-hot-toast';
import StatCard from '@/components/ui/StatCard';
import {
  marketplaceService,
  SERVICE_CATEGORIES,
  SERVICE_STATUSES
} from '@/services/vendor/marketplaceService';
import BookingDisputesSection from './components/BookingDisputesSection';

const notifyAdminServicesError = (err) => {
  console.error('Failed to load admin services from backend:', err);
  const status = err?.response?.status || err?.status || err?.apiError?.status;
  if (status === 403) {
    toast.error('Tài khoản hiện tại không có quyền Quản trị viên (403 Forbidden). Vui lòng đăng nhập lại tài khoản Admin.');
  } else if (status === 401) {
    toast.error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại tài khoản Admin.');
  } else {
    toast.error(err?.response?.data?.message || err?.apiError?.message || 'Không thể kết nối đến dịch vụ quản trị chợ.');
  }
};

const AdminServicesPage = () => {
  const [activeTab, setActiveTab] = useState('services');
  const [services, setServices] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState('pending_first');

  // Selected services for bulk actions
  const [selectedServiceIds, setSelectedServiceIds] = useState([]);

  // Modals
  const [detailModalService, setDetailModalService] = useState(null);
  const [actionModal, setActionModal] = useState({
    isOpen: false,
    service: null,
    actionType: 'APPROVE', // 'APPROVE' | 'REJECT' | 'REVISION'
    adminNote: '',
  });

  // Load and subscribe to real-time service changes
  const refreshServices = useCallback(async () => {
    try {
      const list = await marketplaceService.getAdminServices({ status: 'ALL' });
      setServices(Array.isArray(list) ? list : []);
    } catch (err) {
      notifyAdminServicesError(err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    marketplaceService
      .getAdminServices({ status: 'ALL' })
      .then((list) => {
        if (active) {
          setServices(Array.isArray(list) ? list : []);
        }
      })
      .catch((err) => {
        if (active) {
          notifyAdminServicesError(err);
        }
      });

    const unsubscribe = marketplaceService.subscribe(() => {
      refreshServices();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshServices]);

  // Statistics
  const stats = useMemo(() => {
    const total = services.length;
    const pending = services.filter((s) => s.status === 'PENDING').length;
    const active = services.filter((s) => s.status === 'ACTIVE').length;
    const revision = services.filter((s) => s.status === 'REVISION').length;
    const paused = services.filter((s) => s.status === 'PAUSED').length;
    const rejected = services.filter((s) => s.status === 'REJECTED').length;
    return { total, pending, active, revision, paused, rejected };
  }, [services]);

  // Filtered and Sorted Services
  const filteredServices = useMemo(() => {
    return services
      .filter((s) => {
        const matchStatus = selectedStatus === 'ALL' || s.status === selectedStatus;
        const matchCategory = selectedCategory === 'all' || s.categoryId === selectedCategory;
        const query = searchQuery.trim().toLowerCase();
        const matchQuery =
          !query ||
          s.name?.toLowerCase().includes(query) ||
          s.vendorName?.toLowerCase().includes(query) ||
          s.categoryName?.toLowerCase().includes(query) ||
          s.description?.toLowerCase().includes(query);
        return matchStatus && matchCategory && matchQuery;
      })
      .sort((a, b) => {
        if (sortBy === 'pending_first') {
          if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
          if (b.status === 'PENDING' && a.status !== 'PENDING') return 1;
          return 0;
        }
        if (sortBy === 'price_desc') return b.price - a.price;
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
        return 0;
      });
  }, [services, selectedStatus, selectedCategory, searchQuery, sortBy]);

  // Handle Quick Approval
  const handleQuickApprove = async (service, e) => {
    if (e) e.stopPropagation();
    try {
      await marketplaceService.approveService(
        service.id,
        'Ban Quản Trị Sàn đã duyệt và kích hoạt dịch vụ hiển thị trên Chợ Dịch Vụ.'
      );
      toast.success(`Đã phê duyệt gói dịch vụ: "${service.name}"`);
      await refreshServices();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Có lỗi khi phê duyệt dịch vụ');
    }
  };

  // Open Action Modal (Approve, Revision, Reject)
  const openActionModal = (service, actionType, e) => {
    if (e) e.stopPropagation();
    let defaultNote = '';
    if (actionType === 'APPROVE') {
      defaultNote = 'Hồ sơ năng lực và quy cách dịch vụ đạt tiêu chuẩn kiểm định của Prestige Planner.';
    } else if (actionType === 'REVISION') {
      defaultNote = 'Vui lòng bổ sung hồ sơ chứng nhận an toàn, báo giá chi tiết và ảnh chụp thực tế chất lượng cao.';
    } else if (actionType === 'REJECT') {
      defaultNote = 'Dịch vụ chưa đáp ứng các tiêu chuẩn cam kết chất lượng hoặc trùng lặp với danh mục đã có.';
    }

    setActionModal({
      isOpen: true,
      service,
      actionType,
      adminNote: defaultNote,
    });
  };

  // Submit Action Modal
  const handleConfirmAction = async (e) => {
    e.preventDefault();
    const { service, actionType, adminNote } = actionModal;
    if (!service) return;

    try {
      if (actionType === 'APPROVE') {
        await marketplaceService.approveService(service.id, adminNote);
        toast.success(`Đã phê duyệt thành công dịch vụ: ${service.name}`);
      } else if (actionType === 'REVISION') {
        await marketplaceService.requestRevision(service.id, adminNote);
        toast.success(`Đã gửi yêu cầu chỉnh sửa / bổ sung cho đối tác: ${service.vendorName}`);
      } else if (actionType === 'REJECT') {
        await marketplaceService.rejectService(service.id, adminNote);
        toast.error(`Đã từ chối kiểm duyệt dịch vụ: ${service.name}`);
      }

      setActionModal({ isOpen: false, service: null, actionType: 'APPROVE', adminNote: '' });
      if (detailModalService?.id === service.id) {
        setDetailModalService(null);
      }
      await refreshServices();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Thao tác không thành công');
    }
  };

  // Toggle selection
  const handleToggleSelectAll = () => {
    const pendingIds = filteredServices.filter((s) => s.status === 'PENDING').map((s) => s.id);
    if (selectedServiceIds.length === pendingIds.length && pendingIds.length > 0) {
      setSelectedServiceIds([]);
    } else {
      setSelectedServiceIds(pendingIds);
    }
  };

  const handleToggleSelectOne = (id) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Bulk Approve Selected
  const handleBulkApprove = async () => {
    if (selectedServiceIds.length === 0) return;
    try {
      await marketplaceService.bulkApprove(
        selectedServiceIds,
        'Phê duyệt hàng loạt bởi Quản Trị Viên Sàn Prestige Planner.'
      );
      toast.success(`Đã phê duyệt thành công ${selectedServiceIds.length} dịch vụ!`);
      setSelectedServiceIds([]);
      await refreshServices();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Có lỗi khi phê duyệt hàng loạt');
    }
  };

  // Format currency
  const formatVND = (num) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num || 0);
  };

  return (
    <div className="space-y-8 pb-16">
      {/* 1. Header Banner */}
      <section className="relative overflow-hidden rounded-[32px] border border-slate-200 bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-900 p-6 text-white shadow-xl sm:p-8">
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-blue-200 backdrop-blur-md">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
              Sàn Giao Dịch Dịch Vụ Sự Kiện &bull; Trung Tâm Kiểm Duyệt
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl lg:text-4xl">
              Kiểm duyệt & Quản lý gói dịch vụ Vendor
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Thẩm định năng lực nhà cung cấp, kiểm tra thông số thiết bị, chính sách giá và phê duyệt dịch vụ để các Nhà tổ chức sự kiện có thể thuê trực tiếp.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {stats.pending > 0 && (
              <button
                onClick={() => setSelectedStatus('PENDING')}
                className="inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-400/20 transition hover:bg-amber-300 active:scale-95"
              >
                <Clock className="h-4 w-4" />
                Xử lý {stats.pending} hồ sơ chờ duyệt
              </button>
            )}
          </div>
        </div>

        {/* Decorative background glow */}
        <div className="absolute -right-20 -bottom-20 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
      </section>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('services')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold transition ${
            activeTab === 'services'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          Quản lý gói dịch vụ
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('disputes')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold transition ${
            activeTab === 'disputes'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          Khiếu nại đơn dịch vụ
        </button>
      </div>

      {activeTab === 'disputes' ? (
        <BookingDisputesSection />
      ) : (
        <>
      {/* 2. KPI StatCards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Chờ kiểm duyệt"
          value={stats.pending}
          trend={stats.pending > 0 ? "warning" : "neutral"}
          trendValue={stats.pending > 0 ? "Cần xử lý" : "Đã duyệt hết"}
          icon={Clock}
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
          valueColor="text-amber-600"
        />
        <StatCard
          title="Đã duyệt & Đang mở bán"
          value={stats.active}
          trend="up"
          trendValue="Sẵn sàng"
          icon={CheckCircle2}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
          valueColor="text-emerald-600"
        />
        <StatCard
          title="Yêu cầu bổ sung / Từ chối"
          value={stats.revision + stats.rejected}
          trend={stats.revision + stats.rejected > 0 ? "down" : "neutral"}
          trendValue={stats.revision + stats.rejected > 0 ? "Cần xử lý" : "An toàn"}
          icon={AlertTriangle}
          iconBg="bg-rose-50"
          iconColor="text-rose-600"
          valueColor="text-rose-600"
        />
        <StatCard
          title="Tổng dịch vụ trên Sàn"
          value={stats.total}
          trend="neutral"
          trendValue="Hoạt động"
          icon={Layers}
          iconBg="bg-indigo-50"
          iconColor="text-indigo-600"
          valueColor="text-indigo-600"
        />
      </div>

      {/* 3. Filter & Search Toolbar */}
      <div className="rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-sm space-y-4">
        {/* Status Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
          <button
            onClick={() => setSelectedStatus('ALL')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              selectedStatus === 'ALL'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Tất cả ({stats.total})
          </button>
          <button
            onClick={() => setSelectedStatus('PENDING')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              selectedStatus === 'PENDING'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            <Clock className="h-4 w-4" />
            Chờ duyệt ({stats.pending})
          </button>
          <button
            onClick={() => setSelectedStatus('ACTIVE')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              selectedStatus === 'ACTIVE'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            Đã duyệt & Hoạt động ({stats.active})
          </button>
          <button
            onClick={() => setSelectedStatus('REVISION')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              selectedStatus === 'REVISION'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100'
            }`}
          >
            <AlertCircle className="h-4 w-4" />
            Cần bổ sung ({stats.revision})
          </button>
          <button
            onClick={() => setSelectedStatus('PAUSED')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              selectedStatus === 'PAUSED'
                ? 'bg-slate-700 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Tạm ngưng ({stats.paused})
          </button>
          <button
            onClick={() => setSelectedStatus('REJECTED')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              selectedStatus === 'REJECTED'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            Từ chối ({stats.rejected})
          </button>
        </div>

        {/* Search, Category & Sorting */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          {/* Search box */}
          <div className="md:col-span-5 relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm theo tên dịch vụ, tên đối tác Vendor, từ khóa..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-indigo-500 focus:outline-none transition"
            />
          </div>

          {/* Category Dropdown */}
          <div className="md:col-span-4 relative">
            <Layers className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full pl-10 pr-8 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-indigo-500 focus:outline-none appearance-none transition cursor-pointer"
            >
              {SERVICE_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
          </div>

          {/* Sort By */}
          <div className="md:col-span-3 relative">
            <SlidersHorizontal className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full pl-10 pr-8 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-indigo-500 focus:outline-none appearance-none transition cursor-pointer"
            >
              <option value="pending_first">Ưu tiên chờ duyệt</option>
              <option value="price_desc">Giá cao đến thấp</option>
              <option value="price_asc">Giá thấp đến cao</option>
              <option value="rating">Đánh giá cao nhất</option>
            </select>
            <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
          </div>
        </div>

        {/* Bulk Action Bar if items selected */}
        {selectedServiceIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 border border-amber-200 rounded-2xl p-3.5 transition">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
              <CheckCircle2 className="h-4 w-4 text-amber-600" />
              Đã chọn {selectedServiceIds.length} dịch vụ đang chờ duyệt
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleBulkApprove}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow hover:bg-emerald-700 transition"
              >
                Duyệt tất cả đã chọn
              </button>
              <button
                onClick={() => setSelectedServiceIds([])}
                className="px-3 py-2 rounded-xl bg-white text-slate-600 text-xs font-semibold border border-slate-200 hover:bg-slate-100 transition"
              >
                Hủy chọn
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. Services Table / Cards List */}
      <div className="rounded-[28px] border border-slate-200/80 bg-white overflow-hidden shadow-sm">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Danh sách dịch vụ ({filteredServices.length})
            </h2>
            {selectedStatus === 'PENDING' && filteredServices.length > 0 && (
              <button
                onClick={handleToggleSelectAll}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 underline ml-2"
              >
                {selectedServiceIds.length === filteredServices.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả chờ duyệt'}
              </button>
            )}
          </div>
          <span className="text-xs text-slate-400">
            Cập nhật tự động theo thời gian thực
          </span>
        </div>

        {filteredServices.length === 0 ? (
          <div className="py-16 text-center">
            <div className="mx-auto w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
              <BriefcaseBusiness className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800">Không tìm thấy gói dịch vụ nào</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
              Thử điều chỉnh lại bộ lọc trạng thái, từ khóa tìm kiếm hoặc danh mục.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredServices.map((service) => {
              const statusMeta = SERVICE_STATUSES[service.status] || SERVICE_STATUSES.PENDING;
              const isSelected = selectedServiceIds.includes(service.id);

              return (
                <div
                  key={service.id}
                  className={`p-5 transition hover:bg-slate-50/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    service.status === 'PENDING' ? 'bg-amber-50/20' : ''
                  }`}
                >
                  {/* Left: Info & Image */}
                  <div className="flex items-start gap-4 flex-1">
                    {/* Checkbox for PENDING items */}
                    {service.status === 'PENDING' && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelectOne(service.id)}
                        className="mt-1.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                    )}

                    {/* Image */}
                    <div className="relative h-20 w-24 sm:h-24 sm:w-32 rounded-2xl overflow-hidden shrink-0 border border-slate-200">
                      <img
                        src={service.imageUrl}
                        alt={service.name}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-1 left-1 bg-black/60 backdrop-blur-md text-white text-[10px] px-1.5 py-0.5 rounded-md font-mono">
                        {service.id}
                      </span>
                    </div>

                    {/* Meta info */}
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                          {service.categoryName}
                        </span>

                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-xs font-bold border ${statusMeta.badge}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                          {statusMeta.label}
                        </span>

                        {service.rating && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {service.rating} ({service.reviewCount || 0}) đánh giá
                          </span>
                        )}
                      </div>

                      <h3
                        onClick={() => setDetailModalService(service)}
                        className="text-base font-bold text-slate-900 hover:text-indigo-600 cursor-pointer transition line-clamp-1"
                      >
                        {service.name}
                      </h3>

                      {/* Vendor details */}
                      <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700 flex items-center gap-1">
                          <Building2 className="h-3.5 w-3.5 text-slate-400" />
                          {service.vendorName}
                        </span>
                        <span className="flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {service.vendorPhone}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          Chuẩn bị: {service.leadTime}
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-slate-400" />
                          {service.capacity}
                        </span>
                      </div>

                      {/* Admin Note if Revision or Rejected */}
                      {service.revisionReason && (
                        <div className="mt-2 text-xs bg-orange-50 border border-orange-200 text-orange-800 p-2 rounded-xl flex items-start gap-1.5">
                          <AlertCircle className="h-4 w-4 shrink-0 text-orange-600 mt-0.5" />
                          <span><strong>Yêu cầu chỉnh sửa:</strong> {service.revisionReason}</span>
                        </div>
                      )}
                      {service.rejectionReason && (
                        <div className="mt-2 text-xs bg-rose-50 border border-rose-200 text-rose-800 p-2 rounded-xl flex items-start gap-1.5">
                          <XCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                          <span><strong>Lý do từ chối:</strong> {service.rejectionReason}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Price & Admin Action Buttons */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end justify-between gap-3 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                    <div className="text-left lg:text-right">
                      <div className="text-xs text-slate-400">Giá niêm yết</div>
                      <div className="text-lg font-black text-slate-900">
                        {formatVND(service.price)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        /{service.priceUnit} &bull; Cọc {service.depositRate}%
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* View details */}
                      <button
                        onClick={() => setDetailModalService(service)}
                        title="Xem chi tiết hồ sơ"
                        className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
                      >
                        <Eye className="h-4 w-4" />
                      </button>

                      {/* If PENDING: show Approve, Request Revision, Reject */}
                      {service.status === 'PENDING' && (
                        <>
                          <button
                            onClick={(e) => handleQuickApprove(service, e)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 shadow-sm transition active:scale-95"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Duyệt
                          </button>
                          <button
                            onClick={(e) => openActionModal(service, 'REVISION', e)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-orange-50 text-orange-700 border border-orange-200 text-xs font-semibold hover:bg-orange-100 transition"
                          >
                            Yêu cầu sửa
                          </button>
                          <button
                            onClick={(e) => openActionModal(service, 'REJECT', e)}
                            className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 transition"
                            title="Từ chối duyệt"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      )}

                      {/* If ACTIVE: allow pausing or reviewing */}
                      {service.status === 'ACTIVE' && (
                        <button
                          onClick={() => {
                            marketplaceService.toggleStatus(service.id);
                            toast.success(`Đã tạm dừng dịch vụ: ${service.name}`);
                            refreshServices();
                          }}
                          className="px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
                        >
                          Tạm ngừng
                        </button>
                      )}

                      {/* If PAUSED: allow reactivating */}
                      {service.status === 'PAUSED' && (
                        <button
                          onClick={() => {
                            marketplaceService.toggleStatus(service.id);
                            toast.success(`Đã kích hoạt lại: ${service.name}`);
                            refreshServices();
                          }}
                          className="px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition"
                        >
                          Kích hoạt lại
                        </button>
                      )}

                      {/* If REVISION or REJECTED: allow manual re-approval */}
                      {['REVISION', 'REJECTED'].includes(service.status) && (
                        <button
                          onClick={(e) => openActionModal(service, 'APPROVE', e)}
                          className="px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition"
                        >
                          Xem xét duyệt lại
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. Detail Modal */}
      {detailModalService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-3xl rounded-[32px] bg-white p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            {/* Close button */}
            <button
              onClick={() => setDetailModalService(null)}
              className="absolute right-5 top-5 p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Header info */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-md bg-indigo-50 text-indigo-700 text-xs font-bold">
                  {detailModalService.categoryName}
                </span>
                <span
                  className={`px-3 py-1 rounded-md text-xs font-bold border ${
                    SERVICE_STATUSES[detailModalService.status]?.badge
                  }`}
                >
                  {SERVICE_STATUSES[detailModalService.status]?.label}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  Mã: {detailModalService.id}
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                {detailModalService.name}
              </h2>

              {/* Cover Photo */}
              <div className="h-56 sm:h-72 w-full rounded-2xl overflow-hidden border border-slate-200 relative">
                <img
                  src={detailModalService.imageUrl}
                  alt={detailModalService.name}
                  className="h-full w-full object-cover"
                />
              </div>

              {/* Vendor Profile Card */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <img
                    src={detailModalService.vendorAvatar}
                    alt={detailModalService.vendorName}
                    className="h-12 w-12 rounded-full object-cover border border-slate-300"
                  />
                  <div>
                    <div className="flex items-center gap-1.5 font-bold text-slate-900">
                      {detailModalService.vendorName}
                      {detailModalService.vendorVerified && (
                        <ShieldCheck className="h-4 w-4 text-blue-600" />
                      )}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-3 mt-0.5">
                      <span>{detailModalService.vendorPhone}</span>
                      <span>&bull;</span>
                      <span>{detailModalService.vendorEmail}</span>
                    </div>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <div className="text-xs text-slate-400">Đơn giá niêm yết</div>
                  <div className="text-xl font-black text-indigo-600">
                    {formatVND(detailModalService.price)}
                  </div>
                  <div className="text-xs text-slate-500">
                    /{detailModalService.priceUnit} &bull; Cọc {detailModalService.depositRate}%
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Mô tả chi tiết gói dịch vụ
                </h4>
                <p className="text-sm text-slate-600 leading-relaxed bg-slate-50/50 p-4 rounded-2xl border border-slate-100">
                  {detailModalService.description}
                </p>
              </div>

              {/* Included items */}
              {detailModalService.includedItems && detailModalService.includedItems.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                    Các hạng mục bàn giao cam kết ({detailModalService.includedItems.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {detailModalService.includedItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 text-xs text-slate-700 bg-emerald-50/40 border border-emerald-100 p-2.5 rounded-xl"
                      >
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Cancellation policy */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Chính sách hủy và hoàn cọc
                </h4>
                <p className="text-xs text-slate-600 bg-amber-50/50 border border-amber-200 p-3 rounded-xl">
                  {detailModalService.cancellationPolicy}
                </p>
              </div>

              {/* Modal Actions */}
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
                <button
                  onClick={() => setDetailModalService(null)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-100 transition"
                >
                  Đóng
                </button>

                {detailModalService.status === 'PENDING' && (
                  <>
                    <button
                      onClick={() => openActionModal(detailModalService, 'REJECT')}
                      className="px-4 py-2.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-sm font-bold hover:bg-rose-100 transition"
                    >
                      Từ chối
                    </button>
                    <button
                      onClick={() => openActionModal(detailModalService, 'REVISION')}
                      className="px-4 py-2.5 rounded-xl bg-orange-50 text-orange-700 border border-orange-200 text-sm font-bold hover:bg-orange-100 transition"
                    >
                      Yêu cầu bổ sung
                    </button>
                    <button
                      onClick={() => openActionModal(detailModalService, 'APPROVE')}
                      className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 shadow-lg shadow-emerald-600/20 transition active:scale-95"
                    >
                      Phê duyệt lên Sàn
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. Action Modal (Approve, Revision, Reject with Notes) */}
      {actionModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-lg rounded-[28px] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                {actionModal.actionType === 'APPROVE' && (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    Phê duyệt gói dịch vụ
                  </>
                )}
                {actionModal.actionType === 'REVISION' && (
                  <>
                    <AlertTriangle className="h-5 w-5 text-orange-600" />
                    Yêu cầu Vendor bổ sung hồ sơ
                  </>
                )}
                {actionModal.actionType === 'REJECT' && (
                  <>
                    <XCircle className="h-5 w-5 text-rose-600" />
                    Từ chối phê duyệt dịch vụ
                  </>
                )}
              </h3>
              <button
                onClick={() => setActionModal({ isOpen: false, service: null, actionType: 'APPROVE', adminNote: '' })}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAction} className="mt-4 space-y-4">
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 text-xs space-y-1">
                <div className="text-slate-500">Dịch vụ:</div>
                <div className="font-bold text-slate-800 text-sm">{actionModal.service?.name}</div>
                <div className="text-slate-600">Đối tác: {actionModal.service?.vendorName}</div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  {actionModal.actionType === 'APPROVE'
                    ? 'Ghi chú kiểm duyệt (Tùy chọn)'
                    : 'Lý do / Hướng dẫn yêu cầu đối tác chỉnh sửa'}
                </label>
                <textarea
                  required={actionModal.actionType !== 'APPROVE'}
                  rows={4}
                  value={actionModal.adminNote}
                  onChange={(e) => setActionModal({ ...actionModal, adminNote: e.target.value })}
                  placeholder={
                    actionModal.actionType === 'APPROVE'
                      ? 'Nhập ghi chú hoặc lời dặn dò cho đối tác...'
                      : 'Nêu rõ lý do từ chối hoặc các giấy tờ/thông tin cần nhà cung cấp bổ sung...'
                  }
                  className="w-full p-3 text-sm rounded-none border border-slate-200 focus:outline-none focus:border-indigo-500 bg-slate-50 focus:bg-white transition"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActionModal({ isOpen: false, service: null, actionType: 'APPROVE', adminNote: '' })}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-100 transition"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2.5 rounded-xl text-white text-xs font-bold shadow-md transition active:scale-95 ${
                    actionModal.actionType === 'APPROVE'
                      ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                      : actionModal.actionType === 'REVISION'
                      ? 'bg-orange-600 hover:bg-orange-700 shadow-orange-600/20'
                      : 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
                  }`}
                >
                  {actionModal.actionType === 'APPROVE'
                    ? 'Xác nhận phê duyệt'
                    : actionModal.actionType === 'REVISION'
                    ? 'Gửi yêu cầu bổ sung'
                    : 'Xác nhận từ chối'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};

export default AdminServicesPage;
