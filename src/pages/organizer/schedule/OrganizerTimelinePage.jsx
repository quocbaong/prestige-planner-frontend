import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import { eventService } from '@/services/events/eventService';
import { scheduleService } from '@/services/organizer/scheduleService';
import { checklistService } from '@/services/organizer/checklistService';
import {
  reconcileChecklistItem,
  removeChecklistItem,
  rollbackChecklistItemToggle,
  sortChecklistItems,
  toggleChecklistItemOptimistic,
  upsertChecklistItem,
} from '@/services/organizer/checklistState';
import toast from 'react-hot-toast';
import ConfirmActionModal from '@/components/modals/ConfirmActionModal';
import { vnWallTimeToIso, vnWallTimeToMs, toVnWallTime, vnParts } from '@/lib/vnTime';
import OrganizerSchedulePage from './OrganizerSchedulePage';

const AVAILABLE_ICONS = [
  { value: 'inventory_2', label: 'Chuẩn bị' },
  { value: 'how_to_reg', label: 'Check-in' },
  { value: 'campaign', label: 'Khai mạc' },
  { value: 'record_voice_over', label: 'Thuyết trình' },
  { value: 'groups', label: 'Thảo luận' },
  { value: 'celebration', label: 'Bế mạc' },
  { value: 'restaurant', label: 'Tiệc / Tea break' },
  { value: 'star', label: 'Đặc biệt' }
];

