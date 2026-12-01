import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  Users,
  Ticket,
  DollarSign,
  Store,
  BarChart3,
  Globe,
  CheckCircle2,
  Hourglass,
  Send,
  Rocket,
  Power,
  Tag,
  AlertCircle,
  X,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { eventService } from '@/services/events/eventService';
import { scheduleService } from '@/services/organizer/scheduleService';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import { getBookingStatusMeta } from '@/services/vendor/bookingStatus';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import MarketingPanel from '@/components/ai/copilot/marketing/MarketingPanel.jsx';
import {
  buildContactBlock,
  buildEventFacts,
  eventRegistrationUrl,
  resolveOrganizerName,
} from '@/components/ai/copilot/marketing/marketingDraft.js';
import { useAuth } from '@/stores/useAuth';
import { EVENT_IMAGE_PLACEHOLDER, MISSING_COVER_MESSAGE } from '@/lib/eventImage';
import { vnParts } from '@/lib/vnTime';

const CATEGORY_LABELS = {
  MUSIC: 'Âm nhạc',
  TECH: 'Công nghệ',
  FOOD: 'Ẩm thực',
  ART: 'Nghệ thuật',
  BUSINESS: 'Doanh nghiệp / Hội thảo',
  SPORTS: 'Thể thao',
  EDUCATION: 'Giáo dục',
  ENTERTAINMENT: 'Giải trí',
  OTHER: 'Khác',
};

const formatVND = (num) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(num) || 0);

const formatDateTime = (iso) => {
  if (!iso) return 'Chưa cập nhật';
  if (typeof iso === 'string' && /^\d{1,2}:\d{2}(:\d{2})?$/.test(iso.trim())) {
    return iso.trim().slice(0, 5);
  }
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  const time = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const date = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return `${time}, ${date}`;
};

