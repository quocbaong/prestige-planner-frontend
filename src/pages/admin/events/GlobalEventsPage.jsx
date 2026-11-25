import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { adminEventService } from '@/services/admin/adminEventService';
import { eventService } from '@/services/events/eventService';
import StatCard from '@/components/ui/StatCard';
import ConfirmActionModal from '@/components/modals/ConfirmActionModal';
import {
  Calendar,
  Activity,
  Clock,
  AlertTriangle,
  Search,
  Filter,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Ban,
  ChevronLeft,
  ChevronsLeft,
  ChevronRight,
  ChevronsRight,
  ChevronDown,
  Sparkles,
  PieChart,
  User,
  Users,
  Settings
} from 'lucide-react';

const FilterDropdown = ({ label, value, onChange, options }) => (
  <div className="flex flex-col gap-1.5 flex-1 min-w-[180px]">
    <span className="text-xs font-bold text-slate-500">{label}</span>
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-slate-50 hover:bg-slate-100/70 border border-slate-200 rounded-lg py-3 px-4 text-sm font-semibold text-slate-700 appearance-none outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all cursor-pointer"
      >
        {options.map(opt => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
      <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
        <ChevronDown className="w-4 h-4 text-slate-400" />
      </div>
    </div>
  </div>
);

const getStatusInfo = (statusText) => {
  switch (statusText) {
    case 'Đang diễn ra':
      return {
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/60',
        dotClass: 'bg-emerald-500',
      };
    case 'Chờ phê duyệt':
      return {
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200/60',
        dotClass: 'bg-amber-500',
      };
    case 'Bị đình chỉ':
      return {
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200/60',
        dotClass: 'bg-rose-500',
      };
    case 'Sắp diễn ra':
      return {
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/60',
        dotClass: 'bg-indigo-500',
      };
    default:
      return {
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200/60',
        dotClass: 'bg-slate-400',
      };
  }
};

const GlobalEventsPage = () => {
  const [loading, setLoading] = useState(true);
  const [allEvents, setAllEvents] = useState([]);
  const [stats, setStats] = useState({
    totalEvents: 0,
    totalEventsTrend: "+12%",
    ongoingEvents: 0,
    pendingEvents: 0,
    reportedEvents: 0
  });

  const [categories, setCategories] = useState([
    { name: "Hội thảo", percent: 0, color: "bg-primary" },
    { name: "Âm nhạc", percent: 0, color: "bg-purple-500" },
    { name: "Thể thao", percent: 0, color: "bg-orange-500" },
    { name: "Khác", percent: 0, color: "bg-gray-300" }
  ]);

  // Filter States (Direct Live Filtering)
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Tất cả hạng mục");
  const [selectedOrganizerRole, setSelectedOrganizerRole] = useState("Tất cả cấp độ");
  const [selectedStatus, setSelectedStatus] = useState("Tất cả trạng thái");
  const [currentPage, setCurrentPage] = useState(1);

  // Selection states for bulk actions
  const [selectedIds, setSelectedIds] = useState([]);
  const [processingIds, setProcessingIds] = useState([]);
  const [actionError, setActionError] = useState('');
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    actionType: 'approve',
    eventId: null,
    eventName: '',
    isBulk: false,
    bulkIds: [],
    isLoading: false
  });

  const fetchEvents = useCallback(async () => {
    try {
      setLoading(true);
      const response = await adminEventService.list();
      const payload = response.data;
      const fetchedEvents = Array.isArray(payload) ? payload : payload?.events || [];
      const fetchedStats = Array.isArray(payload) ? null : payload?.stats;
      const fetchedCategories = Array.isArray(payload) ? null : payload?.categories;
      const mappedEvents = fetchedEvents.map((event) => {
        const hasEnded = event.endDate && Date.parse(event.endDate) <= Date.now();
        const hasStarted = event.startDate && Date.parse(event.startDate) <= Date.now();
        const isPublishedStatus = ['PUBLISHED', 'ON_SALE', 'ONGOING', 'SOLD_OUT'].includes(event.status);
        const isApprovedDraft = event.status === 'DRAFT' && event.isApproved;
        const isPending = Boolean(
          event.isPendingApproval ||
          event.pendingApproval ||
          event.status === 'PENDING_APPROVAL' ||
          event.status === 'PENDING' ||
          event.status?.name === 'PENDING_APPROVAL' ||
          event.status?.name === 'PENDING'
        );
        const statusText = isPending ? 'Chờ phê duyệt'
          : event.status === 'CANCELLED' || event.status === 'SUSPENDED' ? 'Bị đình chỉ'
            : event.status === 'COMPLETED' || hasEnded ? 'Đã hoàn tất'
              : (isPublishedStatus || isApprovedDraft) && hasStarted ? 'Đang diễn ra'
                : (isPublishedStatus || isApprovedDraft) ? 'Sắp diễn ra'
                  : event.status === 'DRAFT' ? 'Bản nháp'
                    : 'Đã hoàn tất';
        const joined = Number(event.currentAttendees || 0);
        const total = Number(event.maxAttendees || 0);
        const orgName = event.organizerName || event.organizer?.name || event.organizer?.organizationName || event.organizer?.fullName || event.organizationName || 'Prestige Events JSC';
        return {
          dbId: event.id,
          id: event.slug || event.id,
          name: event.title,
          category: event.category || 'Khác',
          image: eventService.getEventImageUrl(event) || 'https://images.unsplash.com/photo-1540575861501-7ad05823c9f5?auto=format&fit=crop&q=80&w=200',
          organizer: {
            name: orgName,
            role: event.organizerRole || 'Verified',
            avatar: event.organizer?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(orgName)}&background=6366f1&color=fff&size=128`
          },
          status: { text: statusText },
          joined: { current: joined, total, percent: total ? Math.round((joined / total) * 100) : 0 },
          date: event.startDate ? new Date(event.startDate).toLocaleDateString('vi-VN') : '--',
          time: event.startDate ? new Date(event.startDate).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '--',
        };
      });

      setAllEvents(mappedEvents);
      setStats((current) => ({
        ...current,
        totalEvents: mappedEvents.length,
        ongoingEvents: mappedEvents.filter(event => event.status.text === 'Đang diễn ra').length,
        pendingEvents: mappedEvents.filter(event => event.status.text === 'Chờ phê duyệt').length,
        reportedEvents: mappedEvents.filter(event => event.status.text === 'Bị đình chỉ').length
      }));
      if (fetchedStats) setStats(fetchedStats);

      if (fetchedCategories) {
        const colorMap = {
          "HỘI THẢO": "bg-primary",
          "Hội thảo": "bg-primary",
          "ÂM NHẠC": "bg-purple-500",
          "Âm nhạc": "bg-purple-500",
          "THỂ THAO": "bg-orange-500",
          "Thể thao": "bg-orange-500",
          "KHÁC": "bg-gray-300",
          "Khác": "bg-gray-300"
        };
        setCategories(fetchedCategories.map(cat => ({
          name: cat.name,
          percent: cat.percent,
          color: colorMap[cat.name] || "bg-gray-300"
        })));
      }
    } catch (error) {
      console.error('Lỗi khi tải danh sách sự kiện', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  // Live filter computation directly from inputs
  const filteredEvents = useMemo(() => {
    const search = searchQuery.trim().toLowerCase();
    return allEvents.filter((event) => {
      const matchesSearch = !search || `${event.name} ${event.id}`.toLowerCase().includes(search);
      const matchesCategory =
        selectedCategory === "Tất cả hạng mục" ||
        (event.category && (
          event.category.toLowerCase().includes(selectedCategory.toLowerCase()) ||
          selectedCategory.toLowerCase().includes(event.category.toLowerCase())
        ));
      const matchesRole =
        selectedOrganizerRole === "Tất cả cấp độ" ||
        event.organizer?.role === selectedOrganizerRole;
      const matchesStatus =
        selectedStatus === "Tất cả trạng thái" ||
        event.status.text === selectedStatus;
      return matchesSearch && matchesCategory && matchesRole && matchesStatus;
    });
  }, [allEvents, searchQuery, selectedCategory, selectedOrganizerRole, selectedStatus]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const events = useMemo(() => {
    return filteredEvents.slice((safeCurrentPage - 1) * pageSize, safeCurrentPage * pageSize);
  }, [filteredEvents, safeCurrentPage, pageSize]);

  const pagination = useMemo(() => ({
    currentPage: safeCurrentPage,
    pageSize,
    totalItems: filteredEvents.length,
    totalPages
  }), [safeCurrentPage, pageSize, filteredEvents.length, totalPages]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    selectedCategory !== "Tất cả hạng mục" ||
    selectedOrganizerRole !== "Tất cả cấp độ" ||
    selectedStatus !== "Tất cả trạng thái"
  );

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedCategory("Tất cả hạng mục");
    setSelectedOrganizerRole("Tất cả cấp độ");
    setSelectedStatus("Tất cả trạng thái");
    setCurrentPage(1);
  };

  const promptApprove = (row) => {
    setConfirmModal({
      isOpen: true,
      actionType: 'approve',
      eventId: row.dbId,
      eventName: row.name,
      isBulk: false,
      bulkIds: [],
      isLoading: false
    });
  };

  const promptSuspend = (row) => {
    setConfirmModal({
      isOpen: true,
      actionType: 'suspend',
      eventId: row.dbId,
      eventName: row.name,
      isBulk: false,
      bulkIds: [],
      isLoading: false
    });
  };

  const promptReject = (row) => {
    setConfirmModal({
      isOpen: true,
      actionType: 'reject',
      eventId: row.dbId,
      eventName: row.name,
      isBulk: false,
      bulkIds: [],
      isLoading: false
    });
  };

  const promptBulkApprove = () => {
    if (selectedIds.length === 0) return;
    const pendingIds = events
      .filter(event => selectedIds.includes(event.dbId) && event.status.text === 'Chờ phê duyệt')
      .map(event => event.dbId);
    if (pendingIds.length === 0) return;
    setConfirmModal({
      isOpen: true,
      actionType: 'approve',
      eventId: null,
      eventName: `${pendingIds.length} sự kiện đã chọn`,
      isBulk: true,
      bulkIds: pendingIds,
      isLoading: false
    });
  };

  const promptBulkSuspend = () => {
    if (selectedIds.length === 0) return;
    const actionableIds = events
      .filter(event => selectedIds.includes(event.dbId)
        && ['Chờ phê duyệt', 'Đang diễn ra', 'Sắp diễn ra'].includes(event.status.text))
      .map(event => event.dbId);
    if (actionableIds.length === 0) return;
    setConfirmModal({
      isOpen: true,
      actionType: 'suspend',
      eventId: null,
      eventName: `${actionableIds.length} sự kiện đã chọn`,
      isBulk: true,
      bulkIds: actionableIds,
      isLoading: false
    });
  };

  const handleConfirmAction = async () => {
    setConfirmModal(prev => ({ ...prev, isLoading: true }));
    setActionError('');
    try {
      if (confirmModal.isBulk) {
        if (confirmModal.actionType === 'approve') {
          await adminEventService.bulkApprove(confirmModal.bulkIds);
        } else if (confirmModal.actionType === 'suspend') {
          await adminEventService.bulkSuspend(confirmModal.bulkIds);
        }
        setSelectedIds([]);
      } else {
        if (confirmModal.actionType === 'approve') {
          await adminEventService.approve(confirmModal.eventId);
        } else if (confirmModal.actionType === 'suspend') {
          await adminEventService.suspend(confirmModal.eventId);
        } else if (confirmModal.actionType === 'reject') {
          await adminEventService.reject(confirmModal.eventId);
        }
      }
      setConfirmModal({
        isOpen: false,
        actionType: 'approve',
        eventId: null,
        eventName: '',
        isBulk: false,
        bulkIds: [],
        isLoading: false
      });
      await fetchEvents();
    } catch (error) {
      console.error('Lỗi khi thực hiện thao tác sự kiện', error);
      setActionError(error.apiError?.message || error.response?.data?.message || 'Có lỗi xảy ra khi thực hiện thao tác');
      setConfirmModal(prev => ({ ...prev, isLoading: false }));
    }
  };

  const handleToggleSelectAll = () => {
    if (selectedIds.length === events.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(events.map(e => e.dbId));
    }
  };

  const handleToggleSelectOne = (dbId) => {
    if (selectedIds.includes(dbId)) {
      setSelectedIds(selectedIds.filter(id => id !== dbId));
    } else {
      setSelectedIds([...selectedIds, dbId]);
    }
  };

  return (
    <div className="space-y-8 font-sans animate-in fade-in duration-500">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-[32px] border border-slate-200 bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-900 p-6 text-white shadow-xl sm:p-8">
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl lg:text-4xl">
              Quản lý Sự kiện Toàn cầu
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Giám sát, kiểm duyệt chất lượng nội dung và điều phối tất cả các hoạt động sự kiện trên toàn bộ nền tảng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {stats.pendingEvents > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedStatus('Chờ phê duyệt');
                  setSearchQuery('');
                  setSelectedCategory('Tất cả hạng mục');
                  setSelectedOrganizerRole('Tất cả cấp độ');
                  setCurrentPage(1);
                  const el = document.getElementById('events-table-section');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-400/20 transition hover:bg-amber-300 active:scale-95 cursor-pointer animate-pulse"
              >
                <Clock className="h-4 w-4" />
                <span>Xử lý {stats.pendingEvents} sự kiện chờ duyệt</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSelectedStatus('Chờ phê duyệt');
                  setSearchQuery('');
                  setSelectedCategory('Tất cả hạng mục');
                  setSelectedOrganizerRole('Tất cả cấp độ');
                  setCurrentPage(1);
                  const el = document.getElementById('events-table-section');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-2 rounded-2xl bg-white/10 backdrop-blur-md px-5 py-3 text-sm font-semibold text-slate-200 border border-white/15 hover:bg-white/15 transition cursor-pointer"
                title="Bấm để lọc sự kiện chờ phê duyệt"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>0 sự kiện chờ duyệt</span>
              </button>
            )}
          </div>
        </div>

        {/* Decorative background glow */}
        <div className="absolute -right-20 -bottom-20 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
      </section>

      {/* Core KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
        <StatCard
          title="Tổng sự kiện"
          value={stats.totalEvents.toLocaleString()}
          trend="up"
          trendValue={stats.totalEventsTrend || "+12%"}
          icon={Calendar}
          iconBg="bg-indigo-50"
          iconColor="text-indigo-600"
        />
        <StatCard
          title="Đang diễn ra"
          value={stats.ongoingEvents.toLocaleString()}
          trend={stats.ongoingEvents > 0 ? "up" : "neutral"}
          trendValue={stats.ongoingEvents > 0 ? `+${stats.ongoingEvents}` : "Hoạt động"}
          icon={Activity}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
        />
        <div
          onClick={() => {
            setSelectedStatus("Chờ phê duyệt");
            setSearchQuery("");
            setSelectedCategory("Tất cả hạng mục");
            setSelectedOrganizerRole("Tất cả cấp độ");
            setCurrentPage(1);
            const el = document.getElementById('events-table-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
          className="cursor-pointer transition-transform hover:scale-[1.02] active:scale-[0.99]"
          title="Bấm để lọc sự kiện chờ phê duyệt"
        >
          <StatCard
            title="Chờ phê duyệt"
            value={stats.pendingEvents.toLocaleString()}
            trend={stats.pendingEvents > 0 ? "warning" : "neutral"}
            trendValue={stats.pendingEvents > 0 ? `${stats.pendingEvents} sự kiện` : "0 sự kiện"}
            icon={Clock}
            iconBg="bg-amber-50"
            iconColor="text-amber-600"
          />
        </div>
        <StatCard
          title="Bị báo cáo / Đình chỉ"
          value={stats.reportedEvents.toLocaleString()}
          trend={stats.reportedEvents > 0 ? "down" : "neutral"}
          trendValue={stats.reportedEvents > 0 ? "Cần xử lý" : "An toàn"}
          icon={AlertTriangle}
          iconBg="bg-rose-50"
          iconColor="text-rose-600"
        />
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white p-6 rounded-[28px] border border-slate-200/80 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-slate-500">Tìm kiếm sự kiện</span>
            <div className="relative">
              <input
                type="text"
                placeholder="Nhập tên, mô tả hoặc ID..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full bg-slate-50 hover:bg-slate-100/70 border border-slate-200 rounded-lg py-2.5 pl-11 pr-9 text-sm font-semibold text-slate-800 placeholder:text-slate-400 outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 transition"
                  title="Xóa tìm kiếm"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <FilterDropdown
            label="Hạng mục"
            value={selectedCategory}
            onChange={(val) => {
              setSelectedCategory(val);
              setCurrentPage(1);
            }}
            options={["Tất cả hạng mục", "Hội thảo", "Âm nhạc", "Thể thao", "Khác"]}
          />
          <FilterDropdown
            label="Cấp độ tổ chức"
            value={selectedOrganizerRole}
            onChange={(val) => {
              setSelectedOrganizerRole(val);
              setCurrentPage(1);
            }}
            options={["Tất cả cấp độ", "Platinum", "Verified", "Standard"]}
          />
          <FilterDropdown
            label="Trạng thái kiểm duyệt"
            value={selectedStatus}
            onChange={(val) => {
              setSelectedStatus(val);
              setCurrentPage(1);
            }}
            options={["Tất cả trạng thái", "Sắp diễn ra", "Đang diễn ra", "Đã hoàn tất", "Chờ phê duyệt", "Bị đình chỉ"]}
          />
        </div>
      </div>

      {actionError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 animate-in fade-in">
          {actionError}
        </div>
      )}

      {/* Main Table Content */}
      <div id="events-table-section" className="bg-white rounded-[28px] border border-slate-200/80 shadow-sm overflow-hidden scroll-mt-6">
        {/* Table Toolbar */}
        <div className="px-6 py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h3 className="text-base font-bold text-slate-900">Danh sách sự kiện</h3>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200/60">
              Đã chọn <strong className="text-primary ml-1">{selectedIds.length}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              disabled={selectedIds.length === 0}
              onClick={promptBulkApprove}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition-all ${
                selectedIds.length > 0
                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200/60 cursor-pointer shadow-sm'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-transparent'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              Phê duyệt hàng loạt
            </button>
            <button
              disabled={selectedIds.length === 0}
              onClick={promptBulkSuspend}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition-all ${
                selectedIds.length > 0
                  ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200/60 cursor-pointer shadow-sm'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-transparent'
              }`}
            >
              <Ban className="w-4 h-4" />
              Từ chối/đình chỉ
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="w-full">
          {loading ? (
            <div className="py-24 flex flex-col items-center justify-center gap-3">
              <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Đang tải danh sách sự kiện...</p>
            </div>
          ) : events.length === 0 ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-center px-4">
              <div className="w-16 h-16 rounded-full bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-400 mb-1">
                <Calendar className="w-8 h-8 text-slate-400" />
              </div>
              <p className="text-base font-bold text-slate-800">Không tìm thấy sự kiện nào</p>
              <p className="text-xs font-medium text-slate-400 max-w-sm">
                {hasActiveFilters
                  ? "Không có sự kiện nào phù hợp với bộ lọc hiện tại. Hãy thử đặt lại để xem tất cả."
                  : "Hệ thống chưa ghi nhận sự kiện nào trên nền tảng."}
              </p>
              {hasActiveFilters && (
                <button
                  onClick={handleResetFilters}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Xóa bộ lọc
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-left border-collapse table-fixed">
              <thead className="bg-slate-50/80 border-y border-slate-200 select-none">
                <tr className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="w-[4%] px-2 py-3.5 text-center">
                    <input
                      type="checkbox"
                      className="rounded-md accent-primary w-4 h-4 cursor-pointer transition-all"
                      checked={events.length > 0 && selectedIds.length === events.length}
                      onChange={handleToggleSelectAll}
                    />
                  </th>
                  <th className="w-[30%] px-3 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-slate-500">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Sự kiện & ID</span>
                    </div>
                  </th>
                  <th className="w-[18%] px-3 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-slate-500">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Người tổ chức</span>
                    </div>
                  </th>
                  <th className="w-[14%] px-2 py-3.5 whitespace-nowrap text-center">
                    <div className="flex items-center justify-center gap-1.5 text-slate-500">
                      <Activity className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Trạng thái</span>
                    </div>
                  </th>
                  <th className="w-[12%] px-2 py-3.5 whitespace-nowrap text-center">
                    <div className="flex items-center justify-center gap-1.5 text-slate-500">
                      <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Tham gia</span>
                    </div>
                  </th>
                  <th className="w-[12%] px-2 py-3.5 whitespace-nowrap text-center">
                    <div className="flex items-center justify-center gap-1.5 text-slate-500">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Thời gian</span>
                    </div>
                  </th>
                  <th className="w-[10%] px-2 py-3.5 whitespace-nowrap text-center">
                    <div className="flex items-center justify-center gap-1.5 text-slate-500">
                      <Settings className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Thao tác</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {events.map((row) => {
                  const statusInfo = getStatusInfo(row.status.text);
                  return (
                    <tr key={row.dbId} className="hover:bg-slate-50/70 transition-colors group">
                      <td className="px-2 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="rounded-md accent-primary w-4 h-4 cursor-pointer"
                          checked={selectedIds.includes(row.dbId)}
                          onChange={() => handleToggleSelectOne(row.dbId)}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={row.image}
                            alt={row.name}
                            className="w-10 h-10 rounded-xl object-cover shadow-xs border border-slate-200/80 shrink-0 group-hover:scale-105 transition-transform"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-slate-900 text-sm font-bold truncate group-hover:text-primary transition-colors" title={row.name}>
                              {row.name}
                            </p>
                            <p className="text-[11px] text-slate-400 font-semibold font-mono mt-0.5 truncate" title={`#${row.id}`}>
                              #{row.id}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={row.organizer.avatar}
                            alt={row.organizer.name}
                            className="w-7 h-7 rounded-full border border-slate-200 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-800 truncate" title={row.organizer.name}>{row.organizer.name}</p>
                            <span className={`inline-block text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md border border-slate-200/70 mt-0.5 ${
                              row.organizer.role === 'Platinum' ? 'bg-indigo-50 text-indigo-700' :
                              row.organizer.role === 'Verified' ? 'bg-emerald-50 text-emerald-700' :
                              'bg-slate-100 text-slate-600'
                            }`}>
                              {row.organizer.role}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-3 text-center whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${statusInfo.badgeClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotClass} animate-pulse`} />
                          {row.status.text}
                        </span>
                      </td>
                      <td className="px-2 py-3 text-center">
                        <div className="flex flex-col items-center gap-1 max-w-[90px] mx-auto">
                          <span className="text-xs font-bold text-slate-800 whitespace-nowrap">
                            {row.joined.current} <span className="text-slate-400 font-medium">/ {row.joined.total}</span>
                          </span>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-primary to-indigo-500 rounded-full transition-all duration-700"
                              style={{ width: `${row.joined.percent}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-3 text-center whitespace-nowrap">
                        <p className="text-xs font-bold text-slate-800">{row.date}</p>
                        <p className="text-[11px] text-slate-400 font-medium mt-0.5">{row.time}</p>
                      </td>
                      <td className="px-2 py-3 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1">
                          {row.status.text === 'Chờ phê duyệt' && (
                            <>
                              <button
                                disabled={processingIds.includes(row.dbId)}
                                onClick={() => promptApprove(row)}
                                className="w-7 h-7 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition flex items-center justify-center cursor-pointer disabled:opacity-50"
                                title="Phê duyệt sự kiện"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                disabled={processingIds.includes(row.dbId)}
                                onClick={() => promptReject(row)}
                                className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition flex items-center justify-center cursor-pointer disabled:opacity-50"
                                title="Từ chối sự kiện"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {['Đang diễn ra', 'Sắp diễn ra'].includes(row.status.text) && (
                            <button
                              disabled={processingIds.includes(row.dbId)}
                              onClick={() => promptSuspend(row)}
                              className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition flex items-center justify-center cursor-pointer disabled:opacity-50"
                              title="Đình chỉ sự kiện"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {!['Chờ phê duyệt', 'Đang diễn ra', 'Sắp diễn ra'].includes(row.status.text) && (
                            <span className="text-xs text-slate-300 font-bold">--</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {!loading && events.length > 0 && (
          <div className="px-6 py-4 bg-slate-50/75 border-t border-slate-100 flex flex-col sm:flex-row justify-between items-center gap-3">
            <p className="text-xs font-semibold text-slate-500">
              Hiển thị <span className="font-bold text-slate-900">
                {((pagination.currentPage - 1) * pagination.pageSize) + 1} - {Math.min(pagination.currentPage * pagination.pageSize, pagination.totalItems)}
              </span> trong số <span className="font-bold text-slate-900">{pagination.totalItems.toLocaleString()}</span> sự kiện
            </p>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage(1)}
                disabled={pagination.currentPage === 1}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-white disabled:text-slate-300 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={pagination.currentPage === 1}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-white disabled:text-slate-300 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1 mx-1">
                {Array.from({ length: pagination.totalPages }, (_, i) => i + 1)
                  .filter(p => Math.abs(p - pagination.currentPage) <= 2 || p === 1 || p === pagination.totalPages)
                  .map((p, idx, arr) => {
                    const showEllipsis = idx > 0 && p - arr[idx - 1] > 1;
                    return (
                      <React.Fragment key={p}>
                        {showEllipsis && <span className="px-2 text-slate-400 text-xs">...</span>}
                        <button
                          onClick={() => setCurrentPage(p)}
                          className={`w-8 h-8 rounded-xl font-bold text-xs transition cursor-pointer ${
                            pagination.currentPage === p
                              ? 'bg-primary text-white shadow-sm'
                              : 'hover:bg-white text-slate-600'
                          }`}
                        >
                          {p}
                        </button>
                      </React.Fragment>
                    );
                  })}
              </div>

              <button
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, pagination.totalPages))}
                disabled={pagination.currentPage === pagination.totalPages}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-white disabled:text-slate-300 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setCurrentPage(pagination.totalPages)}
                disabled={pagination.currentPage === pagination.totalPages}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-white disabled:text-slate-300 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Area - Pending Approval Queue & Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pb-8">
        {/* Pending Approval Filter Banner */}
        <div className="lg:col-span-2 relative overflow-hidden bg-gradient-to-br from-primary via-indigo-600 to-purple-600 rounded-[28px] p-8 sm:p-10 flex flex-col justify-between text-white shadow-xl shadow-primary/10 min-h-[280px]">
          <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-white/10 rounded-full blur-[80px] -translate-y-1/2 translate-x-1/3 pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-blue-400/20 rounded-full blur-[60px] translate-y-1/3 -translate-x-1/4 pointer-events-none" />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-md mb-6">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Bộ lọc kiểm duyệt thủ công</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight mb-3 leading-tight">
              Rà soát & kiểm duyệt sự kiện chờ duyệt
            </h2>
            <p className="text-white/85 text-sm sm:text-base font-normal leading-relaxed max-w-xl mb-6">
              Lọc nhanh danh sách các sự kiện đang ở trạng thái chờ phê duyệt để quản trị viên kiểm tra nội dung, đảm bảo tuân thủ tiêu chuẩn trước khi công khai trên sàn.
            </p>
          </div>

          <div className="relative z-10">
            <button
              onClick={() => {
                setSelectedStatus("Chờ phê duyệt");
                setSearchQuery("");
                setSelectedCategory("Tất cả hạng mục");
                setSelectedOrganizerRole("Tất cả cấp độ");
                setCurrentPage(1);
                const el = document.getElementById('events-table-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2 bg-white text-primary px-6 py-3 rounded-2xl font-bold text-xs shadow-md hover:shadow-lg hover:-translate-y-0.5 transition cursor-pointer active:scale-95"
            >
              <span>Kiểm tra sự kiện chờ duyệt</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Distribution Card */}
        <div className="bg-white p-7 rounded-[28px] border border-slate-200/80 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 tracking-tight">Phân bố hạng mục</h3>
                <p className="text-xs text-slate-400 font-medium mt-0.5">Tỷ trọng các thể loại sự kiện</p>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 text-slate-400 border border-slate-100">
                <PieChart className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-5">
              {categories.map((cat) => (
                <div key={cat.name} className="space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-600">{cat.name}</span>
                    <span className="font-extrabold text-slate-900">{cat.percent}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${cat.color} rounded-full transition-all duration-700 shadow-xs`}
                      style={{ width: `${cat.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      <ConfirmActionModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        onConfirm={handleConfirmAction}
        actionType={confirmModal.actionType}
        eventName={confirmModal.eventName}
        message={
          confirmModal.actionType === 'approve'
            ? `Bạn có chắc chắn muốn phê duyệt sự kiện [${confirmModal.eventName}] không?`
            : confirmModal.actionType === 'suspend'
            ? `Bạn có chắc chắn muốn đình chỉ sự kiện [${confirmModal.eventName}] không?`
            : `Bạn có chắc chắn muốn từ chối sự kiện [${confirmModal.eventName}] không?`
        }
        isLoading={confirmModal.isLoading}
      />
    </div>
  );
};

export default GlobalEventsPage;
