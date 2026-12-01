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
  ListChecks,
  CalendarClock,
  Tag,
  AlertCircle,
  X,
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
  const [timelines, setTimelines] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [isServicesModalOpen, setIsServicesModalOpen] = useState(false);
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

      const [schedRes, timelineRes, bookingRes] = await Promise.allSettled([
        scheduleService.getSchedules(evtData.id).catch(() => eventService.getPublicEventSchedules(evtData.id)),
        eventService.getTimelines(evtData.id),
        marketplaceService.getBookings({ eventId: evtData.id }),
      ]);

      setSchedules(
        schedRes.status === 'fulfilled' && Array.isArray(schedRes.value?.data)
          ? schedRes.value.data
          : []
      );
      setTimelines(
        timelineRes.status === 'fulfilled' && Array.isArray(timelineRes.value?.data)
          ? timelineRes.value.data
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
    if (!isServicesModalOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsServicesModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isServicesModalOpen]);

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
            onClick={() => navigate(`/organizer/finance/${event.id}`)}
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
            {ticketTypes.length === 0
              ? 'Chưa có loại vé'
              : event.isSalesActive ? 'Đang mở bán vé' : 'Chưa mở / Đang tắt bán vé'}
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
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              tt.isActive !== false
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {tt.isActive !== false ? 'Đang mở' : 'Đã tắt'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Schedules */}
          <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-600" />
              Lịch trình sự kiện ({schedules.length})
            </h2>
            {schedules.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-2">Chưa có mốc lịch trình nào.</p>
            ) : (
              <div className="space-y-3">
                {schedules.map((item) => (
                  <div key={item.id} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{item.title}</p>
                      {item.description && <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>}
                      {(item.speaker || item.location) && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          {[item.speaker && `Diễn giả: ${item.speaker}`, item.location && `Khu vực: ${item.location}`]
                            .filter(Boolean)
                            .join(' • ')}
                        </p>
                      )}
                    </div>
                    <span className="text-xs font-bold text-indigo-600 shrink-0">
                      {formatDateTime(item.startTime)}
                      {item.endTime ? ` - ${formatDateTime(item.endTime)}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Marketing Copilot (Copy-only, Send disabled) */}
          {copilotEnabled && (
            <MarketingPanel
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
          )}
        </div>

        {/* Right Column: Vendor Bookings, Timeline, Online Info */}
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

          {/* Timelines */}
          <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-emerald-600" />
              Dòng thời gian chuẩn bị ({timelines.length})
            </h2>
            {timelines.length === 0 ? (
              <p className="text-xs text-slate-400 italic">Chưa có đầu việc chuẩn bị nào.</p>
            ) : (
              <div className="space-y-2.5">
                {timelines.map((tl) => (
                  <div key={tl.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/60 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">{tl.title}</span>
                      <span className="font-bold text-indigo-600">{tl.progress ?? 0}%</span>
                    </div>
                    {tl.dueDate && (
                      <p className="text-[11px] text-slate-500 flex items-center gap-1">
                        <CalendarClock className="w-3 h-3" />
                        Hạn: {formatDateTime(tl.dueDate)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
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
    </div>
  );
};

export default OrganizerEventDetailPage;