const OrganizerTimelinePage = () => {
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [schedulesError, setSchedulesError] = useState('');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    startTime: '',
    endTime: '',
    speaker: '',
    location: '',
    icon: 'inventory_2'
  });
  const scheduleIdempotencyKeyRef = useRef(null);
  const schedulesRequestIdRef = useRef(0);

  // Checklist state (loaded from backend per selectedEventId)
  const [checklistItems, setChecklistItems] = useState([]);
  const [loadingChecklist, setLoadingChecklist] = useState(false);
  const [checklistError, setChecklistError] = useState('');
  const [newChecklistTitle, setNewChecklistTitle] = useState('');
  const [addingChecklist, setAddingChecklist] = useState(false);
  const [addChecklistError, setAddChecklistError] = useState('');
  const location = useLocation();
  const [togglingIds, setTogglingIds] = useState({});
  const [deletingIds, setDeletingIds] = useState({});
  const [activeTab, setActiveTab] = useState(() => {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    if (params?.get('eventId')) return 'timeline';
    return location.pathname.startsWith('/organizer/schedule') ? 'calendar' : 'timeline';
  });
  const pendingAddRef = useRef(null);
  const checklistRequestIdRef = useRef(0);
  const selectedEventIdRef = useRef(selectedEventId);
  selectedEventIdRef.current = selectedEventId;

  const handleSelectEventFromCalendar = useCallback((eventId) => {
    if (!eventId) return;
    setSelectedEventId(String(eventId));
    setActiveTab('timeline');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const createIdempotencyKey = () =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  // Fetch all organizer events on mount
  useEffect(() => {
    const fetchEvents = async () => {
      try {
        setLoadingEvents(true);
        const res = await eventService.getEvents();
        const data = res?.data || [];
        setEvents(data);

        // Pre-select event from URL search params if provided
        const params = new URLSearchParams(window.location.search);
        const paramId = params.get('eventId');
        const matched = data.find(e => String(e.id) === String(paramId));

        if (matched) {
          setSelectedEventId(matched.id);
        } else if (data.length > 0) {
          // Default to published / live event or the first event
          const active = data.find(e => e.status === 'PUBLISHED' || e.status === 'LIVE') || data[0];
          setSelectedEventId(active.id);
        }
      } catch (err) {
        console.error("Lỗi khi tải danh sách sự kiện:", err);
        toast.error("Không thể tải danh sách sự kiện");
      } finally {
        setLoadingEvents(false);
      }
    };
    fetchEvents();
  }, []);

  const fetchSchedules = useCallback(async (eventId, { afterSave = false } = {}) => {
    if (selectedEventIdRef.current !== eventId) return;
    if (!eventId) {
      schedulesRequestIdRef.current += 1;
      setSchedules([]);
      setSchedulesError('');
      setLoadingSchedules(false);
      return;
    }

    const requestId = ++schedulesRequestIdRef.current;
    const isCurrentRequest = () =>
      schedulesRequestIdRef.current === requestId && selectedEventIdRef.current === eventId;
    setLoadingSchedules(true);
    setSchedulesError('');
    try {
      const res = await scheduleService.getSchedules(eventId);
      if (!isCurrentRequest()) return;
      const data = Array.isArray(res?.data) ? res.data : [];
      setSchedules(data);
    } catch (err) {
      if (!isCurrentRequest()) return;
      console.error('Lỗi khi tải lịch trình:', err);
      setSchedules([]);
      if (afterSave) {
        const message = 'Đã lưu mốc lịch trình nhưng không tải lại được danh sách. Vui lòng thử lại.';
        toast.error(message);
        setSchedulesError(message);
      } else {
        setSchedulesError(
          err?.userMessage || err?.response?.data?.message || 'Vui lòng kiểm tra kết nối và thử lại.'
        );
      }
    } finally {
      if (isCurrentRequest()) {
        setLoadingSchedules(false);
      }
    }
  }, []);

  // Fetch schedules whenever selectedEventId changes
  useEffect(() => {
    fetchSchedules(selectedEventId);
    return () => { schedulesRequestIdRef.current += 1; };
  }, [selectedEventId, fetchSchedules]);

  const fetchChecklist = useCallback(async (eventId) => {
    if (!eventId) {
      setChecklistItems([]);
      setChecklistError('');
      setLoadingChecklist(false);
      return;
    }

    const requestId = ++checklistRequestIdRef.current;
    setLoadingChecklist(true);
    setChecklistError('');
    try {
      const res = await checklistService.getChecklistItems(eventId);
      if (checklistRequestIdRef.current !== requestId) return;
      const data = Array.isArray(res?.data) ? res.data : [];
      setChecklistItems(sortChecklistItems(data));
    } catch (err) {
      if (checklistRequestIdRef.current !== requestId) return;
      console.error('Lỗi khi tải danh sách công việc:', err);
      setChecklistItems([]);
      setChecklistError(err?.userMessage || 'Không thể tải danh sách công việc');
    } finally {
      if (checklistRequestIdRef.current === requestId) {
        setLoadingChecklist(false);
      }
    }
  }, []);

  // Fetch checklist items whenever selectedEventId changes
  useEffect(() => {
    pendingAddRef.current = null;
    setNewChecklistTitle('');
    setAddChecklistError('');
    fetchChecklist(selectedEventId);
  }, [selectedEventId, fetchChecklist]);

  // Find currently active event
  const activeEvent = useMemo(() => {
    return events.find(e => String(e.id) === String(selectedEventId)) || events[0] || null;
  }, [events, selectedEventId]);

  // Attendees & check-in metrics (only compute % when real counts exist)
  const rawCurrent = activeEvent?.currentAttendees;
  const rawMax = activeEvent?.maxAttendees;
  const parsedCurrent = rawCurrent !== null && rawCurrent !== undefined && rawCurrent !== '' ? Number(rawCurrent) : NaN;
  const parsedMax = rawMax !== null && rawMax !== undefined && rawMax !== '' ? Number(rawMax) : NaN;
  const hasCurrentCount = Number.isFinite(parsedCurrent) && parsedCurrent >= 0;
  const hasMaxCount = Number.isFinite(parsedMax) && parsedMax > 0;
  const currentCount = hasCurrentCount ? parsedCurrent : null;
  const maxCount = hasMaxCount ? parsedMax : null;
  const checkInPercent =
    hasCurrentCount && hasMaxCount
      ? Math.min(100, Math.round((currentCount / maxCount) * 100))
      : null;
  const hasCheckInPercent = checkInPercent !== null;

  // Format date helper
  const formattedEventDate = activeEvent?.startDate
    ? new Date(activeEvent.startDate).toLocaleDateString('vi-VN', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      })
    : 'Chưa xác định ngày';

  // Format time range helper (Vietnam wall-clock HH:mm)
  const formatTimeRange = (item) => {
    if (!item.startTime && !item.endTime) return 'Chưa định giờ';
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

  // Determine stage status
  const getStageStatus = (item) => {
    if (item.status) return item.status;
    const now = new Date();
    const start = item.startTime ? new Date(item.startTime) : null;
    const end = item.endTime ? new Date(item.endTime) : null;

    if (end && !isNaN(end.getTime()) && end < now) return 'COMPLETED';
    if (start && end && !isNaN(start.getTime()) && !isNaN(end.getTime()) && start <= now && now <= end) return 'IN_PROGRESS';
    return 'UPCOMING';
  };

  // Get contextual Vietnamese event status
  const getEventStatusText = (ev) => {
    if (!ev) return '';
    if (ev.status === 'DRAFT') return 'Bản nháp';
    if (ev.status === 'CANCELLED') return 'Đã hủy';

    const now = Date.now();
    const start = ev.startDate ? Date.parse(ev.startDate) : null;
    const end = ev.endDate ? Date.parse(ev.endDate) : (start ? start + 4 * 3600 * 1000 : null);

    if (ev.status === 'COMPLETED' || (end && end < now)) {
      return 'Đã kết thúc';
    }
    if (start && end && start <= now && now <= end) {
      return 'Đang diễn ra';
    }
    if (start && start > now) {
      return 'Sắp diễn ra';
    }
    return 'Đang mở';
  };

  // Open modal for create or edit
  const handleOpenModal = (item = null) => {
    if (item) {
      scheduleIdempotencyKeyRef.current = null;
      setEditingItem(item);
      setFormData({
        title: item.title || '',
        description: item.description || '',
        startTime: toVnWallTime(item.startTime),
        endTime: toVnWallTime(item.endTime),
        speaker: item.speaker || '',
        location: item.location || '',
        icon: item.icon || 'inventory_2'
      });
    } else {
      scheduleIdempotencyKeyRef.current =
        globalThis.crypto?.randomUUID?.() ?? createIdempotencyKey();
      const defaultStart = activeEvent?.startDate ? toVnWallTime(activeEvent.startDate) : '';
      const defaultStartMs = defaultStart ? vnWallTimeToMs(defaultStart) : null;
      const defaultEnd =
        defaultStartMs !== null ? toVnWallTime(defaultStartMs + 60 * 60 * 1000) : '';
      setEditingItem(null);
      setFormData({
        title: '',
        description: '',
        startTime: defaultStart,
        endTime: defaultEnd,
        speaker: '',
        location: activeEvent?.venue || '',
        icon: 'inventory_2'
      });
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    scheduleIdempotencyKeyRef.current = null;
    setIsModalOpen(false);
  };

  // Submit Schedule Form
  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error('Vui lòng nhập tiêu đề mốc lịch trình');
      return;
    }
    if (!activeEvent?.id) {
      toast.error('Vui lòng chọn sự kiện trước khi thêm lịch trình');
      return;
    }

    const startIso = vnWallTimeToIso(formData.startTime);
    const endIso = vnWallTimeToIso(formData.endTime);
    if (!startIso || !endIso) {
      toast.error('Vui lòng chọn đầy đủ thời gian bắt đầu và kết thúc');
      return;
    }

    const startMs = vnWallTimeToMs(formData.startTime);
    const endMs = vnWallTimeToMs(formData.endTime);
    if (startMs === null || endMs === null || endMs <= startMs) {
      toast.error('Thời gian kết thúc phải sau thời gian bắt đầu');
      return;
    }

    const payload = {
      title: formData.title.trim(),
      description: formData.description.trim(),
      speaker: formData.speaker.trim(),
      location: formData.location.trim(),
      icon: formData.icon || 'inventory_2',
      startTime: startIso,
      endTime: endIso,
      sortOrder: editingItem ? (editingItem.sortOrder ?? 0) : schedules.length,
    };

    setIsSubmitting(true);
    let saved = false;
    try {
      if (editingItem && editingItem.id) {
        await scheduleService.updateSchedule(activeEvent.id, editingItem.id, payload);
        toast.success('Cập nhật mốc lịch trình thành công!');
      } else {
        if (!scheduleIdempotencyKeyRef.current) {
          scheduleIdempotencyKeyRef.current =
            globalThis.crypto?.randomUUID?.() ?? createIdempotencyKey();
        }
        await scheduleService.createSchedule(
          activeEvent.id,
          payload,
          scheduleIdempotencyKeyRef.current
        );
        scheduleIdempotencyKeyRef.current = null;
        toast.success('Thêm mốc lịch trình thành công!');
      }
      saved = true;
      setIsModalOpen(false);
    } catch (err) {
      console.error("Lỗi khi lưu lịch trình:", err);
      toast.error(err?.userMessage || err?.response?.data?.message || 'Không thể lưu mốc lịch trình. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }

    if (saved) await fetchSchedules(activeEvent.id, { afterSave: true });
  };

  const [deleteScheduleId, setDeleteScheduleId] = useState(null);

  // Delete schedule milestone
  const handleDeleteSchedule = (id) => {
    setDeleteScheduleId(id);
  };

  const confirmDeleteSchedule = async () => {
    const id = deleteScheduleId;
    if (!id || !activeEvent?.id) return;
    try {
      await scheduleService.deleteSchedule(activeEvent.id, id);
      setSchedules(prev => prev.filter(item => item.id !== id));
      toast.success('Đã xóa mốc lịch trình');
    } catch (err) {
      console.error("Lỗi khi xóa lịch trình:", err);
      toast.error(err?.response?.data?.message || 'Không thể xóa mốc lịch trình.');
    } finally {
      setDeleteScheduleId(null);
    }
  };

  // Add checklist item (reuses Idempotency-Key and frozen payload across retries of the same submit)
  const handleAddChecklistItem = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    const eventId = selectedEventId;
    const trimmedTitle = newChecklistTitle.trim();
    if (!trimmedTitle || !eventId || addingChecklist) return;

    if (
      !pendingAddRef.current ||
      String(pendingAddRef.current.eventId) !== String(eventId) ||
      pendingAddRef.current.title !== trimmedTitle
    ) {
      pendingAddRef.current = {
        eventId,
        title: trimmedTitle,
        key: createIdempotencyKey(),
        payload: {
          title: trimmedTitle,
          sortOrder: checklistItems.length,
        },
      };
    }

    const { key, payload } = pendingAddRef.current;
    setAddingChecklist(true);
    setAddChecklistError('');

    try {
      const res = await checklistService.createChecklistItem(eventId, payload, key);
      if (String(selectedEventIdRef.current) !== String(eventId)) return;
      if (res?.data) {
        setChecklistItems((prev) => upsertChecklistItem(prev, res.data));
      } else {
        await fetchChecklist(eventId);
      }
      if (String(selectedEventIdRef.current) !== String(eventId)) return;
      pendingAddRef.current = null;
      setNewChecklistTitle('');
      toast.success('Đã thêm công việc');
    } catch (err) {
      console.error('Lỗi khi thêm công việc:', err);
      if (String(selectedEventIdRef.current) !== String(eventId)) return;
      const message = err?.userMessage || 'Không thể thêm công việc. Vui lòng thử lại.';
      setAddChecklistError(message);
      toast.error(message);
    } finally {
      setAddingChecklist(false);
    }
  };

  // Optimistic toggle checklist item with rollback on failure
  const handleToggleChecklistItem = async (taskId) => {
    const eventId = selectedEventId;
    if (!eventId || togglingIds[taskId]) return;
    const optimistic = toggleChecklistItemOptimistic(checklistItems, taskId);
    if (!optimistic.found) return;

    setChecklistItems(optimistic.items);
    setTogglingIds((prev) => ({ ...prev, [taskId]: true }));

    try {
      const res = await checklistService.updateChecklistItem(eventId, taskId, {
        completed: optimistic.nextCompleted,
      });
      if (String(selectedEventIdRef.current) !== String(eventId)) return;
      if (res?.data) {
        setChecklistItems((prev) => reconcileChecklistItem(prev, res.data));
      }
    } catch (err) {
      console.error('Lỗi khi cập nhật công việc:', err);
      if (String(selectedEventIdRef.current) !== String(eventId)) return;
      setChecklistItems((prev) =>
        rollbackChecklistItemToggle(prev, taskId, optimistic.previousCompleted)
      );
      toast.error(err?.userMessage || 'Không thể cập nhật trạng thái công việc');
    } finally {
      setTogglingIds((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
    }
  };

  // Delete checklist item
  const handleDeleteChecklistItem = async (taskId) => {
    const eventId = selectedEventId;
    if (!eventId || deletingIds[taskId]) return;
    setDeletingIds((prev) => ({ ...prev, [taskId]: true }));
    try {
      await checklistService.deleteChecklistItem(eventId, taskId);
      if (String(selectedEventIdRef.current) !== String(eventId)) return;
      setChecklistItems((prev) => removeChecklistItem(prev, taskId));
      toast.success('Đã xóa công việc');
    } catch (err) {
      console.error('Lỗi khi xóa công việc:', err);
      if (String(selectedEventIdRef.current) !== String(eventId)) return;
      toast.error(err?.userMessage || 'Không thể xóa công việc');
    } finally {
      setDeletingIds((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
    }
  };

  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-8 max-w-[1600px] mx-auto animate-in fade-in duration-500 bg-[#f8fafc] min-h-[calc(100vh-80px)]">

      {/* ======================================================== */}
      {/* 2-TAB SWITCHER: DÒNG THỜI GIAN & LỊCH TRÌNH */}
      {/* ======================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div className="inline-flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-xs w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className={`inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'calendar'
                ? 'bg-primary text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">calendar_month</span>
            <span>Dòng thời gian</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('timeline')}
            className={`inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'timeline'
                ? 'bg-primary text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">event_note</span>
            <span>Lịch trình & Checklist</span>
          </button>
        </div>

        <p className="text-xs text-slate-500 font-medium">
          {activeTab === 'calendar'
            ? 'Xem tổng quan các sự kiện trên lịch và bấm vào sự kiện để mở lịch trình chi tiết'
            : 'Quản lý các mốc lịch trình chạy chương trình và danh sách công việc theo sự kiện'}
        </p>
      </div>

      {activeTab === 'calendar' && (
        <OrganizerSchedulePage
          embedded
          events={events}
          selectedEventId={selectedEventId}
          onSelectEvent={handleSelectEventFromCalendar}
        />
      )}

      {activeTab === 'timeline' && (
        <>
      {/* ======================================================== */}
      {/* EVENT SWITCHER BAR (BỘ CHỌN SỰ KIỆN) */}
      {/* ======================================================== */}
      <div className="bg-white rounded-2xl px-4 py-3.5 sm:px-5 mb-6 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center gap-3 md:gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-primary shrink-0">
            <span className="material-symbols-outlined text-[20px]">event_available</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-500 whitespace-nowrap">
              Xem lịch trình theo sự kiện
            </span>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 whitespace-nowrap">
              {events.length} sự kiện
            </span>
          </div>
        </div>

        {/* Event Dropdown Selector */}
        <div className="relative group flex-1 min-w-0">
          <select
            value={selectedEventId || ''}
            onChange={(e) => setSelectedEventId(e.target.value)}
            disabled={loadingEvents || events.length === 0}
            className="appearance-none w-full bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 text-slate-900 font-bold text-sm rounded-xl py-2.5 pl-4 pr-10 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all cursor-pointer outline-none truncate"
          >
            {events.length === 0 ? (
              <option value="">Chưa có sự kiện nào</option>
            ) : (
              events.map(ev => {
                const statusText = getEventStatusText(ev);
                const dateText = ev.startDate ? new Date(ev.startDate).toLocaleDateString('vi-VN') : 'Chưa định ngày';
                return (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} — [{statusText}] — {dateText}
                  </option>
                );
              })
            )}
          </select>
          <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none text-[20px] group-hover:text-primary transition-colors">
            unfold_more
          </span>
        </div>
      </div>

      {/* ======================================================== */}
      {/* ACTIVE EVENT HEADER */}
      {/* ======================================================== */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-8 gap-6">
        <div className="min-w-0 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold mb-3 border border-indigo-100/60">
            <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse"></span>
            {activeEvent ? `Sự kiện ${getEventStatusText(activeEvent)}` : 'Chưa có sự kiện'}
          </div>

          <h2
            className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 font-headline tracking-tight mb-3 break-all break-words line-clamp-2"
            title={activeEvent?.title || 'Chưa có sự kiện'}
          >
            {activeEvent?.title || 'Chưa có sự kiện'}
          </h2>

          <p className="text-slate-500 font-medium text-xs sm:text-sm flex flex-wrap items-center gap-2">
            <span>Hành trình trải nghiệm từ chuẩn bị đến bế mạc</span>
            <span>•</span>
            <span className="font-bold text-slate-700">{formattedEventDate}</span>
            {activeEvent?.venue && (
              <>
                <span>•</span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                  <span className="material-symbols-outlined text-[15px] text-primary">location_on</span>
                  {activeEvent.venue}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => handleOpenModal()}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white font-bold text-xs sm:text-sm rounded-xl shadow-sm hover:bg-primary/90 hover:shadow active:scale-95 transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            Thêm mốc lịch trình
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* TIMELINE CONTENT & RIGHT SIDEBAR */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 lg:gap-10">

        {/* Main Timeline Column */}
        <div className="xl:col-span-2 pl-2 lg:pl-0">
          {loadingSchedules ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-slate-100 shadow-xs">
              <div className="w-10 h-10 border-4 border-indigo-200 border-t-primary rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm font-bold text-slate-500">Đang tải lịch trình sự kiện...</p>
            </div>
          ) : schedulesError ? (
            <div className="p-12 text-center bg-red-50/70 rounded-3xl border border-red-200 shadow-xs">
              <span className="material-symbols-outlined text-red-500 text-5xl mb-3">error_outline</span>
              <h4 className="text-base font-bold text-red-700 mb-1">Không tải được lịch trình</h4>
              <p className="text-xs text-red-600 mb-4">{schedulesError}</p>
              <button
                type="button"
                onClick={() => fetchSchedules(selectedEventId)}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          ) : schedules.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-slate-100 shadow-xs">
              <span className="material-symbols-outlined text-slate-300 text-5xl mb-3">event_busy</span>
              <h4 className="text-base font-bold text-slate-700 mb-1">Chưa có mốc lịch trình nào</h4>
              <p className="text-xs text-slate-500 mb-4">Hãy thêm các giai đoạn hoạt động cho sự kiện này.</p>
              <button
                onClick={() => handleOpenModal()}
                className="px-5 py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-sm hover:bg-primary/90 transition-all"
              >
                Thêm mốc đầu tiên
              </button>
            </div>
          ) : (
            <div className="relative">
              {/* Continuous Vertical Line */}
              <div className="absolute left-6 sm:left-8 top-6 bottom-6 w-0.5 bg-indigo-100 z-0"></div>

              <div className="space-y-6 sm:space-y-8 relative z-10">
                {schedules.map((item, idx) => {
                const stageStatus = getStageStatus(item);
                const isCompleted = stageStatus === 'COMPLETED';
                const isInProgress = stageStatus === 'IN_PROGRESS';

                return (
                  <Motion.div
                    key={item.id || idx}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.08 }}
                    className="flex gap-4 sm:gap-6 group"
                  >
                    {/* Milestone Icon Frame */}
                    <div
                      className={`w-12 h-12 sm:w-16 sm:h-16 shrink-0 rounded-2xl flex items-center justify-center relative z-10 transition-all ${
                        isInProgress
                          ? 'bg-white border-2 border-indigo-600 shadow-md shadow-indigo-100'
                          : isCompleted
                          ? 'bg-emerald-50 border border-emerald-200 text-emerald-600 shadow-xs'
                          : 'bg-white border border-slate-200 text-slate-400 shadow-xs'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-xl sm:text-2xl ${
                          isInProgress ? 'text-indigo-600 font-bold' : isCompleted ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                        style={{ fontVariationSettings: "'FILL' 1" }}
                      >
                        {item.icon || 'event'}
                      </span>

                      {/* Ping indicator for in-progress stage */}
                      {isInProgress && (
                        <span className="absolute -top-1 -right-1 flex h-3 w-3">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-3 w-3 bg-indigo-500"></span>
                        </span>
                      )}
                    </div>

                    {/* Milestone Card Content */}
                    <div
                      className={`flex-1 rounded-2xl p-5 sm:p-6 relative overflow-hidden transition-all ${
                        isInProgress
                          ? 'bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 border-l-4 border-l-indigo-600'
                          : 'bg-white shadow-xs border border-slate-100/90 border-l-4 ' + (isCompleted ? 'border-l-emerald-500' : 'border-l-slate-300')
                      }`}
                    >
                      {/* Top Badges & Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 relative z-10">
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
                                : 'bg-slate-50 text-slate-400'
                            }`}
                          >
                            {isInProgress ? 'Đang diễn ra' : isCompleted ? 'Hoàn thành' : 'Sắp diễn ra'}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-slate-400 font-bold text-xs sm:text-sm flex items-center gap-1">
                            <span className="material-symbols-outlined text-[15px]">schedule</span>
                            {formatTimeRange(item)}
                          </span>

                          {/* Action edit/delete buttons */}
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                            <button
                              onClick={() => handleOpenModal(item)}
                              className="p-1 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                              title="Chỉnh sửa mốc này"
                            >
                              <span className="material-symbols-outlined text-[16px]">edit</span>
                            </button>
                            <button
                              onClick={() => handleDeleteSchedule(item.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              title="Xóa mốc này"
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Title & Description */}
                      <h3 className="text-lg sm:text-xl font-black text-slate-900 mb-2 relative z-10 break-all break-words">
                        {item.title}
                      </h3>

                      <p className="text-slate-600 text-xs sm:text-sm leading-relaxed mb-4 relative z-10 break-all break-words">
                        {item.description}
                      </p>

                      {/* Location or Speaker if available */}
                      {(item.speaker || item.location) && (
                        <div className="flex flex-wrap items-center gap-2.5 mb-4 relative z-10">
                          {item.speaker && (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-purple-50 text-purple-700 text-xs font-bold border border-purple-100">
                              <span className="material-symbols-outlined text-[14px]">person</span>
                              {item.speaker}
                            </div>
                          )}
                          {item.location && (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-50 text-slate-600 text-xs font-bold border border-slate-100">
                              <span className="material-symbols-outlined text-[14px] text-primary">location_on</span>
                              {item.location}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Progress bar for check-in stage */}
                      {item.title.toLowerCase().includes('check-in') && (hasCheckInPercent || hasCurrentCount) && (
                        <div className="mb-4 relative z-10 bg-slate-50/60 p-3.5 rounded-2xl border border-slate-100">
                          <div className={`flex justify-between items-end ${hasCheckInPercent ? 'mb-2' : ''}`}>
                            <span className="text-xs font-bold text-slate-500">Tiến độ check-in khách mời</span>
                            <span className="text-xs font-black text-slate-900">
                              {hasCheckInPercent
                                ? `${currentCount} / ${maxCount} khách (${checkInPercent}%)`
                                : `${currentCount} khách`}
                            </span>
                          </div>
                          {hasCheckInPercent && (
                            <div className="w-full h-2.5 bg-slate-200/60 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-indigo-600 rounded-full transition-all duration-1000"
                                style={{ width: `${checkInPercent}%` }}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {/* Note or warning box if present */}
                      {item.note && (
                        <div className="bg-indigo-50/50 rounded-xl p-3.5 flex gap-2.5 border border-indigo-100 relative z-10">
                          <span className="material-symbols-outlined text-indigo-600 text-[18px] shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>info</span>
                          <p className="text-xs font-medium text-indigo-900 leading-relaxed">
                            {item.note}
                          </p>
                        </div>
                      )}
                    </div>
                  </Motion.div>
                );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ======================================================== */}
        {/* RIGHT SIDEBAR STATS & DETAILS */}
        {/* ======================================================== */}
        <div className="space-y-6">

          {/* Overview Card */}
          <div className="bg-gradient-to-br from-indigo-600 to-[#5c46e5] rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-indigo-200/50 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-40 h-40 bg-white/10 rounded-full blur-3xl -mr-10 -mt-10"></div>
            <h3 className="text-base sm:text-lg font-bold mb-6 relative z-10">Tổng quan thời gian</h3>

            <div className="space-y-5 relative z-10">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-md shrink-0">
                  <span className="material-symbols-outlined text-white text-[20px]">schedule</span>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-indigo-100 mb-0.5">Tổng số giai đoạn</p>
                  <p className="font-bold text-sm sm:text-base">{schedules.length} mốc lịch trình</p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-md shrink-0">
                  <span className="material-symbols-outlined text-white text-[20px]">group</span>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-indigo-100 mb-0.5">Khách tham dự</p>
                  <p className="font-bold text-sm sm:text-base">
                    {hasCheckInPercent
                      ? `${currentCount} / ${maxCount} (${checkInPercent}%)`
                      : hasCurrentCount
                      ? `${currentCount} khách`
                      : hasMaxCount
                      ? `Tối đa ${maxCount} khách`
                      : 'Chưa có dữ liệu'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Checklist Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100">
            <div className="flex items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-indigo-600" style={{ fontVariationSettings: "'FILL' 1" }}>list_alt</span>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">Nhiệm vụ trọng tâm</h3>
              </div>
              {checklistItems.length > 0 && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                  {checklistItems.filter((item) => item.completed).length}/{checklistItems.length}
                </span>
              )}
            </div>

            {selectedEventId && (
              <form onSubmit={handleAddChecklistItem} className="mb-4">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newChecklistTitle}
                    onChange={(e) => {
                      setNewChecklistTitle(e.target.value);
                      if (addChecklistError) setAddChecklistError('');
                    }}
                    disabled={addingChecklist}
                    placeholder="Thêm công việc cần chuẩn bị..."
                    className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={addingChecklist || !newChecklistTitle.trim()}
                    className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold text-xs shrink-0 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {addingChecklist ? 'Đang lưu...' : 'Thêm'}
                  </button>
                </div>

                {addChecklistError && (
                  <div className="mt-2 p-2.5 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-2 text-xs text-red-700">
                    <span className="font-medium truncate">{addChecklistError}</span>
                    <button
                      type="button"
                      onClick={() => handleAddChecklistItem()}
                      disabled={addingChecklist}
                      className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[11px] shrink-0 transition-colors cursor-pointer"
                    >
                      Thử lại
                    </button>
                  </div>
                )}
              </form>
            )}

            {loadingChecklist ? (
              <div className="py-8 text-center">
                <div className="w-7 h-7 border-3 border-indigo-200 border-t-primary rounded-full animate-spin mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-500">Đang tải danh sách công việc...</p>
              </div>
            ) : checklistError ? (
              <div className="p-4 rounded-2xl bg-red-50/70 border border-red-200 text-center">
                <span className="material-symbols-outlined text-red-500 text-2xl mb-1">error_outline</span>
                <p className="text-xs font-semibold text-red-700 mb-3">{checklistError}</p>
                <button
                  type="button"
                  onClick={() => fetchChecklist(selectedEventId)}
                  className="px-4 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            ) : !selectedEventId ? (
              <div className="py-6 text-center text-xs text-slate-400 font-medium">
                Chọn một sự kiện để xem danh sách công việc.
              </div>
            ) : checklistItems.length === 0 ? (
              <div className="py-8 text-center bg-slate-50/70 rounded-2xl border border-dashed border-slate-200 px-4">
                <span className="material-symbols-outlined text-slate-300 text-3xl mb-1.5">checklist</span>
                <p className="text-xs font-bold text-slate-600 mb-1">Chưa có công việc nào</p>
                <p className="text-[11px] text-slate-400">
                  Thêm các đầu việc cần chuẩn bị cho sự kiện này.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {checklistItems.map((task) => {
                  const isToggling = Boolean(togglingIds[task.id]);
                  const isDeleting = Boolean(deletingIds[task.id]);
                  return (
                    <div
                      key={task.id}
                      className="flex items-start justify-between gap-2.5 p-3 bg-slate-50 rounded-2xl border border-slate-100 hover:bg-slate-100/70 transition-colors group"
                    >
                      <label className="flex items-start gap-3 flex-1 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(task.completed)}
                          disabled={isToggling || isDeleting}
                          onChange={() => handleToggleChecklistItem(task.id)}
                          className="mt-0.5 w-4 h-4 rounded text-primary focus:ring-primary border-slate-300 cursor-pointer shrink-0 disabled:opacity-60"
                        />
                        <div className="min-w-0 flex-1">
                          <span
                            className={`block text-xs font-semibold break-words ${
                              task.completed ? 'line-through text-slate-400' : 'text-slate-700'
                            }`}
                          >
                            {task.title}
                          </span>
                          {task.note && (
                            <span className="block text-[11px] text-slate-400 mt-0.5 break-words">
                              {task.note}
                            </span>
                          )}
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleDeleteChecklistItem(task.id)}
                        disabled={isDeleting || isToggling}
                        title="Xóa công việc"
                        aria-label={`Xóa ${task.title}`}
                        className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">delete</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Map Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100">
            <h3 className="font-bold text-slate-900 mb-4 text-sm sm:text-base">Địa điểm tổ chức</h3>
            <div className="relative rounded-2xl overflow-hidden group bg-slate-100 shadow-inner">
              <iframe
                title="Event Location"
                src={`https://maps.google.com/maps?q=${encodeURIComponent(activeEvent?.venue || activeEvent?.city || 'Việt Nam')}&t=&z=15&ie=UTF8&iwloc=&output=embed`}
                className="w-full h-44 border-0 grayscale-[20%] contrast-125"
                allowFullScreen=""
                loading="lazy"
              />
              <div className="absolute bottom-3 left-3 right-3 bg-white/95 backdrop-blur-md text-[11px] font-bold px-3 py-1.5 rounded-xl text-slate-800 shadow-sm border border-slate-100 truncate">
                {activeEvent?.venue || activeEvent?.city || 'Chưa cập nhật địa điểm'}
              </div>
            </div>
          </div>

        </div>

      </div>
        </>
      )}

      {/* ======================================================== */}
      {/* MODAL: THÊM / SỬA MỐC LỊCH TRÌNH */}
      {/* ======================================================== */}
      {isModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <Motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-lg font-black text-slate-900 font-headline">
                  {editingItem ? 'Chỉnh sửa mốc lịch trình' : 'Thêm mốc lịch trình mới'}
                </h3>
                <p className="text-xs text-slate-500 truncate max-w-xs" title={activeEvent?.title || 'Chưa có sự kiện'}>
                  Sự kiện: <strong>{activeEvent?.title || 'Chưa có sự kiện'}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveSchedule} className="p-6 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Tiêu đề giai đoạn *
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Ví dụ: Khai mạc Sự kiện, Gala Dinner..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Giờ bắt đầu
                  </label>
                  <input
                    type="datetime-local"
                    value={formData.startTime}
                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Giờ kết thúc
                  </label>
                  <input
                    type="datetime-local"
                    value={formData.endTime}
                    onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Diễn giả / Người phụ trách
                </label>
                <input
                  type="text"
                  value={formData.speaker}
                  onChange={(e) => setFormData({ ...formData, speaker: e.target.value })}
                  placeholder="Ví dụ: TS. Nguyễn Thành Nam, Ban Tổ Chức..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Khu vực / Địa điểm
                </label>
                <input
                  type="text"
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  placeholder="Ví dụ: Sảnh chính, Hội trường tầng 2..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Biểu tượng (Icon)
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {AVAILABLE_ICONS.map(ic => (
                    <button
                      type="button"
                      key={ic.value}
                      onClick={() => setFormData({ ...formData, icon: ic.value })}
                      className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                        formData.icon === ic.value
                          ? 'bg-primary text-white border-primary shadow-xs'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">{ic.value}</span>
                      <span className="text-[10px] font-bold truncate max-w-full">{ic.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Mô tả chi tiết nội dung
                </label>
                <textarea
                  rows="3"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Mô tả các hoạt động cụ thể diễn ra trong giai đoạn này..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-none px-4 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all resize-none"
                />
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 transition-colors"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold text-xs transition-all shadow-sm shadow-indigo-200 disabled:opacity-50"
                >
                  {isSubmitting ? 'Đang lưu...' : editingItem ? 'Lưu thay đổi' : 'Thêm mốc mới'}
                </button>
              </div>
            </form>
          </Motion.div>
        </div>,
        document.body
      )}

      <ConfirmActionModal
        isOpen={Boolean(deleteScheduleId)}
        onClose={() => setDeleteScheduleId(null)}
        onConfirm={confirmDeleteSchedule}
        actionType="suspend"
        badgeText="Xác nhận xóa"
        title="Xóa mốc lịch trình"
        message="Bạn có chắc chắn muốn xóa mốc lịch trình này?"
        description="Mốc lịch trình sẽ bị xóa khỏi dòng thời gian của sự kiện."
        confirmText="Xóa mốc"
      />
    </div>
  );
};

export default OrganizerTimelinePage;
