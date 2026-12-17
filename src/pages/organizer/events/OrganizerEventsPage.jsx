import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { Calendar, CalendarCheck, Users, DollarSign, Plus } from 'lucide-react';
import StatCard from '@/components/ui/StatCard';
import CreateEventMenu from '@/components/organizer/CreateEventMenu';
import { eventService } from '@/services/events/eventService';
import {
  VERSION_CONFLICT_MESSAGE,
  buildUpdatePayload,
  isVersionConflict,
} from '@/services/events/eventVersion';
import { ticketTypeService } from '@/services/organizer/ticketTypeService';
import { scheduleService } from '@/services/organizer/scheduleService';
import { apiErrorMessage } from '@/lib/errorMessages';
import { EVENT_IMAGE_PLACEHOLDER, MISSING_COVER_MESSAGE } from '@/lib/eventImage';

const STATUS_MAP = {
  DRAFT: { label: 'Draft', color: 'slate', pulse: false },
  PUBLISHED: { label: 'Live', color: 'emerald', pulse: true },
  ON_SALE: { label: 'Live', color: 'emerald', pulse: true },
  SOLD_OUT: { label: 'Sold Out', color: 'amber', pulse: false },
  ONGOING: { label: 'Ongoing', color: 'emerald', pulse: true },
  COMPLETED: { label: 'Completed', color: 'indigo', pulse: false },
  CANCELLED: { label: 'Cancelled', color: 'rose', pulse: false },
};

const STATUS_FILTERS = ['All', 'DRAFT', 'PUBLISHED', 'COMPLETED', 'CANCELLED'];

