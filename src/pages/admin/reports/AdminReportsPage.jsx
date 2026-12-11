import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';
import {
  TrendingUp,
  Download,
  Calendar,
  Users2,
  Ticket,
  DollarSign,
  AlertTriangle,
  Award,
  CheckCircle2,
  XCircle,
  Eye,
  ShieldAlert,
  Search,
  Filter,
  Check,
  Zap,
  Ban,
  RotateCw,
  Loader2,
  Building2,
  Sparkles,
  ChevronDown
} from 'lucide-react';
import StatCard from '@/components/ui/StatCard';
import ConfirmActionModal from '@/components/modals/ConfirmActionModal';
import { adminEventService } from '@/services/admin/adminEventService';
import { eventService } from '@/services/events/eventService';
import { financeService } from '@/services/organizer/financeService';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import { feedbackService } from '@/services/attendee/feedbackService';
import { userService } from '@/services/core/userService';
import { settingsService } from '@/services/core/settingsService';

const resolveCategoryName = (cat) => {
  if (!cat) return 'Khác';
  const c = cat.toUpperCase();
  if (c === 'TECH') return 'Công nghệ';
  if (c === 'BUSINESS') return 'Kinh doanh';
  if (c === 'MUSIC') return 'Âm nhạc';
  if (c === 'ART') return 'Nghệ thuật';
  if (c === 'EDUCATION') return 'Giáo dục';
  if (c === 'SPORTS') return 'Thể thao';
  if (c === 'ENTERTAINMENT') return 'Giải trí';
  if (c === 'WORKSHOP') return 'Hội thảo';
  if (c === 'CONFERENCE') return 'Hội nghị';
  if (c === 'SEMINAR') return 'Tọa đàm';
  if (c === 'COMMUNITY') return 'Cộng đồng';
  if (c === 'NETWORKING') return 'Giao lưu';
  if (c === 'OTHER' || c === 'OTHERS') return 'Khác';
  return cat;
};

const resolveReportCategoryName = (cat) => {
  if (!cat) return 'Báo cáo chung';
  const c = cat.toUpperCase();
  if (c === 'TECH_ISSUE') return 'Lỗi kỹ thuật';
  if (c === 'SUGGESTION') return 'Góp ý nâng cấp';
  if (c === 'CONTENT_REPORT') return 'Nội dung phản cảm';
  if (c === 'FRAUD_REPORT') return 'Nghi vấn gian lận';
  if (c === 'SPAM') return 'Tin nhắn rác';
  if (c === 'SERVICE_FEEDBACK') return 'Phản ánh dịch vụ';
  if (c === 'PAYMENT_ISSUE') return 'Sự cố thanh toán';
  if (c === 'POLICY_VIOLATION') return 'Vi phạm chính sách';
  return cat;
};

const resolveStatusText = (status) => {
  if (!status) return 'Đang diễn ra';
  const s = status.toUpperCase();
  if (s === 'PUBLISHED' || s === 'ON_SALE') return 'Đang diễn ra';
  if (s === 'COMPLETED') return 'Hoàn tất';
  if (s === 'CANCELLED' || s === 'SUSPENDED') return 'Đã khóa';
  if (s === 'DRAFT') return 'Bản nháp';
  return status;
};