const getOrganizerStatusBadge = (event) => {
  if (!event) return { label: 'Không rõ', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
  const status = (event.status || '').toUpperCase();
  if (status === 'DRAFT') {
    if (event.isPendingApproval) {
      return { label: 'Chờ Admin duyệt', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
    }
    if (event.isApproved) {
      return { label: 'Đã duyệt (Chờ xuất bản)', cls: 'bg-sky-50 text-sky-700 border-sky-200' };
    }
    return { label: 'Bản nháp', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  }
  if (status === 'PUBLISHED' || status === 'ON_SALE') {
    return { label: 'Đang mở bán / Sắp diễn ra', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (status === 'ONGOING') {
    return { label: 'Đang diễn ra', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (status === 'COMPLETED') {
    return { label: 'Đã hoàn thành', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (status === 'CANCELLED' || status === 'SUSPENDED') {
    return { label: 'Đã hủy / Đình chỉ', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  return { label: status, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
};

const formatScheduleTimeRange = (item) => {
  if (!item?.startTime && !item?.endTime) return 'Chưa định giờ';
  const formatTime = (t) => {
    if (!t) return '';
    if (typeof t === 'string' && t.includes(':') && !t.includes('T') && !t.includes('-')) return t;
    const p = vnParts(t);
    return p ? `${p.hour}:${p.minute}` : t;
  };
  const start = formatTime(item.startTime);
  const end = formatTime(item.endTime);
  if (start && end) return `${start} - ${end}`;
  return start || end;
};

const getScheduleStageStatus = (item) => {
  if (item?.status) return item.status;
  const now = new Date();
  const start = item?.startTime ? new Date(item.startTime) : null;
  const end = item?.endTime ? new Date(item.endTime) : null;
  if (end && !isNaN(end.getTime()) && end < now) return 'COMPLETED';
  if (start && end && !isNaN(start.getTime()) && !isNaN(end.getTime()) && start <= now && now <= end) {
    return 'IN_PROGRESS';
  }
  return 'UPCOMING';
};

const getTicketSalesStatusLabel = (event, ticketTypes) => {
  if (!Array.isArray(ticketTypes) || ticketTypes.length === 0) {
    return 'Chưa có loại vé';
  }
  const status = (event?.status || '').toUpperCase();
  if (status === 'DRAFT') {
    return 'Chưa mở bán (sự kiện chưa công bố)';
  }
  if (status === 'CANCELLED') {
    return 'Đã hủy - không bán vé';
  }
  if (status === 'COMPLETED') {
    return 'Đã kết thúc bán vé';
  }
  if (status === 'SOLD_OUT') {
    return 'Đã bán hết vé';
  }
  if (status === 'PUBLISHED' || status === 'ON_SALE') {
    return event?.isSalesActive ? 'Đang mở bán vé' : 'Đang tạm ngưng bán vé';
  }
  return 'Chưa mở bán';
};

// A ticket type is only "on sale" when the event itself is selling; its own isActive flag alone
// says nothing about a DRAFT, cancelled or paused event.
const getTicketTypeRowStatus = (event, tt, now = Date.now()) => {
  if (tt?.isActive === false) return { label: 'Đã tắt', selling: false };
  const total = Number(tt?.totalQuantity) || 0;
  if (total > 0 && (Number(tt?.soldQuantity) || 0) >= total) return { label: 'Hết vé', selling: false };
  const status = (event?.status || '').toUpperCase();
  if (status === 'CANCELLED') return { label: 'Đã hủy', selling: false };
  if (status === 'COMPLETED') return { label: 'Đã kết thúc', selling: false };
  if (status === 'SOLD_OUT') return { label: 'Hết vé', selling: false };
  if (!['PUBLISHED', 'ON_SALE'].includes(status)) return { label: 'Chưa mở bán', selling: false };
  if (!event?.isSalesActive) return { label: 'Tạm ngưng', selling: false };
  const saleStart = tt?.saleStartDate ? Date.parse(tt.saleStartDate) : NaN;
  if (Number.isFinite(saleStart) && now < saleStart) return { label: 'Chưa đến giờ bán', selling: false };
  const saleEnd = tt?.saleEndDate ? Date.parse(tt.saleEndDate) : NaN;
  if (Number.isFinite(saleEnd) && now > saleEnd) return { label: 'Hết hạn bán', selling: false };
  return { label: 'Đang mở', selling: true };
};

const ACTIVE_RENTED_BOOKING_STATUSES = new Set([
  'CONFIRMED',
  'IN_PROGRESS',
  'COMPLETED',
  'WORK_ACCEPTED',
]);

const OrganizerEventDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const aiBuildEnabled = isAiBuildEnabled(import.meta.env);
  const { loading: capabilitiesLoading, states: aiStates, pollingOptions } = useAiCapabilities();
  const copilotEnabled =
    aiBuildEnabled && !capabilitiesLoading && aiStates?.copilot?.enabled === true;

  const { user } = useAuth();
  const [event, setEvent] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [isServicesModalOpen, setIsServicesModalOpen] = useState(false);
  const [isMarketingModalOpen, setIsMarketingModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError('');
      const eventRes = await eventService.getEvent(id);
      const evtData = eventRes?.data;
      if (!evtData) {
        setError('Không tìm thấy thông tin sự kiện.');
        return;
      }
      setEvent(evtData);

      const [schedRes, bookingRes] = await Promise.allSettled([
        scheduleService.getSchedules(evtData.id).catch(() => eventService.getPublicEventSchedules(evtData.id)),
        marketplaceService.getBookings({ eventId: evtData.id }),
      ]);

      setSchedules(
        schedRes.status === 'fulfilled' && Array.isArray(schedRes.value?.data)
          ? schedRes.value.data
          : []
      );
      const rawBookings = bookingRes.status === 'fulfilled' ? bookingRes.value : [];
      setBookings(Array.isArray(rawBookings) ? rawBookings : []);
    } catch (err) {
      console.error('Failed to load organizer event detail:', err);
      setError(err?.response?.data?.message || 'Không thể tải thông tin chi tiết sự kiện.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (!isServicesModalOpen && !isMarketingModalOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsServicesModalOpen(false);
        setIsMarketingModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isServicesModalOpen, isMarketingModalOpen]);

  const handleSubmitApproval = async () => {
    if (!event) return;
    if (!eventService.getEventImageUrl(event)) {
      toast.error(MISSING_COVER_MESSAGE);
      return;
    }
    try {
      setActionLoading(true);
      await eventService.submitApproval(event.id);
      toast.success('Đã gửi yêu cầu phê duyệt tới Ban Quản Trị!');
      await loadDetail();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Không thể gửi yêu cầu duyệt');
    } finally {
      setActionLoading(false);
    }
  };

  const handlePublish = async () => {
    if (!event) return;
    try {
      setActionLoading(true);
      await eventService.publishEvent(event.id, {});
      toast.success('Đã xuất bản và mở bán vé sự kiện!');
      await loadDetail();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Không thể xuất bản sự kiện (kiểm tra lại hạng vé)');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleSales = async () => {
    if (!event) return;
    try {
      setActionLoading(true);
      await eventService.toggleSales(event.id);
      toast.success(event.isSalesActive ? 'Đã tạm dừng bán vé' : 'Đã mở bán vé trở lại');
      await loadDetail();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Không thể thay đổi trạng thái bán vé');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 gap-3">
        <div className="w-10 h-10 border-4 border-indigo-500/20 border-t-indigo-600 rounded-full animate-spin" />
        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Đang tải chi tiết sự kiện...</p>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="p-8 flex flex-col items-center justify-center gap-4 text-center">
        <AlertCircle className="w-12 h-12 text-slate-300" />
        <p className="text-base font-bold text-slate-700">{error || 'Không tìm thấy sự kiện'}</p>
        <button
          type="button"
          onClick={() => navigate('/organizer/events')}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition cursor-pointer"
        >
          Quay lại danh sách sự kiện
        </button>
      </div>
    );
  }

  const statusBadge = getOrganizerStatusBadge(event);
  const activeBookings = bookings.filter((b) =>
    ACTIVE_RENTED_BOOKING_STATUSES.has((b?.status || '').toUpperCase())
  );
  const ticketTypes = Array.isArray(event.ticketTypes) ? event.ticketTypes : [];
  const totalTicketCapacity = ticketTypes.reduce((sum, t) => sum + (Number(t.totalQuantity) || 0), 0);
  const totalTicketSold = ticketTypes.reduce((sum, t) => sum + (Number(t.soldQuantity) || 0), 0);
  const fillPercent = event.maxAttendees ? Math.round(((event.currentAttendees || 0) / event.maxAttendees) * 100) : 0;
  const imageUrl =
    eventService.getEventImageUrl(event) ||
    EVENT_IMAGE_PLACEHOLDER;
  // Contact details come from the signed-in organizer's profile; the page owner is that organizer.
  const organizerProfile = {
    name: resolveOrganizerName(user, event),
    email: user?.email || event.organizerEmail || '',
    phone: user?.phone || '',
    website: user?.website || '',
  };
  const registrationUrl = eventRegistrationUrl(event, window.location.origin);
  const locationText = event.isOnline
    ? `Trực tuyến (${event.onlinePlatform || 'Online'})`
    : [event.venue, event.address, event.city].filter(Boolean).join(', ') || 'Chưa cập nhật địa điểm';

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1500px] mx-auto space-y-6 animate-in fade-in duration-300">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/organizer/events')}
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-indigo-600 transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Danh sách Sự kiện</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {event.status === 'DRAFT' && !event.isApproved && !event.isPendingApproval && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleSubmitApproval}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              Gửi yêu cầu duyệt
            </button>
          )}

          {event.status === 'DRAFT' && event.isApproved && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={handlePublish}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              <Rocket className="w-3.5 h-3.5" />
              Xuất bản & Mở bán vé
            </button>
          )}

          {['PUBLISHED', 'ON_SALE'].includes(event.status) && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleToggleSales}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                event.isSalesActive
                  ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {event.isSalesActive ? 'Tạm dừng bán vé' : 'Mở lại bán vé'}
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              navigate(`/organizer/services?eventId=${event.id}&eventName=${encodeURIComponent(event.title || '')}`)
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <Store className="w-3.5 h-3.5" />
            Thuê dịch vụ cho sự kiện
          </button>

          <button
            type="button"
            onClick={() => navigate(`/organizer/events/${event.id}/attendees`)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-purple-600" />
            Khách mời
          </button>

          <button
            type="button"
            onClick={() =>
              navigate(`/organizer/finance/${event.id}`, {
                state: {
                  from: `/organizer/events/${event.id}${event.slug ? `/${event.slug}` : ''}`,
                  backLabel: 'Quay lại',
                },
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5 text-emerald-600" />
            Tài chính sự kiện
          </button>
        </div>
      </div>

      {/* Hero Header Card */}
      <section className="relative overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-3">
          <div className="relative h-56 lg:h-auto lg:min-h-[240px] bg-slate-100">
            <img src={imageUrl} alt={event.title} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent lg:hidden" />
          </div>

          <div className="lg:col-span-2 p-6 sm:p-8 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100 text-xs font-bold">
                  {CATEGORY_LABELS[event.category] || event.category || 'Sự kiện'}
                </span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold ${statusBadge.cls}`}>
                  {(event.status || '').toUpperCase() !== 'COMPLETED' &&
                    (event.isPendingApproval ? <Hourglass className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />)}
                  {statusBadge.label}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold inline-flex items-center gap-1">
                  {event.isOnline ? <Globe className="w-3.5 h-3.5 text-indigo-500" /> : <MapPin className="w-3.5 h-3.5 text-rose-500" />}
                  {event.isOnline ? 'Trực tuyến (Online)' : 'Trực tiếp (Offline)'}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight">{event.title}</h1>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
              <div className="flex items-start gap-2.5">
                <Calendar className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <span className="block text-xs sm:text-sm text-slate-500 font-semibold mb-1">Thời gian diễn ra</span>
                  <p className="text-[13px] sm:text-[15px] font-bold text-slate-800 leading-snug">
                    <span className="font-normal">Từ: </span>
                    {formatDateTime(event.startDate)}
                  </p>
                  {event.endDate && (
                    <p className="text-[13px] sm:text-[15px] font-bold text-slate-800 leading-snug">
                      <span className="font-normal">Đến: </span>
                      {formatDateTime(event.endDate)}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                <div>
                  <span className="block text-xs sm:text-sm text-slate-500 font-semibold mb-1">Địa điểm tổ chức</span>
                  <p className="text-[13px] sm:text-[15px] font-bold text-slate-800 leading-snug">{locationText}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Người tham dự</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {event.currentAttendees || 0} <span className="text-sm font-semibold text-slate-400">/ {event.maxAttendees || 0}</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Tỷ lệ lấp đầy: {fillPercent}%</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Doanh thu vé</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-emerald-600">{formatVND(event.revenue)}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            Đã bán {totalTicketSold} / {totalTicketCapacity} vé
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Hạng vé & Trạng thái bán</span>
            <Ticket className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{ticketTypes.length} loại vé</p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500">
            {getTicketSalesStatusLabel(event, ticketTypes)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsServicesModalOpen(true)}
          className="w-full text-left rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-purple-300 hover:shadow-md transition cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 group-hover:text-purple-700 transition-colors">Dịch vụ</span>
            <Store className="w-4 h-4 text-purple-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{activeBookings.length} gói</p>
          <p className="mt-1 text-[11px] text-slate-500">Bấm để xem dịch vụ đang thuê</p>
        </button>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Description, Tickets, Schedules */}
        <div className="lg:col-span-2 space-y-6">
          {/* Description & Tags */}
          <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h2 className="text-base font-black text-slate-900">Thông tin chi tiết sự kiện</h2>
            <p className="text-sm text-slate-600 whitespace-pre-line leading-relaxed">
              {event.description || 'Chưa có mô tả chi tiết cho sự kiện này.'}
            </p>
            {Array.isArray(event.tags) && event.tags.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {event.tags.map((tag, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold"
                  >
                    <Tag className="w-3 h-3 text-slate-400" />
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Ticket Types */}
          <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Ticket className="w-4 h-4 text-indigo-600" />
                Cơ cấu hạng vé ({ticketTypes.length})
              </h2>
            </div>

            {ticketTypes.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-4">Chưa có hạng vé nào được cấu hình.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-400 uppercase">
                      <th className="py-2.5 pr-3 font-bold">Tên hạng vé</th>
                      <th className="py-2.5 px-3 font-bold text-right">Giá vé</th>
                      <th className="py-2.5 px-3 font-bold text-center">Đã bán / Tổng</th>
                      <th className="py-2.5 pl-3 font-bold text-center">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ticketTypes.map((tt) => (
                      <tr key={tt.id}>
                        <td className="py-3 pr-3 font-bold text-slate-800">{tt.name}</td>
                        <td className="py-3 px-3 text-right font-bold text-indigo-600">
                          {Number(tt.price) === 0 ? 'Miễn phí' : formatVND(tt.price)}
                        </td>
                        <td className="py-3 px-3 text-center font-semibold text-slate-700">
                          {tt.soldQuantity || 0} / {tt.totalQuantity || 0}
                        </td>
                        <td className="py-3 pl-3 text-center">
                          {(() => {
                            const rowStatus = getTicketTypeRowStatus(event, tt);
                            return (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                  rowStatus.selling
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {rowStatus.label}
                              </span>
                            );
                          })()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Schedules */}
          <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-xs space-y-5">
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-600" />
              Lịch trình sự kiện ({schedules.length})
            </h2>
            {schedules.length === 0 ? (
              <div className="py-8 text-center bg-slate-50/70 rounded-2xl border border-slate-100">
                <span className="material-symbols-outlined text-slate-300 text-4xl mb-2">event_busy</span>
                <p className="text-sm font-bold text-slate-600">Chưa có mốc lịch trình nào</p>
              </div>
            ) : (
              <div className="relative">
                {/* Continuous Vertical Line */}
                <div className="absolute left-6 sm:left-7 top-6 bottom-6 w-0.5 bg-indigo-100 z-0" />

                <div className="space-y-5 relative z-10">
                  {schedules.map((item, idx) => {
                    const stageStatus = getScheduleStageStatus(item);
                    const isCompleted = stageStatus === 'COMPLETED';
                    const isInProgress = stageStatus === 'IN_PROGRESS';

                    return (
                      <div key={item.id || idx} className="flex gap-4 sm:gap-5 group">
                        {/* Milestone Icon Frame */}
                        <div
                          className={`w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-2xl flex items-center justify-center relative z-10 transition-all ${
                            isInProgress
                              ? 'bg-white border-2 border-indigo-600 shadow-md shadow-indigo-100'
                              : isCompleted
                              ? 'bg-emerald-50 border border-emerald-200 text-emerald-600 shadow-xs'
                              : 'bg-white border border-slate-200 text-slate-400 shadow-xs'
                          }`}
                        >
                          <span
                            className={`material-symbols-outlined text-xl sm:text-2xl ${
                              isInProgress
                                ? 'text-indigo-600 font-bold'
                                : isCompleted
                                ? 'text-emerald-600'
                                : 'text-slate-400'
                            }`}
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            {item.icon || 'event'}
                          </span>

                          {isInProgress && (
                            <span className="absolute -top-1 -right-1 flex h-3 w-3">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                              <span className="relative inline-flex rounded-full h-3 w-3 bg-indigo-500" />
                            </span>
                          )}
                        </div>

                        {/* Milestone Card Content */}
                        <div
                          className={`flex-1 rounded-2xl p-4 sm:p-5 relative overflow-hidden transition-all ${
                            isInProgress
                              ? 'bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-200/80 border-l-4 border-l-indigo-600'
                              : `bg-slate-50/40 shadow-xs border border-slate-200/70 border-l-4 ${
                                  isCompleted ? 'border-l-emerald-500' : 'border-l-slate-300'
                                }`
                          }`}
                        >
                          {/* Top Badges & Time */}
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider ${
                                  isInProgress
                                    ? 'bg-indigo-100 text-indigo-700'
                                    : isCompleted
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                Giai đoạn {idx + 1}
                              </span>

                              <span
                                className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                  isInProgress
                                    ? 'bg-indigo-50 text-indigo-600'
                                    : isCompleted
                                    ? 'bg-emerald-50 text-emerald-600'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {isInProgress ? 'Đang diễn ra' : isCompleted ? 'Hoàn thành' : 'Sắp diễn ra'}
                              </span>
                            </div>

                            <span className="text-slate-500 font-bold text-xs sm:text-sm flex items-center gap-1">
                              <span className="material-symbols-outlined text-[15px]">schedule</span>
                              {formatScheduleTimeRange(item)}
                            </span>
                          </div>

                          {/* Title & Description */}
                          <h3 className="text-base sm:text-lg font-black text-slate-900 mb-1.5 break-words">
                            {item.title}
                          </h3>
                          {item.description && (
                            <p className="text-slate-600 text-xs sm:text-sm leading-relaxed mb-3 break-words">
                              {item.description}
                            </p>
                          )}

                          {/* Speaker & Location */}
                          {(item.speaker || item.location) && (
                            <div className="flex flex-wrap items-center gap-2">
                              {item.speaker && (
                                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-bold border border-purple-100">
                                  <span className="material-symbols-outlined text-[14px]">person</span>
                                  {item.speaker}
                                </div>
                              )}
                              {item.location && (
                                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-slate-600 text-xs font-bold border border-slate-200/80">
                                  <span className="material-symbols-outlined text-[14px] text-indigo-600">location_on</span>
                                  {item.location}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Note */}
                          {item.note && (
                            <div className="mt-3 bg-indigo-50/50 rounded-xl p-3 flex gap-2 border border-indigo-100">
                              <span
                                className="material-symbols-outlined text-indigo-600 text-[16px] shrink-0"
                                style={{ fontVariationSettings: "'FILL' 1" }}
                              >
                                info
                              </span>
                              <p className="text-xs font-medium text-indigo-900 leading-relaxed">{item.note}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Online Info, Marketing Assistant */}
        <div className="space-y-6">
          {/* Online Config (if online) */}
          {event.isOnline && event.onlineConfig && (
            <section className="rounded-[24px] border border-indigo-200 bg-indigo-50/40 p-5 space-y-2 text-xs">
              <h3 className="text-sm font-black text-indigo-950 flex items-center gap-2">
                <Globe className="w-4 h-4 text-indigo-600" />
                Thông tin phòng họp trực tuyến
              </h3>
              <p className="text-slate-700">
                Nền tảng: <strong>{event.onlineConfig.platform || event.onlinePlatform}</strong>
              </p>
              {event.onlineConfig.meetingUrl && (
                <p className="text-slate-700 break-all">
                  Link tham gia:{' '}
                  <a href={event.onlineConfig.meetingUrl} target="_blank" rel="noreferrer" className="text-indigo-600 underline font-semibold">
                    {event.onlineConfig.meetingUrl}
                  </a>
                </p>
              )}
              {event.onlineConfig.meetingId && (
                <p className="text-slate-700">Meeting ID: <strong>{event.onlineConfig.meetingId}</strong></p>
              )}
            </section>
          )}

          {/* Marketing Assistant Trigger Card */}
          {copilotEnabled && (
            <button
              type="button"
              onClick={() => setIsMarketingModalOpen(true)}
              className="w-full text-left rounded-[24px] border border-slate-200 bg-white p-6 shadow-xs hover:border-indigo-300 hover:shadow-md transition cursor-pointer space-y-3 group"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2 group-hover:text-indigo-600 transition-colors">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  Trợ lý nội dung tiếp thị
                </h2>
                <span className="px-2.5 py-1 rounded-xl bg-indigo-50 text-indigo-600 text-[11px] font-bold group-hover:bg-indigo-100 transition-colors shrink-0">
                  Mở biểu mẫu
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Tạo, chỉnh sửa và sao chép nội dung quảng bá cho sự kiện bằng AI.
              </p>
            </button>
          )}
        </div>
      </div>

      {/* Modal Dịch vụ đang thuê */}
      {isServicesModalOpen && (
        <div
          onClick={() => setIsServicesModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">Dịch vụ</h3>
                  <p className="text-xs text-slate-500">Danh sách gói dịch vụ đang được thuê cho sự kiện này</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsServicesModalOpen(false)}
                aria-label="Đóng"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto">
              {activeBookings.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Store className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-500">Chưa có dịch vụ nào đang thuê cho sự kiện này.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeBookings.map((b) => {
                    const meta = getBookingStatusMeta(b);
                    return (
                      <div
                        key={b.id}
                        className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/80 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-sm font-black text-slate-900 leading-snug">{b.serviceName}</span>
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${meta.badge}`}>
                            {meta.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <p className="text-slate-500">
                            Nhà cung cấp: <strong className="text-slate-700">{b.vendorName}</strong>
                          </p>
                          <p className="text-sm font-black text-emerald-600 tabular-nums">{formatVND(b.quotedPrice)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Trợ lý nội dung tiếp thị */}
      {copilotEnabled && isMarketingModalOpen && (
        <div
          onClick={() => setIsMarketingModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-black text-slate-900">Trợ lý nội dung tiếp thị</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsMarketingModalOpen(false)}
                aria-label="Đóng"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto bg-white">
              <MarketingPanel
                embedded
                eventId={event.id != null ? String(event.id) : undefined}
                eventTitle={event.title || ''}
                eventFacts={buildEventFacts(event, schedules, {
                  registrationUrl,
                  organizerName: organizerProfile.name,
                })}
                contactBlock={buildContactBlock(organizerProfile)}
                registrationUrl={registrationUrl}
                pollingOptions={pollingOptions}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrganizerEventDetailPage;