const STATUS_LABELS = {
  All: 'Tất cả trạng thái',
  DRAFT: 'Draft',
  PUBLISHED: 'Live',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const toLocalISOString = (dateObj) => {
  if (!dateObj) return '';
  const d = new Date(dateObj);
  const offset = d.getTimezoneOffset();
  const localDate = new Date(d.getTime() - (offset * 60 * 1000));
  return localDate.toISOString().slice(0, 16);
};

const formatScheduleTime = (timeStr) => {
  if (!timeStr) return '';
  if (timeStr.includes('T')) {
    try {
      const d = new Date(timeStr);
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
    } catch {
      return timeStr;
    }
  }
  return timeStr;
};

const mapEventFromApi = (event) => {
  const isEnded = event.endDate && Date.parse(event.endDate) <= Date.now();
  const effectiveStatus = isEnded && ['PUBLISHED', 'ON_SALE', 'SOLD_OUT', 'ONGOING'].includes(event.status)
    ? 'COMPLETED'
    : event.status;
  const statusInfo = STATUS_MAP[effectiveStatus] || { label: effectiveStatus, color: 'slate', pulse: false };
  const isOnline = Boolean(
    event.isOnline
    || event.eventFormat === 'ONLINE'
    || (event.tags && (event.tags.includes('ONLINE') || event.tags.includes('VIRTUAL')))
    || (event.venue && event.venue.toLowerCase().includes('trực tuyến'))
    || (event.city && event.city.toLowerCase() === 'online')
  );
  const location = isOnline
    ? 'Trực tuyến (Online)'
    : [event.venue, event.address, event.city].filter(Boolean).join(', ');
  const date = event.startDate ? new Date(event.startDate) : null;
  const attendance = event.maxAttendees
    ? `${event.currentAttendees || 0} / ${event.maxAttendees}`
    : `${event.currentAttendees || 0}`;

  return {
    id: event.id,
    name: event.title,
    slug: event.slug,
    location,
    isOnline,
    tags: event.tags || [],
    date: date ? `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}` : '--',
    dateObj: date,
    status: statusInfo.label,
    rawStatus: effectiveStatus,
    statusColor: statusInfo.color,
    statusPulse: statusInfo.pulse,
    isApproved: event.isApproved,
    isPendingApproval: event.isPendingApproval,
    isSalesActive: event.isSalesActive,
    attendance,
    currentAttendees: event.currentAttendees || 0,
    maxAttendees: event.maxAttendees,
    rawRevenue: event.revenue || 0,
    revenue: event.revenue !== undefined && event.revenue !== null
      ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(event.revenue)
      : '—',
    image: eventService.getEventImageUrl(event) || EVENT_IMAGE_PLACEHOLDER,
    hasCoverImage: Boolean(eventService.getEventImageUrl(event)),
    attendees: [],
    description: event.description,
    category: event.category,
    venue: event.venue,
    address: event.address,
    city: event.city,
    latitude: event.latitude,
    longitude: event.longitude,
    startDate: event.startDate,
    endDate: event.endDate,
    registrationDeadline: event.registrationDeadline,
    thumbnailUrl: event.thumbnailUrl,
    bannerUrl: event.bannerUrl,
    ticketTypes: event.ticketTypes,
    publishedAt: event.publishedAt,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
    version: event.version ?? null,
  };
};

const mapEventToEditForm = (ev) => {
  const isOnline = Boolean(
    (ev?.tags && (ev.tags.includes('ONLINE') || ev.tags.includes('VIRTUAL')))
    || (ev?.venue && ev.venue.toLowerCase().includes('trực tuyến'))
    || (ev?.city && ev.city.toLowerCase() === 'online')
  );
  return {
    title: ev?.title ?? ev?.name ?? '',
    description: ev?.description ?? '',
    category: ev?.category || 'OTHER',
    venue: ev?.venue ?? '',
    city: ev?.city ?? '',
    address: ev?.address ?? '',
    startDate: ev?.startDate ? toLocalISOString(ev.startDate) : '',
    endDate: ev?.endDate ? toLocalISOString(ev.endDate) : '',
    registrationDeadline: ev?.registrationDeadline ? toLocalISOString(ev.registrationDeadline) : '',
    bannerUrl: ev?.bannerUrl ?? '',
    maxAttendees: ev?.maxAttendees !== undefined && ev?.maxAttendees !== null ? String(ev.maxAttendees) : '',
    eventFormat: isOnline ? 'ONLINE' : 'OFFLINE',
    tags: Array.isArray(ev?.tags) ? ev.tags : [],
  };
};

const OrganizerEventsPage = () => {
  const navigate = useNavigate();
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [sortOption, setSortOption] = useState('Mới nhất');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchEvents = useCallback(async () => {
    try {
      setLoading(true);
      const res = await eventService.getEvents();
      setEvents(res.data.map(mapEventFromApi));
    } catch {
      showNotification('Không thể tải danh sách sự kiện', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const [notification, setNotification] = useState(null);
  const [modalConfig, setModalConfig] = useState({ isOpen: false, type: null, event: null });
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [loadingAi, setLoadingAi] = useState(false);
  const [ticketTypes, setTicketTypes] = useState([]);
  const [setupTicketsLoading, setSetupTicketsLoading] = useState(false);
  const [newTicket, setNewTicket] = useState({
    name: '',
    price: '',
    totalQuantity: '',
    maxPerOrder: 5,
  });

  const [createForm, setCreateForm] = useState({
    title: '', description: '', venue: '', address: '', city: '',
    startDate: '', endDate: '', registrationDeadline: '', timezone: '',
    latitude: '', longitude: '', bannerUrl: '',
    maxAttendees: '', category: 'OTHER',
  });
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState('');

  useEffect(() => () => {
    if (thumbnailPreviewUrl) URL.revokeObjectURL(thumbnailPreviewUrl);
  }, [thumbnailPreviewUrl]);

  const showNotification = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const [isDateOpen, setIsDateOpen] = useState(false);
  const [dateFilter, setDateFilter] = useState('Tất cả thời gian');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 7;

  const handleThumbnailChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showNotification('Thumbnail phải là một tệp hình ảnh', 'error');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showNotification('Thumbnail không được vượt quá 5MB', 'error');
      e.target.value = '';
      return;
    }
    setThumbnailFile(file);
    setThumbnailPreviewUrl(URL.createObjectURL(file));
  };

  const [editTab, setEditTab] = useState('info'); // 'info' | 'schedule'
  const [editForm, setEditForm] = useState(() => mapEventToEditForm(null));
  const [editInitialForm, setEditInitialForm] = useState(() => mapEventToEditForm(null));
  const [editVersion, setEditVersion] = useState(null);
  const [editLoading, setEditLoading] = useState(false);
  const [editLoadError, setEditLoadError] = useState(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editConflict, setEditConflict] = useState(null);
  const editRequestSeqRef = useRef(0);
  const conflictReloadSeqRef = useRef(0);
  const [eventSchedules, setEventSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [scheduleSubmitting, setScheduleSubmitting] = useState(false);
  const [newScheduleItem, setNewScheduleItem] = useState({
    title: '',
    startTime: '08:00',
    endTime: '09:00',
    speaker: '',
    location: '',
    description: '',
    icon: 'schedule',
  });

  const loadEventSchedules = async (eventId) => {
    if (!eventId) return;
    try {
      setLoadingSchedules(true);
      const res = await scheduleService.getSchedules(eventId);
      setEventSchedules(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Không thể tải lịch trình sự kiện:', err);
      setEventSchedules([]);
    } finally {
      setLoadingSchedules(false);
    }
  };

  const parseEventVersion = (rawVersion) => {
    if (rawVersion === null || rawVersion === undefined || rawVersion === '') return null;
    const parsed = typeof rawVersion === 'number' ? rawVersion : Number(rawVersion);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
  };

  const loadEditEvent = async (eventId) => {
    if (!eventId) return;
    const seq = ++editRequestSeqRef.current;
    setEditLoading(true);
    setEditLoadError(null);
    try {
      const res = await eventService.getEvent(eventId);
      if (seq !== editRequestSeqRef.current) return;
      const freshEvent = res?.data;
      const parsedVersion = parseEventVersion(freshEvent?.version);
      if (parsedVersion === null) {
        setEditVersion(null);
        setEditLoadError('Không thể tải phiên bản sự kiện mới nhất. Vui lòng thử lại.');
        showNotification('Không thể tải chi tiết sự kiện mới nhất', 'error');
        return;
      }
      const freshForm = mapEventToEditForm(freshEvent);
      setEditForm(freshForm);
      setEditInitialForm(freshForm);
      setEditVersion(parsedVersion);
      setEditLoadError(null);
      setModalConfig((prev) =>
        prev.isOpen && prev.type === 'edit' && prev.event?.id === eventId
          ? { ...prev, event: mapEventFromApi(freshEvent) }
          : prev
      );
    } catch {
      if (seq !== editRequestSeqRef.current) return;
      setEditVersion(null);
      setEditLoadError('Không thể tải chi tiết sự kiện mới nhất. Vui lòng thử lại.');
      showNotification('Không thể tải chi tiết sự kiện mới nhất', 'error');
    } finally {
      if (seq === editRequestSeqRef.current) {
        setEditLoading(false);
      }
    }
  };

  const handleEdit = async (event, initialTab = 'info') => {
    conflictReloadSeqRef.current += 1;
    setEditTab(initialTab);
    setEditConflict(null);
    setEditSubmitting(false);
    setEditLoadError(null);
    setEditVersion(null);
    const fallbackForm = mapEventToEditForm(event);
    setEditForm(fallbackForm);
    setEditInitialForm(fallbackForm);
    setModalConfig({ isOpen: true, type: 'edit', event });
    loadEventSchedules(event.id);
    await loadEditEvent(event.id);
  };

  const handleAddScheduleItem = async (e) => {
    e.preventDefault();
    if (!newScheduleItem.title?.trim()) {
      showNotification('Vui lòng nhập mục làm việc / tiêu đề', 'error');
      return;
    }
    const event = modalConfig.event;
    if (!event) return;

    setScheduleSubmitting(true);
    try {
      const eventDateStr = event.startDate ? event.startDate.split('T')[0] : new Date().toISOString().split('T')[0];

      let startIso = newScheduleItem.startTime?.includes('T')
        ? new Date(newScheduleItem.startTime).toISOString()
        : new Date(`${eventDateStr}T${newScheduleItem.startTime || '08:00'}:00`).toISOString();

      let endIso = newScheduleItem.endTime?.includes('T')
        ? new Date(newScheduleItem.endTime).toISOString()
        : new Date(`${eventDateStr}T${newScheduleItem.endTime || '09:00'}:00`).toISOString();

      if (new Date(startIso) >= new Date(endIso)) {
        endIso = new Date(new Date(startIso).getTime() + 60 * 60 * 1000).toISOString();
      }

      const payload = {
        title: newScheduleItem.title.trim(),
        description: newScheduleItem.description?.trim() || undefined,
        speaker: newScheduleItem.speaker?.trim() || undefined,
        location: newScheduleItem.location?.trim() || undefined,
        icon: newScheduleItem.icon || 'schedule',
        startTime: startIso,
        endTime: endIso,
        sortOrder: eventSchedules.length,
      };

      const res = await scheduleService.createSchedule(event.id, payload);
      setEventSchedules(prev => [...prev, res.data]);
      showNotification('Đã thêm mục lịch trình mới thành công!', 'success');
      setNewScheduleItem({
        title: '',
        startTime: newScheduleItem.endTime || '09:00',
        endTime: '10:00',
        speaker: '',
        location: '',
        description: '',
        icon: 'schedule',
      });
    } catch (err) {
      const msg = apiErrorMessage(err, 'Không thể tạo mục lịch trình');
      showNotification(msg, 'error');
    } finally {
      setScheduleSubmitting(false);
    }
  };

  const handleDeleteScheduleItem = async (scheduleId) => {
    const event = modalConfig.event;
    if (!event || !scheduleId) return;
    try {
      await scheduleService.deleteSchedule(event.id, scheduleId);
      setEventSchedules(prev => prev.filter(s => s.id !== scheduleId));
      showNotification('Đã xóa mục lịch trình thành công!', 'success');
    } catch (err) {
      const msg = apiErrorMessage(err, 'Không thể xóa mục lịch trình');
      showNotification(msg, 'error');
    }
  };

  const handleDelete = (event) => {
    setModalConfig({ isOpen: true, type: 'delete', event });
  };

  const generateRuleBasedAdvice = (event, sellThroughRate, totalSold, totalCapacity) => {
    if (!event || !event.ticketTypes || event.ticketTypes.length === 0) {
      return {
        title: "💡 Khởi tạo hạng vé để xem gợi ý theo quy tắc",
        text: "Sự kiện hiện chưa được thiết lập hạng vé mở bán. Hãy vào mục chỉnh sửa để thêm các hạng vé và giá bán để hệ thống tổng hợp gợi ý tiếp thị theo quy tắc bán vé."
      };
    }

    let best = event.ticketTypes[0];
    let slowest = event.ticketTypes[0];
    event.ticketTypes.forEach(tt => {
      const pct = tt.totalQuantity > 0 ? (tt.soldQuantity / tt.totalQuantity) : 0;
      const bestPct = best.totalQuantity > 0 ? (best.soldQuantity / best.totalQuantity) : 0;
      const slowestPct = slowest.totalQuantity > 0 ? (slowest.soldQuantity / slowest.totalQuantity) : 0;
      if (pct > bestPct) best = tt;
      if (pct < slowestPct) slowest = tt;
    });

    const bestPct = best.totalQuantity > 0 ? Math.round((best.soldQuantity / best.totalQuantity) * 100) : 0;
    const slowestPct = slowest.totalQuantity > 0 ? Math.round((slowest.soldQuantity / slowest.totalQuantity) * 100) : 0;

    let daysLeft = 0;
    if (event.startDate) {
      const start = new Date(event.startDate);
      const now = new Date();
      const diffTime = start - now;
      daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    }

    const daysLeftText = daysLeft > 0 ? `Chỉ còn ${daysLeft} ngày` : 'Sự kiện đã diễn ra';

    if (sellThroughRate >= 80) {
      return {
        title: "🔥 Đạt hiệu suất bán vé cao (Gợi ý theo quy tắc)",
        text: `Chào nhà tổ chức! Hệ thống ghi nhận sự kiện "${event.name}" đang có sức hút cực kỳ bùng nổ với tỷ lệ lấp đầy tổng thể đạt ${sellThroughRate}%. Hạng vé "${best.name}" là điểm sáng lớn nhất khi đạt tỷ lệ lấp đầy ${bestPct}%. Với thời gian ${daysLeftText.toLowerCase()}, nhu cầu tham dự đang ở mức đỉnh điểm.\n\n👉 Đề xuất chiến lược (theo quy tắc):\n1. Cân nhắc bổ sung thêm 5-10% số lượng vé cho hạng vé "${best.name}" nếu điều kiện địa điểm cho phép.\n2. Gửi ngay Email hướng dẫn check-in và sơ đồ vị trí cho ${totalSold} khách tham dự để đảm bảo khâu vận hành diễn ra mượt mà nhất.`
      };
    } else if (sellThroughRate >= 40) {
      return {
        title: "📈 Tốc độ bán vé ổn định (Gợi ý theo quy tắc)",
        text: `Chào nhà tổ chức! Hệ thống ghi nhận sự kiện "${event.name}" đang duy trì nhịp độ bán vé khá ổn định ở mức ${sellThroughRate}%. Trong đó, hạng vé "${best.name}" đang dẫn đầu doanh thu với tỷ lệ lấp đầy ${bestPct}%. Tuy nhiên, hạng vé "${slowest.name}" đang bán khá chậm (chỉ đạt ${slowestPct}%).\n\n👉 Đề xuất chiến lược (theo quy tắc):\n1. Tạo chiến dịch Email Marketing gửi riêng cho nhóm khách hàng quan tâm sự kiện với ưu đãi giảm giá 10% độc quyền cho hạng vé "${slowest.name}".\n2. Cập nhật banner sự kiện và thêm thông báo "Chỉ còn ${totalCapacity - totalSold} vé cuối cùng" để tạo tâm lý khan hiếm (FOMO) kích thích người mua hành động.`
      };
    } else {
      return {
        title: "💡 Đề xuất đẩy mạnh truyền thông (Gợi ý theo quy tắc)",
        text: `Chào nhà tổ chức! Thống kê bán vé cho thấy sự kiện "${event.name}" đang gặp khó khăn trong việc tiếp cận khách hàng khi tỷ lệ lấp đầy mới đạt ${sellThroughRate}%. Hạng vé "${slowest.name}" có tỷ lệ bán vé rất thấp (${slowestPct}%).\n\n👉 Đề xuất chiến lược (theo quy tắc):\n1. Áp dụng ngay chương trình Flash Sale "Mua 2 Tặng 1" hoặc giảm giá 15% giới hạn trong 24h đối với hạng vé "${slowest.name}".\n2. Đẩy mạnh tiếp cận bằng cách chia sẻ nội dung giới thiệu diễn giả/hoạt động nổi bật của sự kiện lên các hội nhóm cộng đồng liên quan đến lĩnh vực của sự kiện.`
      };
    }
  };

  const handleAnalytics = async (event) => {
    setModalConfig({ isOpen: true, type: 'analytics', event });
    setLoadingAnalytics(true);
    setLoadingAi(true);
    try {
      const res = await eventService.getEvent(event.id);
      setModalConfig(prev => ({
        ...prev,
        event: {
          ...prev.event,
          ticketTypes: res.data.ticketTypes || [],
        }
      }));
      setTimeout(() => {
        setLoadingAi(false);
      }, 1200);
    } catch {
      showNotification('Không thể tải thông tin chi tiết phân tích', 'error');
      setLoadingAi(false);
    } finally {
      setLoadingAnalytics(false);
    }
  };

  const handlePublish = async (event) => {
    try {
      const res = await ticketTypeService.getTicketTypes(event.id);
      const existingTypes = Array.isArray(res.data) ? res.data : [];
      if (existingTypes.length > 0) {
        const publishRes = await eventService.publishEvent(event.id, {});
        setEvents(prev => prev.map(ev => ev.id === event.id ? mapEventFromApi(publishRes.data) : ev));
        showNotification(`Đã mở bán vé cho sự kiện: ${event.name}`, 'success');
        return;
      }
      setTicketTypes([]);
      setModalConfig({ isOpen: true, type: 'setup_tickets', event });
    } catch (err) {
      const msg = apiErrorMessage(err, 'Không thể mở bán vé');
      showNotification(msg, 'error');
    }
  };

  const handleAddTicketType = async (e) => {
    e.preventDefault();
    if (!newTicket.name.trim()) {
      showNotification('Vui lòng nhập tên loại vé', 'error');
      return;
    }
    if (!newTicket.totalQuantity || parseInt(newTicket.totalQuantity) <= 0) {
      showNotification('Số lượng vé phải lớn hơn 0', 'error');
      return;
    }

    try {
      const payload = {
        name: newTicket.name,
        price: newTicket.price ? parseFloat(newTicket.price) : 0,
        totalQuantity: parseInt(newTicket.totalQuantity),
        maxPerOrder: parseInt(newTicket.maxPerOrder || 5),
      };

      const res = await ticketTypeService.createTicketType(modalConfig.event.id, payload);
      setTicketTypes(prev => [...prev, res.data]);
      setNewTicket({ name: '', price: '', totalQuantity: '', maxPerOrder: 5 });
      showNotification('Đã thêm loại vé thành công', 'success');
    } catch (err) {
      const msg = apiErrorMessage(err, 'Không thể tạo loại vé');
      showNotification(msg, 'error');
    }
  };

  const handleDeleteTicketType = async (ticketId) => {
    try {
      await ticketTypeService.deleteTicketType(modalConfig.event.id, ticketId);
      setTicketTypes(prev => prev.filter(tt => tt.id !== ticketId));
      showNotification('Đã xóa loại vé thành công', 'success');
    } catch (err) {
      const msg = apiErrorMessage(err, 'Không thể xóa loại vé');
      showNotification(msg, 'error');
    }
  };

  const handleConfirmPublish = async () => {
    if (ticketTypes.length === 0) {
      showNotification('Vui lòng thêm ít nhất một loại vé để mở bán', 'error');
      return;
    }

    try {
      const res = await eventService.publishEvent(modalConfig.event.id, {});
      setEvents(prev => prev.map(ev => ev.id === modalConfig.event.id ? mapEventFromApi(res.data) : ev));
      showNotification(`Đã xuất bản sự kiện: ${modalConfig.event.name}`, 'success');
      closeModal();
    } catch (err) {
      const msg = apiErrorMessage(err, 'Không thể mở bán vé');
      showNotification(msg, 'error');
    }
  };

  const handleSubmitApproval = async (event) => {
    if (event.hasCoverImage === false) {
      showNotification(MISSING_COVER_MESSAGE, 'error');
      return;
    }
    try {
      const res = await eventService.submitApproval(event.id);
      setEvents(prev => prev.map(ev => ev.id === event.id ? mapEventFromApi(res.data) : ev));
      showNotification(`Đã gửi yêu cầu phê duyệt cho sự kiện: ${event.name}`, 'success');
    } catch (err) {
      const msg = apiErrorMessage(err, 'Không thể gửi yêu cầu phê duyệt');
      showNotification(msg, 'error');
    }
  };

  const closeModal = () => {
    editRequestSeqRef.current += 1;
    conflictReloadSeqRef.current += 1;
    setEditLoading(false);
    setEditLoadError(null);
    setEditVersion(null);
    setEditConflict(null);
    setEditSubmitting(false);
    setModalConfig({ isOpen: false, type: null, event: null });
  };

  const confirmDelete = async () => {
    const { event } = modalConfig;
    try {
      await eventService.deleteEvent(event.id);
      setEvents(prev => prev.filter(ev => ev.id !== event.id));
      showNotification(`Đã xóa sự kiện: ${event.name}`, 'success');
    } catch (err) {
      const msg = apiErrorMessage(err, 'Không thể xóa sự kiện');
      showNotification(msg, 'error');
    }
    closeModal();
  };

  const handleReloadConflictEvent = async () => {
    const event = modalConfig.event;
    if (!event?.id) return;
    const seq = ++conflictReloadSeqRef.current;
    setEditConflict((prev) => ({
      message: prev?.message || VERSION_CONFLICT_MESSAGE,
      fetchedEvent: prev?.fetchedEvent || null,
      reloading: true,
    }));
    try {
      const res = await eventService.getEvent(event.id);
      if (seq !== conflictReloadSeqRef.current) return;
      const freshEvent = res?.data;
      if (parseEventVersion(freshEvent?.version) === null) {
        setEditConflict((prev) => (prev ? { ...prev, reloading: false } : null));
        showNotification('Không thể tải lại dữ liệu sự kiện mới nhất', 'error');
        return;
      }
      setEditConflict({
        message: VERSION_CONFLICT_MESSAGE,
        fetchedEvent: freshEvent,
        reloading: false,
      });
    } catch {
      if (seq !== conflictReloadSeqRef.current) return;
      setEditConflict((prev) => (prev ? { ...prev, reloading: false } : null));
      showNotification('Không thể tải lại dữ liệu sự kiện mới nhất', 'error');
    }
  };

  const handleConfirmReloadConflict = () => {
    const fetched = editConflict?.fetchedEvent;
    if (!fetched) return;
    const parsedVersion = parseEventVersion(fetched.version);
    if (parsedVersion === null) {
      showNotification('Không thể tải lại dữ liệu sự kiện mới nhất', 'error');
      return;
    }
    const freshForm = mapEventToEditForm(fetched);
    setEditForm(freshForm);
    setEditInitialForm(freshForm);
    setEditVersion(parsedVersion);
    setEditLoadError(null);
    setModalConfig((prev) => (prev.event ? { ...prev, event: mapEventFromApi(fetched) } : prev));
    setEvents((prev) => prev.map((ev) => (ev.id === fetched.id ? mapEventFromApi(fetched) : ev)));
    setEditConflict(null);
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    const event = modalConfig.event;
    if (!event?.id || editSubmitting || editLoading || editVersion === null || editVersion === undefined || editLoadError) {
      return;
    }
    if (
      editForm.registrationDeadline &&
      editForm.startDate &&
      new Date(editForm.registrationDeadline).getTime() > new Date(editForm.startDate).getTime()
    ) {
      showNotification('Hạn đăng ký phải trước hoặc bằng thời gian bắt đầu sự kiện', 'error');
      return;
    }
    setEditSubmitting(true);
    try {
      const payload = buildUpdatePayload(editForm, editVersion, {
        baseline: editInitialForm,
        clearableFields: ['description'],
      });
      if (payload.expectedVersion === undefined || payload.expectedVersion === null) {
        return;
      }

      const res = await eventService.updateEvent(event.id, payload);
      const updated = res.data;
      const nextVersion = parseEventVersion(updated?.version) ?? editVersion + 1;
      const nextForm = mapEventToEditForm(updated);
      setEditVersion(nextVersion);
      setEditForm(nextForm);
      setEditInitialForm(nextForm);
      setEditConflict(null);
      setEvents((prev) => prev.map((ev) => (ev.id === event.id ? mapEventFromApi(updated) : ev)));
      showNotification('Đã cập nhật thông tin sự kiện!', 'success');
      closeModal();
    } catch (err) {
      if (isVersionConflict(err)) {
        setEditConflict((prev) => ({
          message: VERSION_CONFLICT_MESSAGE,
          fetchedEvent: prev?.fetchedEvent || null,
          reloading: false,
        }));
        showNotification(VERSION_CONFLICT_MESSAGE, 'error');
      } else {
        const msg = apiErrorMessage(err, 'Không thể cập nhật sự kiện');
        showNotification(msg, 'error');
      }
    } finally {
      setEditSubmitting(false);
    }
  };

  const saveCreate = async (e) => {
    e.preventDefault();
    if (
      createForm.registrationDeadline &&
      createForm.startDate &&
      new Date(createForm.registrationDeadline).getTime() > new Date(createForm.startDate).getTime()
    ) {
      showNotification('Hạn đăng ký phải trước hoặc bằng thời gian bắt đầu sự kiện', 'error');
      return;
    }
    // Keep the legacy modal from bypassing the shared three-step creation flow.
    navigate('/organizer/events/create');
    return;

    /*
    const address = createForm.address.trim();
    if (!address) {
      showNotification('Vui lòng nhập địa chỉ chi tiết', 'error');
      return;
    }

    try {
      let uploadedThumbnailUrl;
      if (thumbnailFile) {
        const uploadResponse = await eventService.uploadEventMedia(thumbnailFile);
        uploadedThumbnailUrl = eventService.resolveMediaUrl(uploadResponse.data.url);
      }
      const payload = {
        title: createForm.title,
        description: createForm.description,
        category: createForm.category || 'OTHER',
        venue: createForm.venue,
        address,
        city: createForm.city,
        startDate: new Date(createForm.startDate).toISOString(),
        endDate: new Date(createForm.endDate).toISOString(),
        registrationDeadline: createForm.registrationDeadline
          ? new Date(createForm.registrationDeadline).toISOString()
          : undefined,
        timezone: createForm.timezone.trim() || undefined,
        latitude: createForm.latitude !== '' ? Number(createForm.latitude) : undefined,
        longitude: createForm.longitude !== '' ? Number(createForm.longitude) : undefined,
        bannerUrl: createForm.bannerUrl || undefined,
        thumbnailUrl: uploadedThumbnailUrl || createForm.bannerUrl || undefined,
        maxAttendees: createForm.maxAttendees ? parseInt(createForm.maxAttendees) : undefined,
        tags: [],
      };
      const res = await eventService.createEvent(payload);
      setEvents(prev => [mapEventFromApi(res.data), ...prev]);
      showNotification('Đã tạo sự kiện thành công!', 'success');
      closeModal();
    } catch (err) {
      const msg = apiErrorMessage(err, 'Không thể tạo sự kiện');
      showNotification(msg, 'error');
    }
    */
  };

  const filteredEvents = events
    .filter(event => {
      if (statusFilter !== 'All' && event.rawStatus !== statusFilter) return false;
      if (dateFilter === 'Tất cả thời gian') return true;
      if (!event.dateObj) return true;
      const now = new Date();
      if (dateFilter === 'Hôm nay') {
        return event.dateObj.getDate() === now.getDate() &&
          event.dateObj.getMonth() === now.getMonth() &&
          event.dateObj.getFullYear() === now.getFullYear();
      }
      if (dateFilter === 'Tháng này') {
        return event.dateObj.getMonth() === now.getMonth() &&
          event.dateObj.getFullYear() === now.getFullYear();
      }
      if (dateFilter === 'Tùy chọn' && startDate && endDate) {
        const start = new Date(startDate);
        const end = new Date(endDate);
        const d = new Date(event.dateObj);
        d.setHours(0, 0, 0, 0);
        start.setHours(0, 0, 0, 0);
        end.setHours(0, 0, 0, 0);
        return d >= start && d <= end;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortOption === 'Mới nhất') {
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      }
      if (sortOption === 'Tên sự kiện (A-Z)') return a.name.localeCompare(b.name);
      if (sortOption === 'Doanh thu cao nhất') return b.rawRevenue - a.rawRevenue;
      if (sortOption === 'Lượt tham gia nhiều nhất') return b.currentAttendees - a.currentAttendees;
      return 0;
    });

  const totalPages = Math.ceil(filteredEvents.length / itemsPerPage);
  const paginatedEvents = filteredEvents.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handlePageChange = (page) => {
    if (page >= 1 && page <= totalPages) setCurrentPage(page);
  };

  const renderStatusBadge = (event) => {
    let bgClass = 'bg-slate-50 text-slate-700 border-slate-200/70';
    let dotClass = 'bg-slate-400';
    let label = event.status;

    if (event.rawStatus === 'DRAFT') {
      if (event.isPendingApproval) {
        bgClass = 'bg-amber-50 text-amber-700 border-amber-200/70';
        dotClass = 'bg-amber-500 animate-pulse';
        label = 'Chờ duyệt';
      } else if (event.isApproved) {
        bgClass = 'bg-sky-50 text-sky-700 border-sky-200/70';
        dotClass = 'bg-sky-500';
        label = 'Đã duyệt';
      } else {
        bgClass = 'bg-slate-50 text-slate-600 border-slate-200/70';
        dotClass = 'bg-slate-400';
        label = 'Bản nháp';
      }
    } else {
      const colors = {
        slate: 'bg-slate-50 text-slate-700 border-slate-200/70',
        emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
        amber: 'bg-amber-50 text-amber-700 border-amber-200/70',
        indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200/70',
        rose: 'bg-rose-50 text-rose-700 border-rose-200/70',
      };
      const dots = {
        slate: 'bg-slate-400',
        emerald: 'bg-emerald-500 animate-pulse',
        amber: 'bg-amber-500',
        indigo: 'bg-indigo-500',
        rose: 'bg-rose-500',
      };
      if (event.rawStatus === 'PUBLISHED' && event.isSalesActive === false) {
        bgClass = 'bg-amber-50 text-amber-700 border-amber-200/70';
        dotClass = 'bg-amber-500';
        label = 'Tạm ngưng';
      } else {
        bgClass = colors[event.statusColor] || colors.slate;
        dotClass = dots[event.statusColor] || dots.slate;
        if (event.status === 'Cancelled' || event.status === 'ĐÃ HỦY' || event.rawStatus === 'CANCELLED') {
          label = 'Đã hủy';
          bgClass = colors.rose;
          dotClass = dots.rose;
        } else if (event.status === 'Completed' || event.status === 'HOÀN THÀNH' || event.rawStatus === 'COMPLETED') {
          label = 'Hoàn thành';
          bgClass = colors.indigo;
          dotClass = dots.indigo;
        } else if (event.status === 'LIVE' || event.rawStatus === 'PUBLISHED' || event.rawStatus === 'ON_SALE') {
          label = 'Đang diễn ra';
          bgClass = colors.emerald;
          dotClass = dots.emerald;
        } else {
          label = event.status;
        }
      }
    }

    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold border whitespace-nowrap ${bgClass}`}>
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}></span>
        <span>{label}</span>
      </span>
    );
  };

  return (
    <div className="p-8 max-w-7xl mx-auto animate-in fade-in duration-700">
      {/* Notification Toast */}
      <AnimatePresence>
        {notification && (
          <Motion.div
            initial={{ opacity: 0, y: -50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -50, scale: 0.95 }}
            className={`fixed top-6 left-1/2 -translate-x-1/2 z-[200] px-8 py-4 rounded-2xl shadow-2xl flex items-center gap-3 ${
              notification.type === 'error' ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
            }`}
          >
            <span className="material-symbols-outlined">
              {notification.type === 'error' ? 'error' : 'check_circle'}
            </span>
            <span className="font-bold text-sm">{notification.message}</span>
          </Motion.div>
        )}
      </AnimatePresence>

      {/* Premium Modal System */}
      <AnimatePresence>
        {modalConfig.isOpen && modalConfig.type !== 'create' && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 sm:p-6">
            <Motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeModal}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />

            <Motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={`relative w-full ${
                modalConfig.type === 'analytics'
                  ? 'max-w-7xl h-[92vh] flex flex-col'
                  : modalConfig.type === 'edit'
                  ? 'max-w-4xl max-h-[90vh] flex flex-col'
                  : modalConfig.type === 'create' || modalConfig.type === 'setup_tickets'
                  ? 'max-w-3xl max-h-[90vh] flex flex-col'
                  : 'max-w-xl flex flex-col'
              } bg-white rounded-[2.5rem] shadow-2xl overflow-hidden transition-all duration-300`}
            >
              {/* Modal Header */}
              <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <div>
                  <h3 className="text-xl font-black font-headline text-slate-900">
                    {modalConfig.type === 'create' && 'Tạo sự kiện mới'}
                    {modalConfig.type === 'edit' && 'Chỉnh sửa Sự kiện'}
                    {modalConfig.type === 'delete' && 'Xác nhận xóa'}
                    {modalConfig.type === 'analytics' && 'Phân tích Sự kiện'}
                    {modalConfig.type === 'setup_tickets' && 'Cấu hình vé & Mở bán'}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    {modalConfig.event ? (
                      <>Sự kiện: <span className="text-primary font-bold">{modalConfig.event.name}</span></>
                    ) : modalConfig.type === 'create' ? (
                      <span className="text-primary font-bold">Điền thông tin sự kiện mới</span>
                    ) : null}
                  </p>
                </div>
                <button onClick={closeModal} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white hover:shadow-md transition-all">
                  <span className="material-symbols-outlined text-slate-400">close</span>
                </button>
              </div>

              {/* Modal Tabs for Edit */}
              {modalConfig.type === 'edit' && (
                <div className="flex border-b border-slate-100 px-8 bg-slate-50/40 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditTab('info')}
                    className={`py-3 px-5 font-bold text-xs uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${
                      editTab === 'info'
                        ? 'border-primary text-primary bg-white shadow-sm rounded-t-2xl'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">edit_note</span>
                    Thông tin sự kiện
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditTab('schedule')}
                    className={`py-3 px-5 font-bold text-xs uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${
                      editTab === 'schedule'
                        ? 'border-primary text-primary bg-white shadow-sm rounded-t-2xl'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">calendar_month</span>
                    Lịch trình sự kiện (Timeline & Agenda)
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      editTab === 'schedule' ? 'bg-primary text-white' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {eventSchedules.length}
                    </span>
                  </button>
                </div>
              )}

              {/* Modal Body */}
              <div className="p-8 flex-1 overflow-y-auto">
                {/* CREATE Modal */}
                {modalConfig.type === 'create' && (
                  <form onSubmit={saveCreate} className="space-y-6">
                    <div className="grid grid-cols-2 gap-6">
                      <div className="space-y-2 col-span-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Tên sự kiện *</label>
                        <input
                          required
                          value={createForm.title}
                          onChange={e => setCreateForm(p => ({ ...p, title: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                      </div>
                      <div className="space-y-2 col-span-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Mô tả *</label>
                        <textarea
                          required
                          rows={3}
                          value={createForm.description}
                          onChange={e => setCreateForm(p => ({ ...p, description: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-none border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700 resize-none"
                        />
                      </div>
                      <div className="space-y-2 col-span-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Danh mục *</label>
                        <select
                          required
                          value={createForm.category}
                          onChange={e => setCreateForm(p => ({ ...p, category: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700 bg-white"
                        >
                          <option value="MUSIC">Âm nhạc</option>
                          <option value="TECH">Công nghệ</option>
                          <option value="FOOD">Ẩm thực</option>
                          <option value="ART">Nghệ thuật</option>
                          <option value="BUSINESS">Kinh doanh</option>
                          <option value="SPORTS">Thể thao</option>
                          <option value="EDUCATION">Giáo dục</option>
                          <option value="ENTERTAINMENT">Giải trí</option>
                          <option value="OTHER">Khác</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Địa điểm *</label>
                        <input
                          required
                          value={createForm.venue}
                          onChange={e => setCreateForm(p => ({ ...p, venue: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Thành phố *</label>
                        <input
                          required
                          value={createForm.city}
                          onChange={e => setCreateForm(p => ({ ...p, city: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                      </div>
                      <div className="space-y-2 col-span-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Địa chỉ chi tiết *</label>
                        <input
                          required
                          value={createForm.address}
                          onChange={e => setCreateForm(p => ({ ...p, address: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Ngày bắt đầu *</label>
                        <input
                          required
                          type="datetime-local"
                          value={createForm.startDate}
                          onChange={e => setCreateForm(p => ({ ...p, startDate: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Ngày kết thúc *</label>
                        <input
                          required
                          type="datetime-local"
                          value={createForm.endDate}
                          onChange={e => setCreateForm(p => ({ ...p, endDate: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                      </div>
                      <div className="space-y-2 col-span-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Hạn chót đăng ký vé (Không bắt buộc)</label>
                        <input
                          type="datetime-local"
                          value={createForm.registrationDeadline}
                          onChange={e => setCreateForm(p => ({ ...p, registrationDeadline: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Số lượng tối đa</label>
                        <input
                          type="number"
                          value={createForm.maxAttendees}
                          onChange={e => setCreateForm(p => ({ ...p, maxAttendees: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">URL Banner</label>
                        <input
                          type="url"
                          value={createForm.bannerUrl}
                          onChange={e => setCreateForm(p => ({ ...p, bannerUrl: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Hình ảnh Thumbnail</label>
                        <input
                          type="file"
                          name="thumbnailFile"
                          accept="image/*"
                          onChange={handleThumbnailChange}
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                        {thumbnailFile && (
                          <p className="text-xs text-slate-500 font-medium">Đã chọn: {thumbnailFile.name}</p>
                        )}
                      </div>
                      {thumbnailPreviewUrl && (
                        <div className="space-y-2">
                          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1 block">Xem trước Thumbnail</span>
                          <img src={thumbnailPreviewUrl} alt="Thumbnail Preview" className="w-full h-32 object-cover rounded-lg border border-slate-100" />
                        </div>
                      )}
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Múi giờ</label>
                        <input
                          value={createForm.timezone}
                          onChange={e => setCreateForm(p => ({ ...p, timezone: e.target.value }))}
                          placeholder="Asia/Ho_Chi_Minh"
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Vĩ độ</label>
                        <input
                          type="number"
                          step="any"
                          value={createForm.latitude}
                          onChange={e => setCreateForm(p => ({ ...p, latitude: e.target.value }))}
                          placeholder="21.0285"
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Kinh độ</label>
                        <input
                          type="number"
                          step="any"
                          value={createForm.longitude}
                          onChange={e => setCreateForm(p => ({ ...p, longitude: e.target.value }))}
                          placeholder="105.8342"
                          className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-3 pt-4">
                      <button type="button" onClick={closeModal} className="px-6 py-2.5 rounded-lg font-bold text-slate-500 hover:bg-slate-100 transition-all">Hủy</button>
                      <button type="submit" className="px-10 py-2.5 rounded-lg bg-primary text-white font-black shadow-lg shadow-indigo-200 hover:shadow-xl hover:translate-y-[-2px] active:scale-95 transition-all">Tạo sự kiện</button>
                    </div>
                  </form>
                )}

                {/* EDIT Modal */}
                {modalConfig.type === 'edit' && editTab === 'info' && (
                  <div className="space-y-6">
                    {editLoading && (
                      <div className="px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-500">
                        Đang đồng bộ dữ liệu sự kiện mới nhất...
                      </div>
                    )}

                    {editLoadError && !editLoading && (
                      <div
                        role="alert"
                        className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 flex flex-wrap items-center justify-between gap-3"
                      >
                        <p className="text-xs sm:text-sm font-bold">{editLoadError}</p>
                        <button
                          type="button"
                          onClick={() => modalConfig.event?.id && loadEditEvent(modalConfig.event.id)}
                          className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition"
                        >
                          Thử tải lại
                        </button>
                      </div>
                    )}

                    {editConflict && (
                      <div
                        role="alert"
                        className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs sm:text-sm font-bold">{editConflict.message}</p>
                          <button
                            type="button"
                            disabled={editConflict.reloading}
                            onClick={handleReloadConflictEvent}
                            className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition disabled:opacity-50"
                          >
                            {editConflict.reloading ? 'Đang tải lại...' : 'Tải lại'}
                          </button>
                        </div>

                        {editConflict.fetchedEvent && (
                          <div className="p-3 rounded-xl bg-white border border-amber-200/80 space-y-2 text-xs text-slate-700">
                            <p className="font-bold text-slate-900">
                              Dữ liệu mới trên hệ thống (phiên bản {editConflict.fetchedEvent.version ?? 0}):
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                              <p><span className="font-bold">Tên:</span> {editConflict.fetchedEvent.title || '—'}</p>
                              <p><span className="font-bold">Địa điểm:</span> {editConflict.fetchedEvent.venue || '—'}</p>
                              <p><span className="font-bold">Bắt đầu:</span> {editConflict.fetchedEvent.startDate ? toLocalISOString(editConflict.fetchedEvent.startDate).replace('T', ' ') : '—'}</p>
                              <p><span className="font-bold">Kết thúc:</span> {editConflict.fetchedEvent.endDate ? toLocalISOString(editConflict.fetchedEvent.endDate).replace('T', ' ') : '—'}</p>
                            </div>
                            {editConflict.fetchedEvent.description && (
                              <p className="text-[11px] text-slate-600 line-clamp-2">
                                <span className="font-bold">Mô tả:</span> {editConflict.fetchedEvent.description}
                              </p>
                            )}
                            <p className="text-[11px] text-amber-800 font-semibold">
                              Nội dung bạn đang nhập vẫn được giữ nguyên. Xác nhận nếu muốn thay thế bằng dữ liệu mới này:
                            </p>
                            <div className="flex flex-wrap gap-2 pt-1">
                              <button
                                type="button"
                                onClick={handleConfirmReloadConflict}
                                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                              >
                                Xác nhận tải lại (bỏ thay đổi đang nhập)
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <form onSubmit={saveEdit} className="space-y-6">
                      <fieldset
                        disabled={editLoading || editVersion === null || Boolean(editLoadError)}
                        className="grid grid-cols-2 gap-6 disabled:opacity-60"
                      >
                        <div className="space-y-2 col-span-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Tên sự kiện</label>
                          <input
                            name="title"
                            value={editForm.title}
                            onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))}
                            className="w-full px-4 py-2.5 rounded-none border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                          />
                        </div>
                        <div className="space-y-2 col-span-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Mô tả</label>
                          <textarea
                            name="description"
                            rows={3}
                            value={editForm.description}
                            onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                            className="w-full px-4 py-2.5 rounded-none border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700 resize-none"
                          />
                        </div>
                        <div className="space-y-2 col-span-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Danh mục</label>
                          <select
                            name="category"
                            value={editForm.category}
                            onChange={(e) => setEditForm((p) => ({ ...p, category: e.target.value }))}
                            className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700 bg-white"
                          >
                            <option value="MUSIC">Âm nhạc</option>
                            <option value="TECH">Công nghệ</option>
                            <option value="FOOD">Ẩm thực</option>
                            <option value="ART">Nghệ thuật</option>
                            <option value="BUSINESS">Kinh doanh</option>
                            <option value="SPORTS">Thể thao</option>
                            <option value="EDUCATION">Giáo dục</option>
                            <option value="ENTERTAINMENT">Giải trí</option>
                            <option value="OTHER">Khác</option>
                          </select>
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Địa điểm</label>
                          <input
                            name="venue"
                            value={editForm.venue}
                            onChange={(e) => setEditForm((p) => ({ ...p, venue: e.target.value }))}
                            className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Thành phố</label>
                          <input
                            name="city"
                            value={editForm.city}
                            onChange={(e) => setEditForm((p) => ({ ...p, city: e.target.value }))}
                            className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                          />
                        </div>
                        <div className="space-y-2 col-span-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Địa chỉ chi tiết</label>
                          <input
                            name="address"
                            value={editForm.address}
                            onChange={(e) => setEditForm((p) => ({ ...p, address: e.target.value }))}
                            className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Ngày bắt đầu</label>
                          <input
                            name="startDate"
                            type="datetime-local"
                            value={editForm.startDate}
                            onChange={(e) => setEditForm((p) => ({ ...p, startDate: e.target.value }))}
                            className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Ngày kết thúc</label>
                          <input
                            name="endDate"
                            type="datetime-local"
                            value={editForm.endDate}
                            onChange={(e) => setEditForm((p) => ({ ...p, endDate: e.target.value }))}
                            className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                          />
                        </div>
                        <div className="space-y-2">
                          <label htmlFor="edit-registration-deadline" className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Hạn chót đăng ký vé (Không bắt buộc)</label>
                          <input
                            id="edit-registration-deadline"
                            name="registrationDeadline"
                            type="datetime-local"
                            value={editForm.registrationDeadline}
                            onChange={(e) => setEditForm((p) => ({ ...p, registrationDeadline: e.target.value }))}
                            className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">URL Banner</label>
                          <input
                            name="bannerUrl"
                            value={editForm.bannerUrl}
                            onChange={(e) => setEditForm((p) => ({ ...p, bannerUrl: e.target.value }))}
                            className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Số lượng tối đa</label>
                          <input
                            name="maxAttendees"
                            type="number"
                            value={editForm.maxAttendees}
                            onChange={(e) => setEditForm((p) => ({ ...p, maxAttendees: e.target.value }))}
                            className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-700"
                          />
                        </div>
                      </fieldset>
                      <div className="flex justify-end gap-3 pt-4">
                        <button type="button" onClick={closeModal} className="px-6 py-2.5 rounded-lg font-bold text-slate-500 hover:bg-slate-100 transition-all">Hủy</button>
                        <button
                          type="submit"
                          disabled={editSubmitting || editLoading || editVersion === null || Boolean(editLoadError)}
                          className="px-10 py-2.5 rounded-lg bg-primary text-white font-black shadow-lg shadow-indigo-200 hover:shadow-xl hover:translate-y-[-2px] active:scale-95 transition-all disabled:opacity-50"
                        >
                          {editSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* EDIT Modal - Tab 2: Event Schedules & Timeline */}
                {modalConfig.type === 'edit' && editTab === 'schedule' && (
                  <div className="space-y-6">
                    {/* Header info & quick template action */}
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100/80">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                          <span className="material-symbols-outlined">schedule</span>
                        </div>
                        <div>
                          <h4 className="text-sm font-black text-slate-800">
                            Lịch trình & Mục làm việc ({eventSchedules.length} mốc thời gian)
                          </h4>
                          <p className="text-xs text-slate-500">
                            Các mốc thời gian này sẽ hiển thị trực tiếp cho Guest và Khách tham dự trên trang chi tiết sự kiện.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Schedule List */}
                    <div className="space-y-3">
                      <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                        Danh sách các mốc thời gian đã tạo
                      </h5>

                      {loadingSchedules ? (
                        <div className="py-12 flex flex-col justify-center items-center text-slate-400 gap-2">
                          <span className="material-symbols-outlined text-3xl animate-spin">progress_activity</span>
                          <span className="text-xs font-bold">Đang tải lịch trình...</span>
                        </div>
                      ) : eventSchedules.length === 0 ? (
                        <div className="py-10 text-center bg-slate-50/80 rounded-2xl border-2 border-dashed border-slate-200 text-slate-400 text-xs font-bold flex flex-col items-center gap-2">
                          <span className="material-symbols-outlined text-3xl text-slate-300">calendar_today</span>
                          Chưa có mốc lịch trình nào được thiết lập cho sự kiện này.
                        </div>
                      ) : (
                        <div className="space-y-3 max-h-[280px] overflow-y-auto pr-1">
                          {eventSchedules.map((item, idx) => (
                            <div
                              key={item.id || idx}
                              className="p-4 rounded-2xl bg-white border border-slate-100 shadow-sm hover:shadow-md hover:border-slate-200 transition-all flex items-start justify-between gap-4 group"
                            >
                              <div className="flex items-start gap-3 flex-1 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-50 to-indigo-100 text-primary border border-indigo-200/50 flex items-center justify-center shrink-0 mt-0.5">
                                  <span className="material-symbols-outlined text-[20px]">
                                    {item.icon || 'schedule'}
                                  </span>
                                </div>
                                <div className="space-y-1 flex-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100 text-xs font-black">
                                      {formatScheduleTime(item.startTime)} - {formatScheduleTime(item.endTime)}
                                    </span>
                                    <h6 className="font-bold text-slate-900 text-sm truncate">
                                      {item.title}
                                    </h6>
                                  </div>
                                  {item.description && (
                                    <p className="text-xs text-slate-500 line-clamp-2">
                                      {item.description}
                                    </p>
                                  )}
                                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-bold text-slate-400">
                                    {item.speaker && (
                                      <span className="flex items-center gap-1 text-indigo-600 bg-indigo-50/50 px-2 py-0.5 rounded-md">
                                        <span className="material-symbols-outlined text-[14px]">person</span>
                                        {item.speaker}
                                      </span>
                                    )}
                                    {item.location && (
                                      <span className="flex items-center gap-1 text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                                        <span className="material-symbols-outlined text-[14px]">location_on</span>
                                        {item.location}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeleteScheduleItem(item.id)}
                                className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors shrink-0"
                                title="Xóa mốc lịch trình"
                              >
                                <span className="material-symbols-outlined text-[18px]">delete</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Add Schedule Form */}
                    <form onSubmit={handleAddScheduleItem} className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-4">
                      <div className="flex items-center justify-between">
                        <h5 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-base text-primary">add_task</span>
                          Thêm mốc thời gian & mục làm việc mới
                        </h5>
                        <span className="text-[10px] font-bold text-slate-400">Điền thông tin và bấm "Thêm vào lịch trình"</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="space-y-1">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Giờ bắt đầu *</label>
                          <input
                            type="time"
                            required
                            value={newScheduleItem.startTime}
                            onChange={(e) => setNewScheduleItem(p => ({ ...p, startTime: e.target.value }))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-800 bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Giờ kết thúc *</label>
                          <input
                            type="time"
                            required
                            value={newScheduleItem.endTime}
                            onChange={(e) => setNewScheduleItem(p => ({ ...p, endTime: e.target.value }))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-800 bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                          />
                        </div>
                        <div className="space-y-1 sm:col-span-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Mục làm việc / Tiêu đề *</label>
                          <input
                            type="text"
                            required
                            placeholder="Vd: Check-in, Khai mạc, Thuyết trình..."
                            value={newScheduleItem.title}
                            onChange={(e) => setNewScheduleItem(p => ({ ...p, title: e.target.value }))}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Diễn giả / Người phụ trách</label>
                          <input
                            type="text"
                            placeholder="Vd: TS. Nguyễn Văn A, Ban tổ chức..."
                            value={newScheduleItem.speaker}
                            onChange={(e) => setNewScheduleItem(p => ({ ...p, speaker: e.target.value }))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-800 bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Địa điểm / Phòng / Sân khấu</label>
                          <input
                            type="text"
                            placeholder="Vd: Hội trường lớn, Sảnh A..."
                            value={newScheduleItem.location}
                            onChange={(e) => setNewScheduleItem(p => ({ ...p, location: e.target.value }))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-800 bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                          />
                        </div>
                      </div>

                      {/* Icon selector pills */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Biểu tượng gợi ý</label>
                        <div className="flex flex-wrap gap-2">
                          {[
                            { id: 'schedule', label: 'Chung' },
                            { id: 'how_to_reg', label: 'Check-in' },
                            { id: 'campaign', label: 'Khai mạc' },
                            { id: 'groups', label: 'Thuyết trình' },
                            { id: 'coffee', label: 'Tiệc trà' },
                            { id: 'restaurant', label: 'Ăn trưa' },
                            { id: 'handshake', label: 'Giao lưu' },
                            { id: 'mic', label: 'Diễn giả' },
                            { id: 'military_tech', label: 'Trao giải' },
                            { id: 'celebration', label: 'Bế mạc' }
                          ].map(ic => (
                            <button
                              key={ic.id}
                              type="button"
                              onClick={() => setNewScheduleItem(p => ({ ...p, icon: ic.id }))}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
                                newScheduleItem.icon === ic.id
                                  ? 'bg-primary text-white shadow-sm'
                                  : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[15px]">{ic.id}</span>
                              {ic.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Mô tả chi tiết / Ghi chú</label>
                        <textarea
                          rows={2}
                          placeholder="Mô tả nội dung công việc diễn ra trong mốc thời gian này..."
                          value={newScheduleItem.description}
                          onChange={(e) => setNewScheduleItem(p => ({ ...p, description: e.target.value }))}
                          className="w-full px-3 py-2 rounded-none border border-slate-200 text-xs font-bold text-slate-800 bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none resize-none"
                        />
                      </div>

                      <div className="flex justify-end pt-2">
                        <button
                          type="submit"
                          disabled={scheduleSubmitting}
                          className="px-6 py-2.5 rounded-xl bg-primary text-white text-xs font-black shadow-md hover:brightness-110 active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[16px]">add</span>
                          Thêm vào lịch trình
                        </button>
                      </div>
                    </form>

                    <div className="flex justify-end pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={closeModal}
                        className="px-8 py-2.5 rounded-xl bg-slate-900 text-white font-black text-xs hover:bg-slate-800 transition-all"
                      >
                        Hoàn tất & Đóng
                      </button>
                    </div>
                  </div>
                )}

                {/* SETUP TICKETS Modal */}
                {modalConfig.type === 'setup_tickets' && (
                  <div className="space-y-6">
                    <div className="bg-slate-50 p-5 rounded-[2rem] border border-slate-100/80 flex items-center gap-4">
                      <div className="h-16 w-24 rounded-2xl overflow-hidden shrink-0 border border-slate-200 shadow-sm">
                        <img alt={modalConfig.event?.name} className="w-full h-full object-cover" src={modalConfig.event?.image} />
                      </div>
                      <div>
                        <h4 className="font-black text-slate-800 text-base">{modalConfig.event?.name}</h4>
                        <p className="text-xs text-slate-500 mt-1.5 flex items-center gap-1 font-medium">
                          <span className="material-symbols-outlined text-[16px] text-slate-400">location_on</span>
                          {modalConfig.event?.location}
                        </p>
                      </div>
                    </div>

                    {/* Ticket List */}
                    <div className="space-y-3">
                      <h4 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5 ml-1">
                        <span className="material-symbols-outlined text-base text-primary">local_activity</span>
                        Hạng vé hiện tại ({ticketTypes.length})
                      </h4>

                      {setupTicketsLoading ? (
                        <div className="py-12 flex flex-col justify-center items-center text-slate-400 gap-2">
                          <span className="material-symbols-outlined text-3xl animate-spin">progress_activity</span>
                          <span className="text-xs font-bold">Đang tải cấu hình vé...</span>
                        </div>
                      ) : ticketTypes.length === 0 ? (
                        <div className="py-10 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200/80 text-slate-400 text-xs font-semibold">
                          Chưa có loại vé nào. Vui lòng thêm ít nhất một hạng vé ở form bên dưới.
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                          {ticketTypes.map((tt) => (
                            <div key={tt.id} className="flex items-center justify-between p-4 bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md hover:border-slate-200 transition-all">
                              <div>
                                <p className="font-bold text-slate-800 text-sm">{tt.name}</p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[11px] text-slate-500 font-bold">
                                  <span className="flex items-center gap-0.5 text-primary">
                                    <span className="material-symbols-outlined text-[14px]">payments</span>
                                    {tt.price === 0 ? 'Miễn phí' : new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(tt.price)}
                                  </span>
                                  <span className="text-slate-300">•</span>
                                  <span className="flex items-center gap-0.5 text-emerald-600">
                                    <span className="material-symbols-outlined text-[14px]">inventory_2</span>
                                    Số lượng: {tt.totalQuantity}
                                  </span>
                                  <span className="text-slate-300">•</span>
                                  <span className="flex items-center gap-0.5 text-amber-600">
                                    <span className="material-symbols-outlined text-[14px]">lock_clock</span>
                                    Tối đa/đơn: {tt.maxPerOrder}
                                  </span>
                                </div>
                              </div>
                              <button
                                onClick={() => handleDeleteTicketType(tt.id)}
                                className="w-8 h-8 flex items-center justify-center text-rose-500 hover:bg-rose-50 rounded-xl transition-all active:scale-90"
                                title="Xóa hạng vé"
                              >
                                <span className="material-symbols-outlined text-lg">delete</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Add New Ticket Type Form */}
                    <form onSubmit={handleAddTicketType} className="border-t border-slate-100 pt-5 space-y-4">
                      <h4 className="text-xs font-black uppercase tracking-widest text-slate-400 ml-1">Thêm hạng vé mới</h4>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5 col-span-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Tên hạng vé *</label>
                          <input
                            required
                            placeholder="Ví dụ: Vé Phổ Thông, Vé VIP..."
                            value={newTicket.name}
                            onChange={e => setNewTicket(p => ({ ...p, name: e.target.value }))}
                            className="w-full px-5 py-3 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all text-xs font-bold text-slate-700"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Giá vé (VND - Để trống nếu Miễn phí)</label>
                          <input
                            type="number"
                            placeholder="0 (Miễn phí)"
                            value={newTicket.price}
                            onChange={e => setNewTicket(p => ({ ...p, price: e.target.value }))}
                            className="w-full px-5 py-3 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all text-xs font-bold text-slate-700"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Tổng số lượng vé *</label>
                          <input
                            required
                            type="number"
                            placeholder="Ví dụ: 100, 500..."
                            value={newTicket.totalQuantity}
                            onChange={e => setNewTicket(p => ({ ...p, totalQuantity: e.target.value }))}
                            className="w-full px-5 py-3 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all text-xs font-bold text-slate-700"
                          />
                        </div>
                        <div className="space-y-1.5 col-span-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Tối đa mua mỗi đơn hàng</label>
                          <input
                            type="number"
                            placeholder="Mặc định: 5 vé"
                            value={newTicket.maxPerOrder}
                            onChange={e => setNewTicket(p => ({ ...p, maxPerOrder: e.target.value }))}
                            className="w-full px-5 py-3 rounded-lg border border-slate-200 focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all text-xs font-bold text-slate-700"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end pt-1">
                        <button
                          type="submit"
                          className="flex items-center gap-1.5 px-6 py-3 rounded-2xl bg-indigo-50 text-primary hover:bg-primary hover:text-white font-black text-xs transition-all active:scale-95 shadow-sm"
                        >
                          <span className="material-symbols-outlined text-base">add</span>
                          Thêm hạng vé
                        </button>
                      </div>
                    </form>

                    <div className="flex justify-end gap-3 pt-5 border-t border-slate-100">
                      <button type="button" onClick={closeModal} className="px-6 py-3 rounded-2xl font-bold text-slate-500 hover:bg-slate-100 transition-all text-xs">Hủy</button>
                      <button
                        type="button"
                        onClick={handleConfirmPublish}
                        disabled={ticketTypes.length === 0}
                        className="px-8 py-3 rounded-2xl bg-emerald-600 text-white font-black shadow-lg shadow-emerald-200 hover:shadow-xl hover:translate-y-[-2px] disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none transition-all text-xs"
                      >
                        Xác nhận & Mở bán vé
                      </button>
                    </div>
                  </div>
                )}

                {/* DELETE Modal */}
                {modalConfig.type === 'delete' && (
                  <div className="text-center space-y-6">
                    <div className="w-20 h-20 bg-rose-50 rounded-full flex items-center justify-center mx-auto">
                      <span className="material-symbols-outlined text-rose-500 text-4xl">delete_forever</span>
                    </div>
                    <div className="space-y-2">
                      <p className="text-slate-600 font-medium text-lg leading-relaxed px-10">
                        Hành động này không thể hoàn tác. Bạn có chắc chắn muốn xóa sự kiện <span className="font-black text-slate-900">&ldquo;{modalConfig.event?.name}&rdquo;</span>?
                      </p>
                    </div>
                    <div className="flex justify-center gap-4 pt-4">
                      <button onClick={closeModal} className="px-8 py-3 rounded-2xl font-bold text-slate-500 hover:bg-slate-100 transition-all border border-slate-100">Quay lại</button>
                      <button onClick={confirmDelete} className="px-8 py-3 rounded-2xl bg-rose-500 text-white font-black shadow-lg shadow-rose-200 hover:bg-rose-600 active:scale-95 transition-all">Xác nhận xóa</button>
                    </div>
                  </div>
                )}

                {/* ANALYTICS Modal */}
                {modalConfig.type === 'analytics' && (() => {
                  const totalCapacity = modalConfig.event?.ticketTypes?.reduce((acc, tt) => acc + (tt.totalQuantity || 0), 0) || 0;
                  const totalSold = modalConfig.event?.ticketTypes?.reduce((acc, tt) => acc + (tt.soldQuantity || 0), 0) || 0;
                  const sellThroughRate = totalCapacity > 0 ? Math.round((totalSold / totalCapacity) * 100) : 0;

                  return (
                    <div className="space-y-6">
                      {loadingAnalytics ? (
                        <div className="h-64 flex flex-col items-center justify-center text-slate-400 gap-3">
                          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                          <p className="text-sm font-semibold text-slate-500">Đang tải phân tích dữ liệu sự kiện...</p>
                        </div>
                      ) : (
                        <div className="space-y-6">
                          {/* Summary Metrics */}
                          <div className="grid grid-cols-3 gap-4">
                            <div className="p-4 bg-indigo-50/50 rounded-3xl border border-indigo-100 text-center relative overflow-hidden">
                              <span className="material-symbols-outlined text-indigo-400 absolute right-4 top-4 text-sm opacity-60">group</span>
                              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Vé đã bán</p>
                              <p className="text-xl font-black text-primary">{totalSold} <span className="text-[10px] font-bold text-slate-400">/ {totalCapacity}</span></p>
                              <div className="mt-2 bg-indigo-100 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-primary h-full rounded-full transition-all duration-500" style={{ width: `${sellThroughRate}%` }}></div>
                              </div>
                            </div>
                            <div className="p-4 bg-emerald-50/40 rounded-3xl border border-emerald-100 text-center relative overflow-hidden">
                              <span className="material-symbols-outlined text-emerald-400 absolute right-4 top-4 text-sm opacity-60">payments</span>
                              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Doanh thu</p>
                              <p className="text-xl font-black text-emerald-600">{modalConfig.event?.revenue || '0 ₫'}</p>
                              <p className="text-[9px] text-slate-400 font-bold mt-1 uppercase tracking-wider">Hiệu suất: {sellThroughRate}%</p>
                            </div>
                            <div className="p-4 bg-amber-50/50 rounded-3xl border border-amber-100 text-center relative overflow-hidden">
                              <span className="material-symbols-outlined text-amber-400 absolute right-4 top-4 text-sm opacity-60">sentiment_satisfied</span>
                              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Hài lòng</p>
                              <p className="text-xl font-black text-amber-500">96%</p>
                              <p className="text-[9px] text-slate-400 font-bold mt-1 uppercase tracking-wider">Cực kỳ tích cực</p>
                            </div>
                          </div>

                          {/* Ring Chart & Breakdown details */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50 p-6 rounded-3xl border border-slate-100 flex-1 min-h-0">
                            {/* Visual Progress ring */}
                            <div className="flex flex-col items-center justify-center p-6 bg-white rounded-2xl border border-slate-100 shadow-sm">
                              <div className="relative flex items-center justify-center w-56 h-56">
                                <svg className="w-56 h-56 transform -rotate-90">
                                  <circle
                                    className="text-slate-50"
                                    strokeWidth="12"
                                    stroke="currentColor"
                                    fill="transparent"
                                    r="76"
                                    cx="112"
                                    cy="112"
                                  />
                                  <circle
                                    className="text-primary transition-all duration-1000 ease-out"
                                    strokeWidth="12"
                                    strokeDasharray="478"
                                    strokeDashoffset={478 - (478 * sellThroughRate) / 100}
                                    strokeLinecap="round"
                                    stroke="currentColor"
                                    fill="transparent"
                                    r="76"
                                    cx="112"
                                    cy="112"
                                  />
                                </svg>
                                <div className="absolute text-center">
                                  <span className="text-4xl font-black text-slate-800">{sellThroughRate}%</span>
                                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Đã lấp đầy</p>
                                </div>
                              </div>

                              {/* Colored Dots Indicators */}
                              <div className="flex gap-4 mt-6 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                <div className="flex items-center gap-1.5">
                                  <span className="w-2.5 h-2.5 rounded-full bg-primary inline-block"></span>
                                  <span>Đã bán ({totalSold})</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <span className="w-2.5 h-2.5 rounded-full bg-slate-150 border border-slate-300 inline-block"></span>
                                  <span>Còn trống ({totalCapacity - totalSold})</span>
                                </div>
                              </div>
                            </div>

                            {/* Ticket types breakdown */}
                            <div className="space-y-4 flex flex-col min-h-0">
                              <h4 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                                <span className="material-symbols-outlined text-sm">confirmation_number</span>
                                Cơ cấu vé bán ({modalConfig.event?.ticketTypes?.length || 0})
                              </h4>
                              <div className="space-y-3 overflow-y-auto pr-1 flex-1 max-h-[22rem]">
                                {modalConfig.event?.ticketTypes && modalConfig.event.ticketTypes.length > 0 ? (
                                  modalConfig.event.ticketTypes.map((tt, i) => {
                                    const pct = tt.totalQuantity > 0 ? Math.round((tt.soldQuantity / tt.totalQuantity) * 100) : 0;
                                    const ticketRevenue = (tt.price || 0) * (tt.soldQuantity || 0);
                                    const formattedRev = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(ticketRevenue);
                                    return (
                                      <div key={i} className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm space-y-2 hover:border-primary/20 transition-colors">
                                        <div className="flex justify-between items-start">
                                          <div>
                                            <p className="text-xs font-black text-slate-800">{tt.name}</p>
                                            <p className="text-[10px] text-slate-400 font-bold mt-0.5">{new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(tt.price)}</p>
                                          </div>
                                          <div className="text-right">
                                            <p className="text-xs font-black text-primary">{tt.soldQuantity} / {tt.totalQuantity}</p>
                                            <p className="text-[10px] text-emerald-600 font-bold mt-0.5">{formattedRev}</p>
                                          </div>
                                        </div>
                                        <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                          <div className="bg-primary h-full rounded-full" style={{ width: `${pct}%` }}></div>
                                        </div>
                                      </div>
                                    );
                                  })
                                ) : (
                                  <div className="text-center py-10 text-slate-400 text-xs font-bold uppercase tracking-widest">Sự kiện chưa thiết lập hạng vé</div>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Rule-based Advice Panel */}
                          {loadingAi ? (
                            <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/20 text-slate-100 flex flex-col items-center justify-center gap-3 relative overflow-hidden h-32 shadow-xl shadow-indigo-950/10">
                              <div className="flex items-center gap-2.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-ping"></span>
                                <span className="text-xs font-black uppercase tracking-widest text-indigo-300 flex items-center gap-1.5">
                                  <span className="material-symbols-outlined text-sm animate-spin">sync</span>
                                  Gợi ý theo quy tắc
                                </span>
                              </div>
                              <p className="text-[11px] font-bold text-slate-400 animate-pulse">Đang tính toán số liệu vé & tổng hợp gợi ý theo quy tắc...</p>
                            </div>
                          ) : (() => {
                            const advice = generateRuleBasedAdvice(modalConfig.event, sellThroughRate, totalSold, totalCapacity);
                            return (
                              <div className="p-6 rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/30 text-slate-100 shadow-xl shadow-indigo-500/10 flex gap-5 items-start relative overflow-hidden group">
                                <div className="absolute -right-16 -top-16 w-36 h-36 bg-primary/10 rounded-full blur-3xl group-hover:bg-primary/20 transition-all duration-500"></div>
                                <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center shrink-0 shadow-lg text-indigo-400">
                                  <span className="material-symbols-outlined text-2xl animate-pulse">lightbulb</span>
                                </div>
                                <div className="space-y-2 flex-1">
                                  <div className="flex justify-between items-center">
                                    <h5 className="text-sm font-black uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                                      {advice.title}
                                    </h5>
                                    <span className="px-2 py-0.5 rounded-md text-[8px] font-black uppercase tracking-widest bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 animate-pulse">
                                      Gợi ý theo quy tắc
                                    </span>
                                  </div>
                                  <p className="text-xs font-bold text-slate-300 leading-relaxed whitespace-pre-line">
                                    {advice.text}
                                  </p>
                                  <div className="pt-2 border-t border-indigo-500/20 flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                                    <span className="material-symbols-outlined text-xs text-indigo-400">info</span>
                                    <span>Lưu ý: Các gợi ý được tính toán tự động dựa trên quy tắc bán vé.</span>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}

                          {/* Close button */}
                          <div className="flex justify-center pt-2">
                            <button onClick={closeModal} className="px-12 py-3.5 rounded-2xl bg-slate-900 text-white font-black hover:bg-slate-800 transition-all shadow-lg active:scale-95">Đóng phân tích</button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Page Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Danh sách Sự kiện
          </h1>
          <p className="text-slate-500 text-xs sm:text-sm font-medium mt-1">
            Quản lý và theo dõi hiệu suất các sự kiện của bạn.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <CreateEventMenu
            label="Tạo sự kiện mới"
            icon={<Plus className="w-4 h-4" />}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white rounded-xl text-xs font-bold transition shadow-md shadow-indigo-600/20 active:scale-95 cursor-pointer"
          />
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <StatCard
          title="Tổng số sự kiện"
          value={events.length.toString()}
          icon={CalendarCheck}
          iconBg="bg-sky-50"
          iconColor="text-sky-600"
        />
        <StatCard
          title="Sự kiện đang chạy"
          value={events.filter(e => e.status === 'Live' || e.status === 'Ongoing').length.toString()}
          trend="up"
          icon={Calendar}
          iconBg="bg-indigo-50"
          iconColor="text-indigo-600"
        />
        <StatCard
          title="Tổng khách mời"
          value={events.reduce((sum, e) => sum + (e.currentAttendees || 0), 0).toLocaleString('vi-VN')}
          icon={Users}
          iconBg="bg-purple-50"
          iconColor="text-purple-600"
        />
        <StatCard
          title="Doanh thu dự kiến"
          value={`${events.reduce((sum, e) => sum + (e.rawRevenue || 0), 0).toLocaleString('vi-VN')} đ`}
          trend="up"
          icon={DollarSign}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
        />
      </div>

      {/* Filters Area */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          {/* Status Filter Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsFilterOpen(!isFilterOpen)}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium border transition-all ${statusFilter !== 'All' ? 'bg-primary text-white border-primary' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
            >
              <span className="material-symbols-outlined text-sm">filter_list</span>
              {STATUS_LABELS[statusFilter] || statusFilter}
            </button>

            <AnimatePresence>
              {isFilterOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setIsFilterOpen(false)}></div>
                  <Motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute left-0 mt-2 w-48 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-20 overflow-hidden"
                  >
                    {STATUS_FILTERS.map((status) => (
                      <button
                        key={status}
                        onClick={() => {
                          setStatusFilter(status);
                          setIsFilterOpen(false);
                        }}
                        className={`w-full text-left px-4 py-2.5 text-sm font-semibold transition-colors ${statusFilter === status ? 'text-primary bg-indigo-50/50' : 'text-slate-600 hover:bg-slate-50'}`}
                      >
                        {STATUS_LABELS[status] || status}
                      </button>
                    ))}
                  </Motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          {/* Date Filter Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsDateOpen(!isDateOpen)}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium border transition-all ${dateFilter !== 'Tất cả thời gian' ? 'bg-primary text-white border-primary' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
            >
              <span className="material-symbols-outlined text-sm">calendar_today</span>
              {dateFilter}
            </button>

            <AnimatePresence>
              {isDateOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setIsDateOpen(false)}></div>
                  <Motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute left-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-slate-100 p-4 z-20 overflow-hidden"
                  >
                    <div className="space-y-1 mb-4">
                      {['Tất cả thời gian', 'Hôm nay', 'Tháng này', 'Tùy chọn'].map((range) => (
                        <button
                          key={range}
                          onClick={() => {
                            setDateFilter(range);
                            if (range !== 'Tùy chọn') {
                              setIsDateOpen(false);
                              setStartDate('');
                              setEndDate('');
                            }
                          }}
                          className={`w-full text-left px-3 py-2 text-sm font-semibold transition-colors rounded-lg ${dateFilter === range ? 'text-primary bg-indigo-50/50' : 'text-slate-600 hover:bg-slate-50'}`}
                        >
                          {range}
                        </button>
                      ))}
                    </div>

                    <AnimatePresence>
                      {dateFilter === 'Tùy chọn' && (
                        <Motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="space-y-3 pt-3 border-t border-slate-100 overflow-hidden"
                        >
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Từ ngày</label>
                            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Đến ngày</label>
                            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all" />
                          </div>
                        </Motion.div>
                      )}
                    </AnimatePresence>
                  </Motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Sort Dropdown */}
        <div className="relative group">
          <button
            onClick={() => setIsSortOpen(!isSortOpen)}
            className="flex items-center gap-2.5 bg-white px-4 py-2 rounded-full border border-slate-200 shadow-sm hover:border-primary/30 hover:bg-slate-50 transition-all text-sm font-medium"
          >
            <span className="material-symbols-outlined text-sm text-slate-400">sort</span>
            <span className="text-slate-500 whitespace-nowrap">Sắp xếp:</span>
            <span className="font-bold text-slate-900 truncate">{sortOption}</span>
            <span className={`material-symbols-outlined text-slate-400 text-sm transition-transform duration-300 ${isSortOpen ? 'rotate-180' : ''}`}>expand_more</span>
          </button>

          <AnimatePresence>
            {isSortOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setIsSortOpen(false)}></div>
                <Motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-20 overflow-hidden"
                >
                  {[
                    { label: 'Mới nhất', value: 'newest' },
                    { label: 'Tên sự kiện (A-Z)', value: 'az' },
                    { label: 'Doanh thu cao nhất', value: 'revenue' },
                    { label: 'Lượt tham gia nhiều nhất', value: 'attendance' },
                  ].map((option) => (
                    <button
                      key={option.value}
                      onClick={() => {
                        setSortOption(option.label);
                        setIsSortOpen(false);
                      }}
                      className={`w-full text-left px-4 py-3 text-sm font-semibold transition-colors flex items-center justify-between group/item ${sortOption === option.label ? 'text-primary bg-indigo-50/50' : 'text-slate-600 hover:bg-slate-50'}`}
                    >
                      {option.label}
                      {sortOption === option.label && (
                        <span className="material-symbols-outlined text-sm">check</span>
                      )}
                    </button>
                  ))}
                </Motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Large Data Table */}
      <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-slate-100 min-h-[715px] flex flex-col">
        <div className="w-full flex-1">
          {loading ? (
            <div className="flex items-center justify-center h-[400px]">
              <div className="flex flex-col items-center gap-4 text-slate-400">
                <span className="material-symbols-outlined text-5xl animate-spin">progress_activity</span>
                <p className="text-sm font-bold">Đang tải sự kiện...</p>
              </div>
            </div>
          ) : (
            <table className="w-full text-left border-collapse table-fixed">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="w-[32%] px-4 py-3.5 text-left whitespace-nowrap">
                    Tên Sự kiện
                  </th>
                  <th className="w-[13%] px-3 py-3.5 text-center whitespace-nowrap">
                    Ngày tổ chức
                  </th>
                  <th className="w-[13%] px-3 py-3.5 text-center whitespace-nowrap">
                    Trạng thái
                  </th>
                  <th className="w-[12%] px-3 py-3.5 text-center whitespace-nowrap">
                    Tham dự
                  </th>
                  <th className="w-[13%] px-3 py-3.5 text-right whitespace-nowrap">
                    Doanh thu
                  </th>
                  <th className="w-[17%] px-4 py-3.5 text-center whitespace-nowrap">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedEvents.map((event) => (
                  <tr
                    key={event.id}
                    onClick={() => navigate(`/organizer/events/${event.id}${event.slug ? `/${event.slug}` : ''}`)}
                    className="hover:bg-slate-50/80 transition-colors group cursor-pointer"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-xl overflow-hidden shrink-0 border border-slate-200/80 shadow-xs bg-slate-100">
                          <img alt={event.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" src={event.image} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-slate-900 group-hover:text-primary transition-colors truncate text-sm" title={event.name}>
                            {event.name}
                          </p>
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5 truncate" title={event.location}>
                            <span className="material-symbols-outlined text-[14px] text-slate-400 shrink-0">
                              {event.isOnline ? 'videocam' : 'location_on'}
                            </span>
                            <span className="truncate">{event.location}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap text-center">
                      <div className="flex flex-col items-center">
                        <span className="text-sm font-bold text-slate-800">
                          {event.date !== '--' ? event.date.split('/').slice(0, 2).join('/') : '--'}
                        </span>
                        <span className="text-[11px] text-slate-400 font-semibold tracking-tight">
                          {event.date !== '--' ? `Năm ${event.date.split('/')[2]}` : ''}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap text-center">
                      {renderStatusBadge(event)}
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap text-center">
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-slate-700">
                        <span className="material-symbols-outlined text-[15px] text-slate-400">group</span>
                        {event.attendance}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap text-right">
                      <span className="text-sm font-black text-emerald-600 tabular-nums">{event.revenue}</span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1">
                        {event.rawStatus === 'DRAFT' && event.isApproved && (
                          <button
                            onClick={() => handlePublish(event)}
                            className="w-7 h-7 flex items-center justify-center bg-emerald-50 text-emerald-600 border border-emerald-200/70 hover:bg-emerald-100 rounded-lg transition active:scale-95 cursor-pointer shadow-2xs"
                            title="Mở bán vé (Xuất bản)"
                          >
                            <span className="material-symbols-outlined text-[15px]">publish</span>
                          </button>
                        )}
                        {event.rawStatus === 'DRAFT' && !event.isApproved && !event.isPendingApproval && (
                          <button
                            onClick={() => handleSubmitApproval(event)}
                            className="w-7 h-7 flex items-center justify-center bg-blue-50 text-blue-600 border border-blue-200/70 hover:bg-blue-100 rounded-lg transition active:scale-95 cursor-pointer shadow-2xs"
                            title="Gửi yêu cầu duyệt"
                          >
                            <span className="material-symbols-outlined text-[15px]">rule</span>
                          </button>
                        )}
                        {event.rawStatus === 'DRAFT' && event.isPendingApproval && (
                          <button
                            disabled
                            className="w-7 h-7 flex items-center justify-center bg-amber-50 text-amber-500 border border-amber-200/70 rounded-lg cursor-not-allowed shadow-2xs"
                            title="Đang chờ duyệt"
                          >
                            <span className="material-symbols-outlined text-[15px] animate-pulse">hourglass_empty</span>
                          </button>
                        )}
                        <button
                          onClick={() => navigate(`/organizer/services?eventId=${event.id}&eventName=${encodeURIComponent(event.name || '')}`)}
                          className="w-7 h-7 flex items-center justify-center bg-indigo-50 text-indigo-600 border border-indigo-200/70 hover:bg-indigo-100 rounded-lg transition active:scale-95 cursor-pointer shadow-2xs"
                          title="Thuê & tìm dịch vụ cho sự kiện"
                        >
                          <span className="material-symbols-outlined text-[15px]">storefront</span>
                        </button>
                        <button
                          onClick={() => navigate(`/organizer/events/${event.id}/attendees`)}
                          className="w-7 h-7 flex items-center justify-center bg-purple-50 text-purple-600 border border-purple-200/70 hover:bg-purple-100 rounded-lg transition active:scale-95 cursor-pointer shadow-2xs"
                          title="Quản lý khách mời"
                        >
                          <span className="material-symbols-outlined text-[15px]">group</span>
                        </button>
                        <button
                          onClick={() => handleEdit(event)}
                          className="w-7 h-7 flex items-center justify-center bg-sky-50 text-sky-600 border border-sky-200/70 hover:bg-sky-100 rounded-lg transition active:scale-95 cursor-pointer shadow-2xs"
                          title="Chỉnh sửa thông tin"
                        >
                          <span className="material-symbols-outlined text-[15px]">edit</span>
                        </button>
                        <button
                          onClick={() => handleAnalytics(event)}
                          className="w-7 h-7 flex items-center justify-center bg-amber-50 text-amber-600 border border-amber-200/70 hover:bg-amber-100 rounded-lg transition active:scale-95 cursor-pointer shadow-2xs"
                          title="Phân tích"
                        >
                          <span className="material-symbols-outlined text-[15px]">analytics</span>
                        </button>
                        {/* event-service deletes only DRAFT or CANCELLED events */}
                        {['DRAFT', 'CANCELLED'].includes(event.rawStatus) && (
                          <button
                            onClick={() => handleDelete(event)}
                            className="w-7 h-7 flex items-center justify-center bg-rose-50 text-rose-600 border border-rose-200/70 hover:bg-rose-100 rounded-lg transition active:scale-95 cursor-pointer shadow-2xs"
                            title="Xóa sự kiện"
                          >
                            <span className="material-symbols-outlined text-[15px]">delete</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}

                {!loading && paginatedEvents.length === 0 && (
                  <tr>
                    <td colSpan="6" className="px-6 py-16 text-center">
                      <div className="flex flex-col items-center gap-4 text-slate-400">
                        <span className="material-symbols-outlined text-5xl">event_busy</span>
                        <p className="text-sm font-bold">Chưa có sự kiện nào</p>
                        <CreateEventMenu
                          label="Tạo sự kiện đầu tiên"
                          align="center"
                          className="inline-flex items-center gap-1.5 px-6 py-2 rounded-full bg-primary text-white font-bold text-sm hover:brightness-110 transition-all cursor-pointer"
                        />
                      </div>
                    </td>
                  </tr>
                )}

                {!loading && paginatedEvents.length > 0 && paginatedEvents.length < itemsPerPage && (
                  [...Array(itemsPerPage - paginatedEvents.length)].map((_, i) => (
                    <tr key={`empty-${i}`} className="h-[72px] border-b border-slate-50/50">
                      <td colSpan="6" className="px-6 py-4">
                        <div className="flex items-center gap-3.5 opacity-5">
                          <div className="h-11 w-11 rounded-xl bg-slate-200"></div>
                          <div className="space-y-1.5">
                            <div className="h-4 w-32 bg-slate-200 rounded"></div>
                            <div className="h-3 w-20 bg-slate-200 rounded"></div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination Section */}
        {!loading && filteredEvents.length > 0 && (
          <div className="px-6 py-5 bg-slate-50/50 flex items-center justify-between border-t border-slate-100">
            <p className="text-sm text-slate-500">
              Hiển thị <span className="font-bold text-slate-900">
                {Math.min((currentPage - 1) * itemsPerPage + 1, filteredEvents.length)} - {Math.min(currentPage * itemsPerPage, filteredEvents.length)}
              </span> trong tổng số <span className="font-bold text-slate-900">{filteredEvents.length}</span> sự kiện
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="p-2 rounded-lg border border-slate-200 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined">chevron_left</span>
              </button>

              {[...Array(totalPages)].map((_, i) => (
                <button
                  key={i + 1}
                  onClick={() => handlePageChange(i + 1)}
                  className={`w-10 h-10 rounded-lg font-bold flex items-center justify-center transition-all ${currentPage === i + 1
                    ? 'bg-primary text-white shadow-md shadow-indigo-100 scale-105'
                    : 'hover:bg-white text-sm font-medium text-slate-600'
                    }`}
                >
                  {i + 1}
                </button>
              ))}

              <button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="p-2 rounded-lg border border-slate-200 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined">chevron_right</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OrganizerEventsPage;