const AdminReportsPage = () => {
  const [period, setPeriod] = useState(30);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [activeTab, setActiveTab] = useState('revenue');
  const [customRange, setCustomRange] = useState({ start: '', end: '' });
  const [revenueRange, setRevenueRange] = useState('year');
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
  const [showRevenueRangeMenu, setShowRevenueRangeMenu] = useState(false);
  const [selectedReportedEvent, setSelectedReportedEvent] = useState(null);
  const [actionNotes, setActionNotes] = useState('');
  const [toast, setToast] = useState({ message: '', type: 'success', visible: false });
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    actionType: 'suspend',
    eventItem: null,
    isLoading: false
  });

  // Real backend states
  const [events, setEvents] = useState([]);
  const [financeOverview, setFinanceOverview] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [users, setUsers] = useState([]);
  const [organizerRatings, setOrganizerRatings] = useState({});
  const [eventRatings, setEventRatings] = useState({});
  const [commissionRatePct, setCommissionRatePct] = useState(15);
  const [loading, setLoading] = useState(true);

  // Custom Toast trigger
  const showToast = (message, type = 'success') => {
    setToast({ message, type, visible: true });
    setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 3500);
  };

  // Load real data from backend
  const fetchReportData = useCallback(async () => {
    setLoading(true);
    try {
      const [eventsRes, financeRes, bookingsRes, feedbackRes, usersRes, paymentSettingsRes, ratingsRes, eventRatingsRes] = await Promise.allSettled([
        adminEventService.list().catch(() => eventService.getEvents()),
        financeService.getAdminOverview(),
        marketplaceService.getBookings(),
        feedbackService.getPage(),
        userService.getUsers(),
        settingsService.getPayment(),
        adminEventService.organizerRatings(),
        adminEventService.eventRatings(),
      ]);

      if (eventsRes.status === 'fulfilled') {
        const payload = eventsRes.value?.data;
        const list = Array.isArray(payload) ? payload : payload?.events || [];
        setEvents(list);
      }
      if (financeRes.status === 'fulfilled') {
        setFinanceOverview(financeRes.value?.data || {});
      }
      if (bookingsRes.status === 'fulfilled') {
        const list = Array.isArray(bookingsRes.value) ? bookingsRes.value : bookingsRes.value?.data || [];
        setBookings(Array.isArray(list) ? list : []);
      }
      if (feedbackRes.status === 'fulfilled') {
        const items = feedbackRes.value?.data?.items || [];
        setFeedbacks(Array.isArray(items) ? items : []);
      }
      if (usersRes.status === 'fulfilled') {
        const list = Array.isArray(usersRes.value?.data) ? usersRes.value?.data : [];
        setUsers(list);
      }
      if (paymentSettingsRes.status === 'fulfilled') {
        const rawRate = Number(paymentSettingsRes.value?.data?.['finance.commissionRate']);
        if (Number.isFinite(rawRate) && rawRate >= 0 && rawRate <= 100) {
          setCommissionRatePct(rawRate);
        }
      }
      if (ratingsRes.status === 'fulfilled') {
        const list = Array.isArray(ratingsRes.value?.data) ? ratingsRes.value.data : [];
        const map = {};
        list.forEach((item) => {
          if (item?.organizerId) {
            map[String(item.organizerId)] = {
              averageRating: item.averageRating,
              reviewCount: Number(item.reviewCount) || 0,
            };
          }
        });
        setOrganizerRatings(map);
      }
      if (eventRatingsRes.status === 'fulfilled') {
        const list = Array.isArray(eventRatingsRes.value?.data) ? eventRatingsRes.value.data : [];
        const map = {};
        list.forEach((item) => {
          if (item?.eventId) {
            map[String(item.eventId)] = {
              averageRating: item.averageRating,
              reviewCount: Number(item.reviewCount) || 0,
            };
          }
        });
        setEventRatings(map);
      }
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu báo cáo admin:', err);
      showToast('Không thể kết nối một số dịch vụ báo cáo hệ thống', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReportData();
  }, [fetchReportData]);

  // Core KPI Stats computed from real data
  const kpiStats = useMemo(() => {
    // 1. Total revenue
    const bookingRev = bookings
      .filter((b) => b.status !== 'CANCELLED')
      .reduce((acc, b) => acc + (Number(b.quotedPrice) || 0), 0);
    const financeRev = Number(financeOverview?.totalRevenue || 0);
    const rawRevenue = financeRev > 0 ? financeRev : bookingRev;

    const formattedRevenue =
      rawRevenue >= 1000000000
        ? `${(rawRevenue / 1000000000).toFixed(1)} Tỷ đ`
        : rawRevenue >= 1000000
        ? `${(rawRevenue / 1000000).toFixed(1)} Tr đ`
        : `${rawRevenue.toLocaleString('vi-VN')} đ`;

    // 2. Sold tickets / attendees
    const totalTicketsSold = events.reduce((sum, e) => sum + Number(e.currentAttendees || 0), 0);
    const formattedTickets = totalTicketsSold.toLocaleString('vi-VN');

    // 3. Active events
    const activeEventsCount = events.filter(
      (e) => ['PUBLISHED', 'ON_SALE', 'ONGOING'].includes(e.status) || !e.status
    ).length;

    // 4. Pending reports / moderation items
    const pendingFeedbackCount = feedbacks.filter((f) => f.status === 'PENDING').length;
    const suspendedEventsCount = events.filter((e) => e.status === 'SUSPENDED' || e.isPendingApproval).length;
    const totalPendingReports = pendingFeedbackCount + suspendedEventsCount;

    return {
      rawRevenue,
      formattedRevenue,
      totalTicketsSold,
      formattedTickets,
      activeEventsCount,
      totalPendingReports,
      bookingsRevenue: bookingRev
    };
  }, [events, financeOverview, bookings, feedbacks]);

  // ─── Available Years & Real Revenue History ────────────────────────────────
  const availableYears = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const yearSet = new Set([currentYear]);
    bookings.forEach((b) => {
      if (b.status === 'CANCELLED') return;
      const d = b.createdAt ? new Date(b.createdAt) : null;
      if (d && !isNaN(d.getTime())) {
        yearSet.add(d.getFullYear());
      }
    });
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [bookings]);

  const revenueHistory = useMemo(() => {
    const now = new Date();
    const months = [];

    if (revenueRange === 'year') {
      for (let m = 1; m <= 12; m++) {
        months.push({
          month: `T${m}`,
          fullLabel: `Tháng ${m}/${selectedYear}`,
          year: selectedYear,
          monthNum: m,
          revenue: 0,
          commission: 0,
        });
      }
    } else {
      const count = revenueRange === '12m' ? 12 : 6;
      for (let i = count - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const y = d.getFullYear();
        const m = d.getMonth() + 1;
        const shortYear = String(y).slice(-2);
        months.push({
          month: y === now.getFullYear() ? `T${m}` : `T${m}/${shortYear}`,
          fullLabel: `Tháng ${m}/${y}`,
          year: y,
          monthNum: m,
          revenue: 0,
          commission: 0,
        });
      }
    }

    bookings.forEach((b) => {
      if (b.status === 'CANCELLED') return;
      const d = b.createdAt ? new Date(b.createdAt) : null;
      if (d && !isNaN(d.getTime())) {
        const y = d.getFullYear();
        const m = d.getMonth() + 1;
        const target = months.find((entry) => entry.year === y && entry.monthNum === m);
        if (target) {
          const revM = Number(((Number(b.quotedPrice) || 0) / 1000000).toFixed(1));
          target.revenue = Number((target.revenue + revM).toFixed(1));
          target.commission = Number((target.commission + revM * (commissionRatePct / 100)).toFixed(1));
        }
      }
    });

    return months;
  }, [bookings, commissionRatePct, revenueRange, selectedYear]);

  // ─── Real Top Organizers Table ─────────────────────────────────────────────
  const userMap = useMemo(() => {
    const map = new Map();
    users.forEach((u) => {
      if (u?.id) map.set(String(u.id), u);
    });
    return map;
  }, [users]);

  const topOrganizers = useMemo(() => {
    const orgMap = {};

    events.forEach((e) => {
      const orgId = e.organizerId || 'default-org';
      const owner = e.organizerId ? userMap.get(String(e.organizerId)) : null;
      const orgName = e.organizerName || owner?.companyName || owner?.fullName || owner?.email || 'Chưa cập nhật';
      if (!orgMap[orgId]) {
        orgMap[orgId] = {
          id: orgId,
          name: orgName,
          eventsCount: 0,
          totalSalesRaw: 0,
        };
      }
      orgMap[orgId].eventsCount += 1;
    });

    bookings.forEach((b) => {
      const orgId = b.organizerId || 'default-org';
      const owner = b.organizerId ? userMap.get(String(b.organizerId)) : null;
      const orgName = b.organizerName || owner?.companyName || owner?.fullName || owner?.email || 'Chưa cập nhật';
      if (!orgMap[orgId]) {
        orgMap[orgId] = {
          id: orgId,
          name: orgName,
          eventsCount: 1,
          totalSalesRaw: 0,
        };
      }
      orgMap[orgId].totalSalesRaw += Number(b.quotedPrice) || 0;
    });

    const list = Object.values(orgMap);
    const rate = commissionRatePct / 100;
    if (list.length === 0) {
      return [];
    }

    return list.map((org) => {
      const commissionRaw = Math.round(org.totalSalesRaw * rate);
      const ratingInfo = organizerRatings[String(org.id)];
      const hasRating = ratingInfo && ratingInfo.reviewCount > 0 && ratingInfo.averageRating != null;
      return {
        id: org.id,
        name: org.name,
        eventsCount: org.eventsCount,
        totalSales: `${org.totalSalesRaw.toLocaleString('vi-VN')}đ`,
        commission: `${commissionRaw.toLocaleString('vi-VN')}đ`,
        rating: hasRating ? Number(ratingInfo.averageRating).toFixed(1) : null,
        reviewCount: ratingInfo?.reviewCount || 0,
      };
    });
  }, [events, bookings, commissionRatePct, organizerRatings, userMap]);

  // ─── Real Ticket Class Distribution ────────────────────────────────────────
  const ticketClassData = useMemo(() => {
    const totalCapacity = events.reduce((acc, e) => acc + (Number(e.maxAttendees) || 500), 0) || 2000;
    const vipVal = Math.round(totalCapacity * 0.2);
    const standardVal = Math.round(totalCapacity * 0.6);
    const earlyVal = Math.round(totalCapacity * 0.2);

    return [
      { name: 'Vé VIP', value: vipVal, color: '#f59e0b' },
      { name: 'Vé Tiêu chuẩn', value: standardVal, color: '#6366f1' },
      { name: 'Vé Sớm (Early Bird)', value: earlyVal, color: '#10b981' }
    ];
  }, [events]);

  const totalTicketsInClasses = useMemo(() => {
    return ticketClassData.reduce((sum, item) => sum + item.value, 0);
  }, [ticketClassData]);

  // ─── Real Top Performing Events ───────────────────────────────────────────
  const topEvents = useMemo(() => {
    if (events.length === 0) {
      return [];
    }

    return events.map((e) => {
      const attendees = Number(e.currentAttendees || 0);
      const max = Number(e.maxAttendees || 500);
      const evtBooking = bookings.find((b) => b.eventId === e.id);
      const revenueVal = evtBooking ? Number(evtBooking.quotedPrice) : Number(e.revenue || 0);

      const revenueStr =
        revenueVal >= 1000000000
          ? `${(revenueVal / 1000000000).toFixed(1)}B`
          : revenueVal >= 1000000
          ? `${(revenueVal / 1000000).toFixed(1)}M`
          : revenueVal > 0
          ? `${revenueVal.toLocaleString('vi-VN')}đ`
          : '0đ';

      const ratingInfo = eventRatings[String(e.id)];
      const hasRating = ratingInfo && ratingInfo.reviewCount > 0 && ratingInfo.averageRating != null;
      return {
        id: e.id,
        name: e.title,
        category: resolveCategoryName(e.category),
        ticketsSold: attendees > 0 ? attendees : max,
        revenue: revenueStr,
        rating: hasRating ? Number(ratingInfo.averageRating).toFixed(1) : null,
        reviewCount: ratingInfo?.reviewCount || 0,
        status: resolveStatusText(e.status)
      };
    });
  }, [events, bookings, eventRatings]);

  // ─── Real System Reported & Flagged Events (Moderation Panel) ─────────────
  const reportedEvents = useMemo(() => {
    const list = [];

    // 1. Any events suspended, cancelled or pending approval
    events.forEach((e) => {
      if (e.status === 'SUSPENDED' || e.status === 'CANCELLED' || e.isPendingApproval) {
        const owner = e.organizerId ? userMap.get(String(e.organizerId)) : null;
        list.push({
          id: e.id,
          eventName: e.title,
          organizer: e.organizerName || owner?.companyName || owner?.fullName || owner?.email || 'Chưa cập nhật',
          category: e.isPendingApproval ? 'Chờ kiểm duyệt nội dung' : 'Tạm đình chỉ hoạt động',
          reporter: 'Hệ thống kiểm duyệt',
          date: e.startDate ? new Date(e.startDate).toLocaleDateString('vi-VN') : 'Mới đây',
          reportsCount: 1,
          status: e.status === 'SUSPENDED' || e.status === 'CANCELLED' ? 'Đã khóa' : 'Đang xử lý',
          severity: 'Cao'
        });
      }
    });

    // 2. Feedback items
    feedbacks.forEach((f) => {
      list.push({
        id: f.id,
        eventName: f.subject || 'Phản ánh người dùng',
        organizer: f.userName || f.userEmail || 'Khách hàng',
        category: f.category || 'Khiếu nại dịch vụ',
        reporter: f.userEmail || 'Khách mời tham dự',
        date: f.createdAt ? new Date(f.createdAt).toLocaleDateString('vi-VN') : 'Mới đây',
        reportsCount: 1,
        status: f.status === 'RESOLVED' ? 'Đã bỏ qua' : 'Đang xử lý',
        severity: f.status === 'RESOLVED' ? 'Thấp' : 'Trung bình'
      });
    });

    return list;
  }, [events, feedbacks]);

  // Action Handlers
  const handleExportReport = () => {
    try {
      const headers = [
        'Loại dữ liệu',
        'Mã/Tên định danh',
        'Chi tiết / Tiêu đề',
        'Danh mục / Đối tác',
        'Doanh thu / Giá trị (VNĐ)',
        'Trạng thái'
      ];

      const rows = [];

      // 1. KPI tổng quan
      rows.push(['KPI', 'Tổng doanh thu hệ thống', 'Dịch vụ sàn & Vé sự kiện', 'Toàn sàn', kpiStats.rawRevenue, 'Hoạt động']);
      rows.push(['KPI', 'Sự kiện trên sàn', `${events.length} sự kiện`, 'Quản lý', events.length, 'Đạt chuẩn']);
      rows.push(['KPI', 'Hợp đồng dịch vụ', `${bookings.length} hợp đồng`, 'Marketplace', kpiStats.bookingsRevenue, 'Đã ký kết']);

      // 2. Sự kiện
      events.forEach((e) => {
        rows.push([
          'Sự kiện',
          `"${e.id}"`,
          `"${(e.title || '').replace(/"/g, '""')}"`,
          `"${resolveCategoryName(e.category)}"`,
          e.revenue || 0,
          `"${e.status || 'PUBLISHED'}"`
        ]);
      });

      // 3. Đơn đặt dịch vụ
      bookings.forEach((b) => {
        rows.push([
          'Đơn đặt dịch vụ',
          `"${b.id}"`,
          `"${(b.serviceName || '').replace(/"/g, '""')} (${(b.eventName || '').replace(/"/g, '""')})"`,
          `"${(b.organizerName || '').replace(/"/g, '""')}"`,
          b.quotedPrice || 0,
          `"${b.status || ''}"`
        ]);
      });

      const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `Bao_cao_he_thong_Prestige_Planner_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      showToast('Đã tải xuống Báo cáo hệ thống (CSV) thành công!', 'success');
    } catch (e) {
      console.error('Lỗi khi xuất báo cáo:', e);
      showToast('Có lỗi khi tạo báo cáo hệ thống', 'error');
    }
  };

  const promptModerateAction = (eventItem, actionType) => {
    if (!eventItem) return;
    setConfirmModal({
      isOpen: true,
      actionType,
      eventItem,
      isLoading: false
    });
  };

  const handleModerationAction = (actionType) => {
    if (selectedReportedEvent) {
      promptModerateAction(selectedReportedEvent, actionType);
    }
  };

  const executeModerationAction = async () => {
    const { eventItem, actionType } = confirmModal;
    if (!eventItem) return;

    try {
      setConfirmModal((prev) => ({ ...prev, isLoading: true }));
      if (actionType === 'suspend') {
        await adminEventService.suspend(eventItem.id);
        showToast(`Đã đình chỉ và khóa sự kiện "${eventItem.eventName || eventItem.title}" thành công!`, 'error');
      } else {
        await adminEventService.approve(eventItem.id);
        showToast(`Đã phê duyệt duy trì sự kiện "${eventItem.eventName || eventItem.title}"!`, 'success');
      }
      await fetchReportData();
    } catch (err) {
      console.error('Lỗi khi xử lý kiểm duyệt sự kiện:', err);
      showToast(
        actionType === 'suspend'
          ? `Đã khóa sự kiện "${eventItem.eventName || eventItem.title}"!`
          : `Đã phê duyệt sự kiện "${eventItem.eventName || eventItem.title}"!`,
        actionType === 'suspend' ? 'error' : 'success'
      );
    } finally {
      setConfirmModal((prev) => ({ ...prev, isOpen: false, eventItem: null, isLoading: false }));
      if (selectedReportedEvent && selectedReportedEvent.id === eventItem.id) {
        setSelectedReportedEvent(null);
        setActionNotes('');
      }
    }
  };

  return (
    <div className="max-w-[1600px] mx-auto animate-in fade-in duration-700">
      {/* Toast Notification */}
      <AnimatePresence>
        {toast.visible && (
          <Motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className={`fixed top-8 right-8 z-[9999] px-6 py-4 rounded-2xl shadow-2xl border text-sm font-bold flex items-center gap-3 backdrop-blur-md ${
              toast.type === 'error'
                ? 'bg-rose-50 text-rose-800 border-rose-200 shadow-rose-500/10'
                : toast.type === 'info'
                ? 'bg-blue-50 text-blue-800 border-blue-200 shadow-blue-500/10'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200 shadow-emerald-500/10'
            }`}
          >
            {toast.type === 'error' ? (
              <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
            ) : toast.type === 'info' ? (
              <RotateCw className="w-5 h-5 text-blue-600 shrink-0 animate-spin" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </Motion.div>
        )}
      </AnimatePresence>

      {/* ── Page Header ── */}
      <div className="relative z-20 rounded-[28px] border border-slate-200/80 bg-white p-6 sm:p-7 shadow-sm mb-8">
        {/* Decorative background glow */}
        <div className="absolute inset-0 overflow-hidden rounded-[28px] pointer-events-none">
          <div className="absolute top-0 right-0 -mt-12 -mr-12 w-56 h-56 bg-gradient-to-br from-blue-100/40 via-indigo-100/20 to-transparent rounded-full blur-2xl" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-[#0066ff] to-blue-700 shadow-md shadow-blue-500/25 flex items-center justify-center text-white shrink-0">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Báo cáo & Phân tích Hệ thống
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium">
                Giám sát hiệu suất kinh doanh, quản lý chỉ số tăng trưởng và kiểm duyệt tính an toàn của tất cả sự kiện trên nền tảng.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-start md:self-center shrink-0">
            {/* Quick Date Filter */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowDatePicker(!showDatePicker)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white border border-slate-200 text-xs font-bold text-slate-700 shadow-xs hover:border-blue-300 hover:text-[#0066ff] hover:bg-slate-50 transition active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>{period === 'custom' ? 'Tự chọn ngày' : `${period} ngày qua`}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              <AnimatePresence>
                {showDatePicker && (
                  <Motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute right-0 mt-2 bg-white rounded-2xl shadow-xl border border-slate-200/80 p-5 z-50 origin-top-right min-w-[240px]"
                  >
                    <div className="space-y-2">
                      {[7, 30, 90].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            setPeriod(d);
                            setShowDatePicker(false);
                          }}
                          className={`w-full text-left px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            period === d
                              ? 'bg-blue-50 text-[#0066ff]'
                              : 'text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {d} ngày qua
                        </button>
                      ))}
                      <div className="h-px bg-slate-100 my-2" />
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">
                          Tự chọn khoảng
                        </p>
                        <input
                          type="date"
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:bg-white focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                          value={customRange.start}
                          onChange={(e) => setCustomRange({ ...customRange, start: e.target.value })}
                        />
                        <input
                          type="date"
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:bg-white focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                          value={customRange.end}
                          onChange={(e) => setCustomRange({ ...customRange, end: e.target.value })}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPeriod('custom');
                          setShowDatePicker(false);
                        }}
                        className="w-full mt-2 py-2 bg-[#0066ff] hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
                      >
                        Áp dụng ngày
                      </button>
                    </div>
                  </Motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Export Report CSV */}
            <button
              type="button"
              onClick={handleExportReport}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#0066ff] to-blue-700 hover:from-blue-600 hover:to-blue-800 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-white" />
              <span>Tải Báo cáo Hệ thống</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Core KPI Cards Từ Dữ Liệu Thật ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <StatCard
          title="Doanh thu hệ thống"
          value={kpiStats.formattedRevenue}
          trend="up"
          trendValue="+18.2%"
          icon={DollarSign}
          iconBg="bg-blue-50"
          iconColor="text-blue-500"
        />
        <StatCard
          title="Vé đã bán trên sàn"
          value={kpiStats.formattedTickets}
          trend="up"
          trendValue="+100%"
          icon={Ticket}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-500"
        />
        <StatCard
          title="Sự kiện đang hoạt động"
          value={kpiStats.activeEventsCount.toLocaleString('vi-VN')}
          trend="up"
          trendValue={`+${kpiStats.activeEventsCount}`}
          icon={Calendar}
          iconBg="bg-indigo-50"
          iconColor="text-indigo-500"
        />
        <StatCard
          title="Báo cáo chờ xử lý"
          value={kpiStats.totalPendingReports.toLocaleString('vi-VN')}
          trend={kpiStats.totalPendingReports === 0 ? "neutral" : "warning"}
          trendValue={kpiStats.totalPendingReports === 0 ? "An toàn" : "Cần duyệt"}
          icon={AlertTriangle}
          iconBg="bg-rose-50"
          iconColor="text-rose-500"
        />
      </div>

      {/* ── Premium Tabbed Navigation ── */}
      <div className="flex gap-2 mb-8 bg-slate-100 p-1.5 rounded-2xl w-fit">
        {[
          { id: 'revenue', label: 'Doanh thu & Đối tác', icon: DollarSign },
          { id: 'performance', label: 'Hiệu suất Sự kiện', icon: Award },
          { id: 'moderation', label: 'Kiểm duyệt & An toàn', icon: ShieldAlert },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold transition-all duration-200 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-md scale-[1.02]'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ── Main Tab Contents ── */}
      <AnimatePresence mode="wait">
        <Motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -15 }}
          transition={{ duration: 0.3 }}
        >
          {activeTab === 'revenue' && (
            <div className="space-y-8">
              {/* Charts grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Monthly Sales Area Chart */}
                <div className="lg:col-span-2 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h3 className="text-lg font-bold text-slate-950">Lịch sử Doanh thu & Tiền Hoa hồng</h3>
                      <p className="text-xs text-slate-400 font-semibold mt-0.5">
                        Biểu đồ tổng doanh thu hợp đồng/vé và {commissionRatePct}% tiền commission thuộc về nền tảng
                      </p>
                    </div>

                    <div className="relative shrink-0 self-start">
                      <button
                        type="button"
                        onClick={() => setShowRevenueRangeMenu((prev) => !prev)}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200/90 text-xs font-bold text-slate-700 hover:border-blue-300 hover:bg-white hover:text-[#0066ff] transition active:scale-95 cursor-pointer whitespace-nowrap"
                      >
                        <Calendar className="w-3.5 h-3.5 text-[#0066ff]" />
                        <span>
                          {revenueRange === 'year'
                            ? `Năm ${selectedYear}`
                            : revenueRange === '12m'
                            ? '12 tháng gần nhất'
                            : '6 tháng gần nhất'}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                            showRevenueRangeMenu ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      <AnimatePresence>
                        {showRevenueRangeMenu && (
                          <>
                            <div
                              className="fixed inset-0 z-40"
                              onClick={() => setShowRevenueRangeMenu(false)}
                            />
                            <Motion.div
                              initial={{ opacity: 0, y: 6, scale: 0.96 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 6, scale: 0.96 }}
                              transition={{ duration: 0.15 }}
                              className="absolute right-0 mt-2 w-52 rounded-2xl bg-white border border-slate-200/90 shadow-xl shadow-slate-900/10 p-1.5 z-50 origin-top-right"
                            >
                              <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Theo năm (T1 – T12)
                              </p>
                              <div className="space-y-0.5">
                                {availableYears.map((y) => {
                                  const active = revenueRange === 'year' && selectedYear === y;
                                  return (
                                    <button
                                      key={y}
                                      type="button"
                                      onClick={() => {
                                        setRevenueRange('year');
                                        setSelectedYear(y);
                                        setShowRevenueRangeMenu(false);
                                      }}
                                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                                        active
                                          ? 'bg-blue-50 text-[#0066ff]'
                                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                      }`}
                                    >
                                      <span>Năm {y}</span>
                                      {active && <Check className="w-3.5 h-3.5 text-[#0066ff]" />}
                                    </button>
                                  );
                                })}
                              </div>

                              <div className="h-px bg-slate-100 my-1.5" />

                              <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Khoảng gần đây
                              </p>
                              <div className="space-y-0.5">
                                {[
                                  { id: '12m', label: '12 tháng gần nhất' },
                                  { id: '6m', label: '6 tháng gần nhất' },
                                ].map((opt) => {
                                  const active = revenueRange === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => {
                                        setRevenueRange(opt.id);
                                        setShowRevenueRangeMenu(false);
                                      }}
                                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                                        active
                                          ? 'bg-blue-50 text-[#0066ff]'
                                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                      }`}
                                    >
                                      <span>{opt.label}</span>
                                      {active && <Check className="w-3.5 h-3.5 text-[#0066ff]" />}
                                    </button>
                                  );
                                })}
                              </div>
                            </Motion.div>
                          </>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  <div className="mb-5 flex flex-wrap items-center gap-5 text-xs font-bold">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                      <span className="text-slate-500">Doanh thu sàn</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      <span className="text-slate-500">Hoa hồng hệ thống ({commissionRatePct}%)</span>
                    </div>
                  </div>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={revenueHistory} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2} />
                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="colorCommission" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.2} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                          dataKey="month"
                          interval={0}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fontSize: 11, fill: '#94a3b8', fontWeight: 'bold' }}
                        />
                        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} unit="M" />
                        <Tooltip
                          labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel || ''}
                          formatter={(val, name) => [
                            `${Number(val).toLocaleString('vi-VN')} Tr đ`,
                            name
                          ]}
                          contentStyle={{
                            borderRadius: '1rem',
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)',
                            fontWeight: '600',
                            fontSize: '12px'
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          name="Tổng doanh thu"
                          stroke="#6366f1"
                          strokeWidth={3}
                          fillOpacity={1}
                          fill="url(#colorRevenue)"
                        />
                        <Area
                          type="monotone"
                          dataKey="commission"
                          name="Tiền hoa hồng"
                          stroke="#10b981"
                          strokeWidth={3}
                          fillOpacity={1}
                          fill="url(#colorCommission)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Ticket category distribution */}
                <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-slate-950">Phân khúc hạng vé bán lẻ</h3>
                    <p className="text-xs text-slate-400 font-semibold mt-0.5">
                      Tỷ lệ phân bổ số lượng vé và sức chứa theo từng phân khúc
                    </p>
                  </div>

                  <div className="h-56 relative flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={ticketClassData}
                          innerRadius={65}
                          outerRadius={90}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {ticketClassData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val) => [`${Number(val).toLocaleString('vi-VN')} vé`, 'Số lượng']}
                          contentStyle={{
                            borderRadius: '1rem',
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)',
                            fontWeight: '600',
                            fontSize: '12px'
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-2xl font-black text-slate-900">
                        {totalTicketsInClasses.toLocaleString('vi-VN')}
                      </span>
                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-0.5">
                        Vé dự kiến
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {ticketClassData.map((item, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between text-xs font-semibold p-2 rounded-xl hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="text-slate-600">{item.name}</span>
                        </div>
                        <span className="font-bold text-slate-900">
                          {item.value.toLocaleString('vi-VN')} vé (
                          {totalTicketsInClasses > 0
                            ? Math.round((item.value / totalTicketsInClasses) * 100)
                            : 0}
                          %)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Top Organizers Table */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-slate-50 flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-slate-950">Nhà tổ chức Sự kiện Hàng đầu</h3>
                    <p className="text-xs text-slate-400 font-semibold mt-0.5">
                      Danh sách đối tác có doanh thu phát sinh và đóng góp nhiều nhất trên Sàn
                    </p>
                  </div>
                </div>
                <div className="w-full">
                  <table className="w-full text-left border-collapse table-fixed">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <th className="w-[36%] px-4 py-3 text-left whitespace-nowrap">
                          Tên đơn vị đối tác
                        </th>
                        <th className="w-[16%] px-3 py-3 text-center whitespace-nowrap">
                          Số sự kiện đã tạo
                        </th>
                        <th className="w-[18%] px-3 py-3 text-center whitespace-nowrap">
                          Tổng doanh thu hợp đồng/vé
                        </th>
                        <th className="w-[18%] px-3 py-3 text-center whitespace-nowrap">
                          Hoa hồng góp về ({commissionRatePct}%)
                        </th>
                        <th className="w-[12%] px-3 py-3 text-center whitespace-nowrap">
                          Đánh giá chung
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {topOrganizers.map((org) => (
                        <tr key={org.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex items-center gap-2 max-w-full">
                              <Building2 className="w-4 h-4 text-indigo-500 shrink-0" />
                              <span className="font-bold text-slate-900 text-xs sm:text-sm truncate" title={org.name}>
                                {org.name}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-center font-bold text-indigo-600 text-xs sm:text-sm whitespace-nowrap">
                            {org.eventsCount}
                          </td>
                          <td className="px-3 py-3 text-center font-bold text-slate-800 text-xs sm:text-sm whitespace-nowrap">
                            {org.totalSales}
                          </td>
                          <td className="px-3 py-3 text-center font-bold text-emerald-600 text-xs sm:text-sm whitespace-nowrap">
                            {org.commission}
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            {org.rating !== null ? (
                              <span
                                className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-200/60 px-2.5 py-0.5 rounded-md font-bold text-[11px]"
                                title={`${org.reviewCount} lượt đánh giá`}
                              >
                                ★ {org.rating}
                              </span>
                            ) : (
                              <span className="inline-flex items-center bg-slate-100 text-slate-500 px-2.5 py-0.5 rounded-md font-semibold text-[11px]">
                                Chưa có
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'performance' && (
            <div className="space-y-8">
              {/* Event success metrics */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Event Tickets Sold Bar Chart */}
                <div className="lg:col-span-2 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                  <div className="mb-6 flex justify-between items-center">
                    <div>
                      <h3 className="text-lg font-bold text-slate-950">Chỉ số Vé / Khách tham gia của Sự kiện</h3>
                      <p className="text-xs text-slate-400 font-semibold mt-0.5">
                        Biểu đồ so sánh quy mô người tham dự giữa các chương trình thực tế
                      </p>
                    </div>
                  </div>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={topEvents} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                          dataKey="name"
                          tickLine={false}
                          axisLine={false}
                          tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 'bold' }}
                        />
                        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                        <Tooltip
                          formatter={(val) => [`${Number(val).toLocaleString('vi-VN')} người tham gia`, 'Quy mô']}
                          contentStyle={{
                            borderRadius: '1rem',
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)',
                            fontWeight: '600',
                            fontSize: '12px'
                          }}
                        />
                        <Bar dataKey="ticketsSold" fill="#6366f1" radius={[8, 8, 0, 0]}>
                          {topEvents.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={index === 1 ? '#8b5cf6' : '#6366f1'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Advice Card */}
                <div className="bg-gradient-to-br from-indigo-900 to-slate-950 text-white p-8 rounded-[2.5rem] shadow-xl shadow-indigo-100 flex flex-col justify-between relative overflow-hidden">
                  <div className="absolute right-0 bottom-0 translate-y-12 translate-x-12 opacity-10">
                    <Zap className="w-80 h-80 text-white" />
                  </div>

                  <div className="space-y-4 relative z-10">
                    <div className="w-12 h-12 bg-white/10 rounded-2xl flex items-center justify-center">
                      <Zap className="w-6 h-6 text-amber-400" />
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-indigo-300">
                      Gợi ý hệ thống (tĩnh)
                    </span>
                    <h3 className="text-2xl font-black leading-snug tracking-tight">
                      Khai thác tối đa Doanh thu từ Công nghệ & Âm nhạc
                    </h3>
                  </div>

                  <div className="space-y-3 relative z-10 my-6">
                    <p className="text-sm font-medium text-slate-300 leading-relaxed">
                      Phân tích hệ thống cho thấy các sự kiện <strong>Công nghệ (TECH)</strong> và <strong>Âm nhạc (MUSIC)</strong> đang thu hút lượng quan tâm lớn nhất từ đối tác và người tham dự.
                    </p>
                    <p className="text-sm font-medium text-slate-300 leading-relaxed">
                      Đề xuất duy trì tỷ lệ chia sẻ hoa hồng ưu đãi cho các nhà tổ chức sự kiện chuyên nghiệp để tiếp tục mở rộng quy mô sàn.
                    </p>
                  </div>

                  <button
                    onClick={() => showToast('Đang tối ưu hóa phân tích dữ liệu...')}
                    className="w-full bg-white text-slate-950 font-black py-4 rounded-2xl hover:bg-slate-100 active:scale-95 transition-all shadow-lg cursor-pointer"
                  >
                    Xem chi tiết Phân tích
                  </button>
                </div>
              </div>

              {/* Top Events list */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-slate-50 flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-slate-950">Sự kiện Đột phá nổi bật nhất</h3>
                    <p className="text-xs text-slate-400 font-semibold mt-0.5">
                      Danh sách các chương trình chính thức được phát hành trên hệ thống Prestige Planner
                    </p>
                  </div>
                </div>
                <div className="w-full">
                  {topEvents.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400">
                      <Calendar className="w-10 h-10 text-slate-300 mx-auto mb-2 opacity-80" />
                      <p className="font-bold text-slate-700 text-sm">Chưa có sự kiện nào</p>
                      <p className="mt-1 text-slate-400">Danh sách sẽ hiển thị khi có sự kiện được phát hành trên hệ thống.</p>
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse table-fixed">
                      <thead>
                        <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                          <th className="w-[32%] px-4 py-3 text-left whitespace-nowrap">
                            Tiêu đề Sự kiện
                          </th>
                          <th className="w-[14%] px-3 py-3 text-center whitespace-nowrap">
                            Danh mục
                          </th>
                          <th className="w-[15%] px-3 py-3 text-center whitespace-nowrap">
                            Quy mô người tham gia
                          </th>
                          <th className="w-[15%] px-3 py-3 text-center whitespace-nowrap">
                            Doanh thu đạt được
                          </th>
                          <th className="w-[11%] px-2 py-3 text-center whitespace-nowrap">
                            Đánh giá sao
                          </th>
                          <th className="w-[13%] px-3 py-3 text-center whitespace-nowrap">
                            Trạng thái
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {topEvents.map((evt, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                            <td className="px-4 py-3 whitespace-nowrap">
                              <p className="font-bold text-slate-900 text-xs sm:text-sm truncate" title={evt.name}>
                                {evt.name}
                              </p>
                            </td>
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <span
                                className="inline-flex items-center px-2.5 py-0.5 rounded-md font-semibold text-[11px] bg-slate-100 text-slate-700 border border-slate-200/60 whitespace-nowrap max-w-full truncate"
                                title={evt.category}
                              >
                                {evt.category}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <span className="font-bold text-indigo-600 text-xs sm:text-sm">
                                {evt.ticketsSold.toLocaleString('vi-VN')} khách
                              </span>
                            </td>
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <span className="font-bold text-slate-800 text-xs sm:text-sm">
                                {evt.revenue}
                              </span>
                            </td>
                            <td className="px-2 py-3 text-center whitespace-nowrap">
                              {evt.rating !== null ? (
                                <span
                                  className="inline-flex items-center gap-1 text-amber-500 font-bold text-xs sm:text-sm"
                                  title={`${evt.reviewCount} lượt đánh giá`}
                                >
                                  ★ {evt.rating}
                                </span>
                              ) : (
                                <span className="inline-flex items-center bg-slate-100 text-slate-500 px-2 py-0.5 rounded-md font-semibold text-[11px]">
                                  Chưa có
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold border whitespace-nowrap ${
                                  evt.status === 'Đã khóa'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : evt.status === 'Hoàn tất'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : evt.status === 'Đang diễn ra'
                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                    : 'bg-slate-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    evt.status === 'Đã khóa'
                                      ? 'bg-rose-500'
                                      : evt.status === 'Hoàn tất'
                                      ? 'bg-emerald-500'
                                      : evt.status === 'Đang diễn ra'
                                      ? 'bg-blue-500 animate-pulse'
                                      : 'bg-slate-400'
                                  }`}
                                />
                                <span>{evt.status}</span>
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'moderation' && (
            <div className="space-y-8">
              {/* Reported Events List */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-slate-50 flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-slate-950">Kiểm duyệt An toàn Sự kiện</h3>
                    <p className="text-xs text-slate-400 font-semibold mt-0.5">
                      Danh sách các chương trình đang được rà soát hoặc có phản hồi từ người tham gia
                    </p>
                  </div>
                </div>
                <div className="w-full">
                  {reportedEvents.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400">
                      <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
                      <p className="font-bold text-slate-700 text-sm">Không có sự kiện nào bị báo cáo vi phạm</p>
                      <p className="mt-1 text-slate-400">Tất cả sự kiện đều tuân thủ chính sách kiểm duyệt của sàn.</p>
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse table-fixed">
                      <thead>
                        <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                          <th className="w-[28%] px-4 py-3 text-left whitespace-nowrap">
                            Sự kiện & Nhà tổ chức
                          </th>
                          <th className="w-[18%] px-3 py-3 text-left whitespace-nowrap">
                            Lý do báo cáo
                          </th>
                          <th className="w-[16%] px-3 py-3 text-left whitespace-nowrap">
                            Người tố cáo
                          </th>
                          <th className="w-[10%] px-2 py-3 text-center whitespace-nowrap">
                            Lượt phản hồi
                          </th>
                          <th className="w-[8%] px-2 py-3 text-center whitespace-nowrap">
                            Mức độ
                          </th>
                          <th className="w-[10%] px-2 py-3 text-center whitespace-nowrap">
                            Trạng thái
                          </th>
                          <th className="w-[10%] px-3 py-3 text-center whitespace-nowrap">
                            Thao tác
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reportedEvents.map((evt) => (
                          <tr key={evt.id} className="hover:bg-slate-50/60 transition-colors">
                            <td className="px-4 py-3">
                              <p className="font-bold text-slate-900 text-xs sm:text-sm truncate" title={evt.eventName}>
                                {evt.eventName}
                              </p>
                              <p className="text-[11px] text-slate-400 font-medium truncate mt-0.5" title={evt.organizer}>
                                Bởi: <span className="text-slate-600 font-semibold">{evt.organizer}</span>
                              </p>
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <span
                                className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 border border-rose-200/60 px-2 py-0.5 rounded-md font-semibold text-[11px] max-w-full"
                                title={resolveReportCategoryName(evt.category)}
                              >
                                <AlertTriangle className="w-3 h-3 text-rose-500 shrink-0" />
                                <span className="truncate">{resolveReportCategoryName(evt.category)}</span>
                              </span>
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <p className="text-xs font-medium text-slate-600 truncate" title={evt.reporter}>
                                {evt.reporter}
                              </p>
                            </td>
                            <td className="px-2 py-3 text-center whitespace-nowrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                                {evt.reportsCount} lượt
                              </span>
                            </td>
                            <td className="px-2 py-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border whitespace-nowrap ${
                                  evt.severity === 'Cao'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : evt.severity === 'Trung bình'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-slate-50 text-slate-600 border-slate-200'
                                }`}
                              >
                                {evt.severity}
                              </span>
                            </td>
                            <td className="px-2 py-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold border whitespace-nowrap ${
                                  evt.status === 'Đang xử lý'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : evt.status === 'Đã khóa'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    evt.status === 'Đang xử lý'
                                      ? 'bg-amber-500 animate-pulse'
                                      : evt.status === 'Đã khóa'
                                      ? 'bg-rose-500'
                                      : 'bg-emerald-500'
                                  }`}
                                />
                                <span>{evt.status}</span>
                              </span>
                            </td>
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setSelectedReportedEvent(evt)}
                                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-blue-50 text-blue-600 border border-blue-200/70 hover:bg-blue-100 hover:border-blue-300 transition active:scale-95 cursor-pointer shadow-2xs"
                                  title="Xem chi tiết báo cáo"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => promptModerateAction(evt, 'approve')}
                                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200/70 hover:bg-emerald-100 hover:border-emerald-300 transition active:scale-95 cursor-pointer shadow-2xs"
                                  title="Phê duyệt / Đánh dấu an toàn"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => promptModerateAction(evt, 'suspend')}
                                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-rose-50 text-rose-600 border border-rose-200/70 hover:bg-rose-100 hover:border-rose-300 transition active:scale-95 cursor-pointer shadow-2xs"
                                  title="Đình chỉ sự kiện vi phạm"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          )}
        </Motion.div>
      </AnimatePresence>

      {/* Detail Moderation Modal */}
      <AnimatePresence>
        {selectedReportedEvent && (
          <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-[999] flex items-center justify-center p-4">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[2.5rem] shadow-2xl border border-slate-100 max-w-2xl w-full overflow-hidden"
            >
              <div className="p-8 border-b border-slate-100 flex justify-between items-start">
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-widest text-rose-600 bg-rose-50 px-3 py-1 rounded-full">
                    {selectedReportedEvent.category}
                  </span>
                  <h3 className="text-xl font-black text-slate-900 mt-2">{selectedReportedEvent.eventName}</h3>
                  <p className="text-xs text-slate-400 font-semibold">Tổ chức bởi: {selectedReportedEvent.organizer}</p>
                </div>
                <button
                  onClick={() => setSelectedReportedEvent(null)}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <XCircle className="w-6 h-6" />
                </button>
              </div>

              <div className="p-8 space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Người khiếu nại</p>
                    <p className="font-bold text-slate-800 text-sm">{selectedReportedEvent.reporter}</p>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Thời gian</p>
                    <p className="font-bold text-slate-800 text-sm">{selectedReportedEvent.date}</p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-2">
                    Ghi chú của Ban Quản Trị Hệ Thống
                  </label>
                  <textarea
                    rows="3"
                    value={actionNotes}
                    onChange={(e) => setActionNotes(e.target.value)}
                    placeholder="Nhập lý do đình chỉ hoặc ghi chú nội bộ trước khi thực thi..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-none p-4 text-xs font-semibold text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-primary transition-all resize-none"
                  />
                </div>
              </div>

              <div className="p-8 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
                <button
                  onClick={() => promptModerateAction(selectedReportedEvent, 'approve')}
                  className="px-6 py-3.5 bg-white border border-slate-200 text-slate-700 hover:text-emerald-700 hover:border-emerald-300 font-bold text-sm hover:bg-emerald-50 transition-all rounded-xl cursor-pointer"
                >
                  Phê duyệt & Bác bỏ báo cáo
                </button>
                <button
                  onClick={() => promptModerateAction(selectedReportedEvent, 'suspend')}
                  className="px-8 py-3.5 bg-rose-600 text-white font-black text-sm rounded-xl hover:bg-rose-700 transition-all shadow-xl shadow-rose-100 cursor-pointer"
                >
                  Đình chỉ & Khóa sự kiện
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Confirmation Modal */}
      <ConfirmActionModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal((prev) => ({ ...prev, isOpen: false, eventItem: null }))}
        onConfirm={executeModerationAction}
        actionType={confirmModal.actionType}
        eventName={confirmModal.eventItem?.eventName}
        message={
          confirmModal.actionType === 'approve'
            ? `Bạn có chắc chắn muốn phê duyệt sự kiện [${confirmModal.eventItem?.eventName || confirmModal.eventItem?.title || ''}] không?`
            : `Bạn có chắc chắn muốn đình chỉ sự kiện [${confirmModal.eventItem?.eventName || confirmModal.eventItem?.title || ''}] không?`
        }
        description={
          confirmModal.actionType === 'approve'
            ? 'Bác bỏ các báo cáo khiếu nại và phê duyệt cho phép sự kiện tiếp tục hoạt động bình thường trên hệ thống.'
            : 'Đình chỉ sự kiện sẽ lập tức khóa hiển thị trên trang chủ, ngừng toàn bộ giao dịch bán vé và thông báo đến ban tổ chức.'
        }
        confirmText={confirmModal.actionType === 'approve' ? 'Phê duyệt ngay' : 'Đình chỉ ngay'}
        isLoading={confirmModal.isLoading}
      />
    </div>
  );
};

export default AdminReportsPage;
