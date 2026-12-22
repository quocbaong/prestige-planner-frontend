import { formatBannerVenue } from '@/components/ai/copilot/banner/bannerBrief.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  Calendar,
  MapPin,
  Image as ImageIcon,
  Users,
  AlertCircle,
  FileText,
  ArrowRight,
  ArrowLeft,
  CheckCircle,
  Music,
  Terminal,
  Pizza,
  Palette,
  Briefcase,
  Trophy,
  GraduationCap,
  PartyPopper,
  HelpCircle,
  Plus,
  Clock,
  Pencil,
  Trash2,
  User,
  ListOrdered,
  Video,
  Building2,
  Link as LinkIcon,
  Lock,
  RotateCcw,
  Ticket
} from 'lucide-react';
import { eventService } from '@/services/events/eventService';
import { scheduleService } from '@/services/organizer/scheduleService';
import { timelineService } from '@/services/organizer/timelineService';
import { checklistService } from '@/services/organizer/checklistService';
import { ticketIssue, scheduleIssue, scheduleEdit, scheduleEntry } from '@/components/ai/copilot/eventFacts.js';
import { ticketTypeService } from '@/services/organizer/ticketTypeService';
import {
  prepareSaveSession,
  canRekeySaveSession,
  isSessionLocked,
  executeDraftSave,
  countPendingItems,
  getPartialSaveMessage,
  retryBannerUpload,
  resolvePostSaveBannerState,
  applyBannerRetrySuccess,
} from '@/services/organizer/draftSave';
import api from '@/lib/axios';
import { createAiCopilotApi } from '@/services/ai/aiCopilotApi.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import {
  buildAiHandoffDraft,
  decodeGenerationIdsParam,
  detectFieldsNeedingInput,
  hydrateGenerationsFromIds,
  readAiCreateSnapshot,
  reanchorAiScheduleItems,
  formatScheduleDayLabel,
  resolveSelectionsFromSnapshot,
} from '@/components/ai/copilot/copilotPreview.js';
import {
  AI_GENERATED_LABEL,
  bannerSelectionFromGeneration,
  buildBannerUploadFile,
  extractBannerImages,
} from '@/components/ai/copilot/banner/bannerState.js';
import { VN_TIMEZONE, vnToday, vnWallTimeToIso, vnWallTimeToMs } from '@/lib/vnTime';
import EventSeatMapPicker from '@/components/seatMap/EventSeatMapPicker';
import EventTierSeatAssigner from '@/components/seatMap/EventTierSeatAssigner';
import {
  autoDistributeTiers,
  computeSeatStats,
  remapSeatMapTicketTypeIds,
} from '@/lib/seatMap/simpleSeatMap';
import {
  clearCreateEventHandoffDraft,
  loadCreateEventHandoffDraft,
  saveCreateEventHandoffDraft,
} from '@/lib/seatMap/createEventDraftStorage';

const CATEGORIES = [
  { value: 'MUSIC', label: 'Âm nhạc', icon: Music, color: 'from-pink-500 to-rose-500', bg: 'bg-rose-50 dark:bg-rose-950/20', text: 'text-rose-600' },
  { value: 'TECH', label: 'Công nghệ', icon: Terminal, color: 'from-blue-500 to-indigo-500', bg: 'bg-blue-50 dark:bg-blue-950/20', text: 'text-blue-600' },
  { value: 'FOOD', label: 'Ẩm thực', icon: Pizza, color: 'from-amber-500 to-orange-500', bg: 'bg-amber-50 dark:bg-amber-950/20', text: 'text-amber-600' },
  { value: 'ART', label: 'Nghệ thuật', icon: Palette, color: 'from-purple-500 to-indigo-500', bg: 'bg-purple-50 dark:bg-purple-950/20', text: 'text-purple-600' },
  { value: 'BUSINESS', label: 'Doanh nghiệp', icon: Briefcase, color: 'from-cyan-500 to-blue-500', bg: 'bg-cyan-50 dark:bg-cyan-950/20', text: 'text-cyan-600' },
  { value: 'SPORTS', label: 'Thể thao', icon: Trophy, color: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-50 dark:bg-emerald-950/20', text: 'text-emerald-600' },
  { value: 'EDUCATION', label: 'Giáo dục', icon: GraduationCap, color: 'from-violet-500 to-purple-500', bg: 'bg-violet-50 dark:bg-violet-950/20', text: 'text-violet-600' },
  { value: 'ENTERTAINMENT', label: 'Giải trí', icon: PartyPopper, color: 'from-red-500 to-pink-500', bg: 'bg-red-50 dark:bg-red-950/20', text: 'text-red-600' },
  { value: 'OTHER', label: 'Khác', icon: HelpCircle, color: 'from-slate-500 to-slate-700', bg: 'bg-slate-50 dark:bg-slate-900/20', text: 'text-slate-600' },
];

const ONLINE_PLATFORMS = [
  { value: 'ZOOM', label: 'Zoom Meetings', icon: Video, color: 'text-blue-600', bg: 'bg-blue-50 border-blue-200' },
  { value: 'GOOGLE_MEET', label: 'Google Meet', icon: Video, color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-200' },
  { value: 'TEAMS', label: 'Microsoft Teams', icon: Video, color: 'text-indigo-600', bg: 'bg-indigo-50 border-indigo-200' },
];

const AI_BADGED_FIELD_KEYS = new Set([
  'eventFormat',
  'startDate',
  'endDate',
  'registrationDeadline',
]);

function formatEventStartDisplay(startDate) {
  if (!startDate) return '';
  const ms = vnWallTimeToMs(startDate);
  if (ms === null) return startDate;
  return new Date(ms).toLocaleString('vi-VN', {
    timeZone: VN_TIMEZONE,
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function extractClockFromDateTime(dt) {
  if (!dt || typeof dt !== 'string' || !dt.includes('T')) return '';
  const timePart = dt.split('T')[1] || '';
  return timePart.slice(0, 5);
}

function clockToMinutes(clock) {
  if (!clock || !/^\d{2}:\d{2}$/.test(clock)) return null;
  const [h, m] = clock.split(':').map(Number);
  return h * 60 + m;
}

function minutesToClock(mins) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, mins));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function computeScheduleSlot(startClock, maxClock = '23:59') {
  const startMins = clockToMinutes(startClock);
  if (startMins === null) return { startTime: '08:00', endTime: '09:00' };
  const maxMins = clockToMinutes(maxClock) ?? 23 * 60 + 59;
  const safeStartMins = Math.min(startMins, maxMins);
  const safeEndMins = Math.min(maxMins, safeStartMins + 60);
  return {
    startTime: minutesToClock(safeStartMins),
    endTime: minutesToClock(Math.max(safeStartMins, safeEndMins)),
  };
}

const CreateEventPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const redirectPath = '/organizer/events';

  const initialAiDraft = location.state?.aiDraft || null;
  const urlGenIds = useMemo(
    () => decodeGenerationIdsParam(searchParams.get('g') || ''),
    [searchParams]
  );
  const urlBannerImageId = searchParams.get('b') || '';

  const [fromAi, setFromAi] = useState(() => Boolean(initialAiDraft || urlGenIds.length > 0));
  const [vagueTimeHint, setVagueTimeHint] = useState(() => initialAiDraft?.vagueTimeHint || '');
  const [aiPrefilledBadgeFields, setAiPrefilledBadgeFields] = useState(
    () =>
      new Set(
        (Array.isArray(initialAiDraft?.aiPrefilledFields)
          ? initialAiDraft.aiPrefilledFields
          : []
        ).filter((k) => AI_BADGED_FIELD_KEYS.has(k))
      )
  );
  const [aiAssumptions, setAiAssumptions] = useState(() =>
    Array.isArray(initialAiDraft?.assumptions) ? initialAiDraft.assumptions : []
  );
  const [rebuildingDraft, setRebuildingDraft] = useState(
    () => !initialAiDraft && urlGenIds.length > 0
  );
  const pendingFocusFieldRef = useRef(null);
  const hydratedFromUrlRef = useRef(false);

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const restoredVenueIdParam = searchParams.get('restoredVenueId') || '';
  const shouldRestoreDraft = Boolean(restoredVenueIdParam || searchParams.get('restoreDraft'));
  const [selectedVenueId, setSelectedVenueId] = useState('');
  const [seatMap, setSeatMap] = useState(null);

  // Form states
  const [form, setForm] = useState(() => ({
    title: '',
    description: '',
    category: 'TECH',
    eventFormat: 'OFFLINE', // 'OFFLINE' | 'ONLINE'
    tags: [],
    // Offline location fields
    venue: '',
    address: '',
    city: '',
    // Online meeting fields
    onlinePlatform: 'ZOOM',
    meetingUrl: '',
    meetingId: '',
    meetingPassword: '',
    accessInstructions: '',
    // Common date & capacity fields
    startDate: '',
    endDate: '',
    registrationDeadline: '',
    maxAttendees: '',
    ...(initialAiDraft?.form || {}),
  }));

  // Schedules, timelines & checklist local states
  const [schedules, setSchedules] = useState(() =>
    Array.isArray(initialAiDraft?.schedules) ? initialAiDraft.schedules : []
  );
  const [timelines, setTimelines] = useState(() =>
    Array.isArray(initialAiDraft?.timelines) ? initialAiDraft.timelines : []
  );
  const [checklistItems, setChecklistItems] = useState(() =>
    Array.isArray(initialAiDraft?.checklistItems) ? initialAiDraft.checklistItems : []
  );
  const [newSchedule, setNewSchedule] = useState({
    startTime: '08:00',
    endTime: '09:00',
    title: '',
    description: '',
    speaker: '',
    location: '',
    icon: 'schedule'
  });

  // Ticket types state (Step 4)
  const [ticketTypes, setTicketTypes] = useState(() => initialAiDraft?.ticketTypes || []);

  // Restore draft saved in sessionStorage when returning from /organizer/venues
  useEffect(() => {
    if (!shouldRestoreDraft) return;
    const handoff = loadCreateEventHandoffDraft();
    if (!handoff) return;
    if (handoff.form) setForm((prev) => ({ ...prev, ...handoff.form }));
    if (Array.isArray(handoff.schedules)) setSchedules(handoff.schedules);
    if (Array.isArray(handoff.timelines)) setTimelines(handoff.timelines);
    if (Array.isArray(handoff.checklistItems)) setChecklistItems(handoff.checklistItems);
    if (Array.isArray(handoff.ticketTypes)) setTicketTypes(handoff.ticketTypes);
    if (handoff.fromAi) setFromAi(true);
    setStep(handoff.step || 2);
    clearCreateEventHandoffDraft();
  }, [shouldRestoreDraft]);

  const handleGoCreateVenue = () => {
    saveCreateEventHandoffDraft({
      form,
      schedules,
      timelines,
      checklistItems,
      ticketTypes,
      step: 2,
      fromAi,
    });
    const params = new URLSearchParams({ from: 'create-event' });
    if (form.venue?.trim()) params.set('name', form.venue.trim());
    if (form.city?.trim()) params.set('city', form.city.trim());
    if (form.address?.trim()) params.set('address', form.address.trim());
    navigate(`/organizer/venues?${params.toString()}`);
  };

  const handleSelectSurveyedVenue = (venueObj, clonedMap) => {
    setSelectedVenueId(venueObj?.id || '');
    setSeatMap(clonedMap);
    const avail = computeSeatStats(clonedMap).available;
    setForm((prev) => ({
      ...prev,
      venue: venueObj?.name || prev.venue,
      city: venueObj?.city || prev.city,
      address: venueObj?.address || prev.address,
      maxAttendees:
        !prev.maxAttendees || Number(prev.maxAttendees) > avail
          ? String(avail)
          : prev.maxAttendees,
    }));
    resetRekeyableSession();
  };

  const handleClearSeatMap = () => {
    setSelectedVenueId('');
    setSeatMap(null);
    resetRekeyableSession();
  };

  const handleSeatMapTierChange = (nextMap) => {
    setSeatMap(nextMap);
    const stats = computeSeatStats(nextMap);
    setTicketTypes((prev) =>
      prev.map((tt) => {
        const key = String(tt.clientTicketTypeKey || tt.id);
        const count = stats.byTier[key];
        return count > 0 ? { ...tt, totalQuantity: count } : tt;
      })
    );
    resetRekeyableSession();
  };
  const [newTicket, setNewTicket] = useState({
    name: '',
    price: '',
    totalQuantity: '',
    maxPerOrder: 5,
    description: ''
  });

  const eventTimeWindow = useMemo(() => {
    const startDatePart = form.startDate?.split('T')[0] || '';
    const endDatePart = form.endDate?.split('T')[0] || '';
    const startClock = extractClockFromDateTime(form.startDate);
    const endClock = extractClockFromDateTime(form.endDate);
    const isSameDay = Boolean(startDatePart && endDatePart && startDatePart === endDatePart);
    const maxClock = isSameDay && endClock ? endClock : '23:59';
    return { startClock, endClock, isSameDay, maxClock };
  }, [form.startDate, form.endDate]);

  // Keep the new-schedule time inputs aligned with the event start/end time configured in Step 2
  useEffect(() => {
    if (!eventTimeWindow.startClock || newSchedule.id) return;
    if (schedules.length === 0 && !newSchedule.title.trim()) {
      const slot = computeScheduleSlot(eventTimeWindow.startClock, eventTimeWindow.maxClock);
      setNewSchedule(prev =>
        prev.startTime === slot.startTime && prev.endTime === slot.endTime
          ? prev
          : { ...prev, ...slot }
      );
      return;
    }
    if (eventTimeWindow.isSameDay && eventTimeWindow.endClock && !newSchedule.title.trim()) {
      const evStart = clockToMinutes(eventTimeWindow.startClock);
      const evEnd = clockToMinutes(eventTimeWindow.endClock);
      const curStart = clockToMinutes(newSchedule.startTime);
      const curEnd = clockToMinutes(newSchedule.endTime);
      if (
        evStart !== null &&
        evEnd !== null &&
        (curStart === null || curEnd === null || curStart < evStart || curEnd > evEnd)
      ) {
        const slot = computeScheduleSlot(eventTimeWindow.startClock, eventTimeWindow.maxClock);
        setNewSchedule(prev => ({ ...prev, ...slot }));
      }
    }
  }, [
    eventTimeWindow.startClock,
    eventTimeWindow.endClock,
    eventTimeWindow.isSameDay,
    eventTimeWindow.maxClock,
    schedules.length,
    newSchedule.id,
    newSchedule.title,
    newSchedule.startTime,
    newSchedule.endTime,
  ]);

  // Image preview state
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState('');
  const [uploadedThumbnail, setUploadedThumbnail] = useState({ file: null, url: '' });

  // AI Banner state (AC-65, Decision 33: Apply stores only selected image; upload happens on Save)
  const [appliedBanner, setAppliedBanner] = useState(() =>
    initialAiDraft?.chosenBanner?.imageBlob ? initialAiDraft.chosenBanner : null
  );
  // Derived from the blob inside an effect so each run owns and revokes its own URL
  // (a URL made in a useState initializer is revoked by StrictMode's mount/cleanup/mount).
  const [appliedBannerPreviewUrl, setAppliedBannerPreviewUrl] = useState('');
  const appliedBannerBlob = appliedBanner?.imageBlob || null;
  useEffect(() => {
    if (!appliedBannerBlob) {
      setAppliedBannerPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(appliedBannerBlob);
    setAppliedBannerPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [appliedBannerBlob]);
  const [uploadedBannerUrl, setUploadedBannerUrl] = useState('');
  const [bannerUploadPending, setBannerUploadPending] = useState(false);
  const [bannerUploadError, setBannerUploadError] = useState('');
  const [retryingBannerUpload, setRetryingBannerUpload] = useState(false);

  const copilotApi = useMemo(
    () => createAiCopilotApi(api, { aiEnabled: isAiBuildEnabled(import.meta.env) }),
    []
  );

  // Rebuild AI draft on page reload when URL has ?g=<ids> and navigation state is gone
  useEffect(() => {
    if (initialAiDraft || urlGenIds.length === 0 || hydratedFromUrlRef.current) {
      return undefined;
    }
    let cancelled = false;

    const rebuild = async () => {
      setRebuildingDraft(true);
      try {
        const generationsByType = await hydrateGenerationsFromIds({
          ids: urlGenIds,
          fetchGeneration: (genId) => copilotApi.getGeneration(genId),
          isCancelled: () => cancelled,
        });
        if (!generationsByType) return;

        const snapshot = readAiCreateSnapshot(urlGenIds.join(','));
        const baseForm = snapshot?.formInputs || {};
        const { selectedFieldKeys, selectedItemIdsByType } = resolveSelectionsFromSnapshot(
          generationsByType,
          snapshot,
          baseForm
        );

        let chosenBanner = null;
        const bannerGen = generationsByType.BANNER;
        const preferredBannerId = urlBannerImageId || snapshot?.selectedBannerImageId || '';
        if (bannerGen?.status === 'SUCCEEDED' && bannerGen.id) {
          const extracted = extractBannerImages(bannerGen);
          const targetMeta =
            extracted.images.find((img) => img.imageId === preferredBannerId) ||
            extracted.images[0] ||
            null;
          if (targetMeta?.url) {
            try {
              const imageBlob = await copilotApi.fetchGenerationImage(targetMeta.url);
              if (!cancelled && imageBlob) {
                chosenBanner = bannerSelectionFromGeneration(bannerGen, {
                  ...targetMeta,
                  blob: imageBlob,
                });
              }
            } catch {
              // Banner fetch failure shouldn't discard the text draft
            }
          }
        }

        if (cancelled) return;
        hydratedFromUrlRef.current = true;
        const draft = buildAiHandoffDraft({
          baseForm,
          generationsByType,
          selectedFieldKeys,
          selectedItemIdsByType,
          chosenBanner,
          brief: snapshot?.brief || '',
        });
        setFromAi(true);
        setVagueTimeHint(draft.vagueTimeHint || '');
        setAiPrefilledBadgeFields(
          new Set(
            (Array.isArray(draft.aiPrefilledFields) ? draft.aiPrefilledFields : []).filter((k) =>
              AI_BADGED_FIELD_KEYS.has(k)
            )
          )
        );
        setAiAssumptions(Array.isArray(draft.assumptions) ? draft.assumptions : []);
        setForm(draft.form);
        setSchedules(draft.schedules);
        setTicketTypes(draft.ticketTypes);
        setTimelines(draft.timelines);
        setChecklistItems(draft.checklistItems);
        if (draft.chosenBanner?.imageBlob) {
          setAppliedBanner(draft.chosenBanner);
        }
      } catch {
        // Leave manual form usable if GET fails
      } finally {
        if (!cancelled) setRebuildingDraft(false);
      }
    };

    rebuild();
    return () => {
      cancelled = true;
    };
  }, [initialAiDraft, urlGenIds, urlBannerImageId, copilotApi]);

  const fieldsNeedingInput = useMemo(
    () => (fromAi ? detectFieldsNeedingInput(form, { vagueTimeHint }) : []),
    [fromAi, form, vagueTimeHint]
  );
  const needsInputSet = useMemo(
    () => new Set(fieldsNeedingInput.map((f) => f.key)),
    [fieldsNeedingInput]
  );

  const jumpToField = (targetStep, fieldKey) => {
    pendingFocusFieldRef.current = fieldKey;
    setStep(targetStep);
  };

  useEffect(() => {
    const fieldKey = pendingFocusFieldRef.current;
    if (!fieldKey) return undefined;
    const timer = setTimeout(() => {
      const el =
        document.querySelector(`[name="${fieldKey}"]`) ||
        document.getElementById(`field-${fieldKey}`);
      if (el && typeof el.focus === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
      pendingFocusFieldRef.current = null;
    }, 80);
    return () => clearTimeout(timer);
  }, [step]);

  const renderNeedsInputBadge = (fieldKey) =>
    fromAi && needsInputSet.has(fieldKey) ? (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
        Cần bạn điền
      </span>
    ) : null;

  const clearAiPrefilledBadge = (fieldKey) => {
    setAiPrefilledBadgeFields((prev) => {
      if (!prev.has(fieldKey)) return prev;
      const next = new Set(prev);
      next.delete(fieldKey);
      return next;
    });
  };

  const renderAiPrefilledBadge = (fieldKey) =>
    fromAi && aiPrefilledBadgeFields.has(fieldKey) && form[fieldKey] ? (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
        AI đọc từ mô tả — kiểm tra lại
      </span>
    ) : null;

  // Idempotent draft save session (kept in state + ref so retries reuse eventId, keys & payload without stale closures)
  const [saveSession, setSaveSession] = useState(null);
  const saveSessionRef = useRef(null);
  const saveActionInFlightRef = useRef(false);
  const updateSaveSession = (nextOrUpdater) => {
    const next =
      typeof nextOrUpdater === 'function'
        ? nextOrUpdater(saveSessionRef.current)
        : nextOrUpdater;
    saveSessionRef.current = next;
    setSaveSession(next);
    return next;
  };
  const isEventCreated = Boolean(saveSession?.eventId);
  const isCreateOutcomeUnknown =
    !isEventCreated &&
    (saveSession?.createOutcome === 'unknown' || saveSession?.createOutcome === 'conflict');
  const isSaveLocked = isSessionLocked(saveSession);

  const selectedCategoryObj = CATEGORIES.find(c => c.value === form.category);

  useEffect(() => () => {
    if (thumbnailPreviewUrl) URL.revokeObjectURL(thumbnailPreviewUrl);
  }, [thumbnailPreviewUrl]);


  const resetRekeyableSession = () => {
    const current = saveSessionRef.current;
    if (current && canRekeySaveSession(current)) {
      updateSaveSession(null);
    }
  };

  const handleInputChange = (e) => {
    if (isSaveLocked || loading) return;
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
    if (AI_BADGED_FIELD_KEYS.has(name)) {
      clearAiPrefilledBadge(name);
    }
    if (name === 'startDate') {
      setSchedules((prev) => reanchorAiScheduleItems(prev, value));
    }
    resetRekeyableSession();
  };

  const handleThumbnailChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (isSaveLocked || loading) return;
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Thumbnail phải là một tệp hình ảnh');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Thumbnail không được vượt quá 5MB');
      return;
    }
    setError('');
    setThumbnailFile(file);
    setThumbnailPreviewUrl(URL.createObjectURL(file));
    if (appliedBanner) {
      setAppliedBanner(null);
      setUploadedBannerUrl('');
      setBannerUploadPending(false);
      setBannerUploadError('');
    }
    resetRekeyableSession();
  };

  // Add schedule item to local list
  const clearScheduleEditor = (clock = eventTimeWindow.startClock) => {
    setNewSchedule({
      ...computeScheduleSlot(clock, eventTimeWindow.maxClock),
      title: '', description: '', speaker: '', location: '', icon: 'schedule',
    });
  };

  const handleAddScheduleItem = () => {
    if (isSaveLocked || loading) return;
    if (!newSchedule.title.trim()) return setError('Vui lòng nhập tiêu đề hoạt động');
    if (!newSchedule.startTime || !newSchedule.endTime) {
      return setError('Vui lòng chọn thời gian bắt đầu và kết thúc');
    }
    const item = scheduleEntry(eventTimeWindow.isSameDay
      ? { ...newSchedule, day: form.startDate.slice(0, 10), endDay: form.startDate.slice(0, 10) }
      : newSchedule, form);
    const issue = scheduleIssue([item], form);
    if (issue) return setError(issue);
    setError('');
    const updated = item.id
      ? schedules.map(s => s.id === item.id ? item : s)
      : [...schedules, { ...item, id: 'sch-' + Date.now() }];
    setSchedules(updated.sort((a, b) => vnWallTimeToMs(a.startTime) - vnWallTimeToMs(b.startTime)));
    clearScheduleEditor(newSchedule.endTime);
    resetRekeyableSession();
  };

  const handleClearSchedules = () => {
    if (loading || isSaveLocked) return;
    setSchedules([]);
    clearScheduleEditor();
    resetRekeyableSession();
  };

  const handleRemoveScheduleItem = (id) => {
    if (loading || isSaveLocked) return;
    if (newSchedule.id === id) clearScheduleEditor();
    setSchedules(prev => prev.filter(s => s.id !== id));
    resetRekeyableSession();
  };

  // Ticket type handlers (Step 4)
  const handleAddTicketType = () => {
    if (isSaveLocked || loading) return;
    if (!newTicket.name.trim()) {
      setError('Vui lòng nhập tên hạng vé (ví dụ: Vé thường, VIP, Miễn phí)');
      return;
    }
    const price = newTicket.price === '' ? 0 : Number(newTicket.price);
    if (!Number.isFinite(price) || price < 0) {
      setError('Giá vé không hợp lệ (nhập 0 nếu miễn phí)');
      return;
    }
    const qty = parseInt(newTicket.totalQuantity, 10);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Số lượng vé phải lớn hơn 0');
      return;
    }
    const maxPerOrder = Math.max(1, parseInt(newTicket.maxPerOrder || 5, 10) || 5);
    setError('');
    setTicketTypes(prev => [
      ...prev,
      {
        id: `tt-${Date.now()}`,
        name: newTicket.name.trim(),
        price,
        totalQuantity: qty,
        maxPerOrder,
        description: newTicket.description?.trim() || '',
      }
    ]);
    setNewTicket({
      name: '',
      price: '',
      totalQuantity: '',
      maxPerOrder: 5,
      description: ''
    });
    resetRekeyableSession();
  };

  const handleRemoveTicketType = (id) => {
    if (loading || isSaveLocked) return;
    setTicketTypes(prev => prev.filter(t => t.id !== id));
    resetRekeyableSession();
  };

  const handleClearTicketTypes = () => {
    if (loading || isSaveLocked) return;
    setTicketTypes([]);
    resetRekeyableSession();
  };

  const handleClearAppliedBanner = () => {
    if (loading || isSaveLocked) return;
    setAppliedBanner(null);
    setUploadedBannerUrl('');
    setBannerUploadPending(false);
    setBannerUploadError('');
    resetRekeyableSession();
  };

  const handleStepNext = () => {
    // Validation for Step 1
    if (step === 1) {
      if (!form.eventFormat) return setError('Vui lòng chọn tổ chức trực tiếp hoặc trực tuyến');
      if (!form.title.trim()) return setError('Vui lòng nhập tên sự kiện');
      if (!form.description.trim()) return setError('Vui lòng nhập mô tả');
      setError('');
    }

    // Validation for Step 2
    if (step === 2) {
      if (form.eventFormat === 'OFFLINE') {
        if (!form.venue.trim()) return setError('Vui lòng nhập tên địa điểm tổ chức');
        if (!form.city.trim()) return setError('Vui lòng nhập thành phố');
        if (!form.address.trim()) return setError('Vui lòng nhập địa chỉ chi tiết');
      } else {
        // Đối với sự kiện Online: Link phòng họp là tùy chọn, có thể bổ sung sau
        if (form.meetingUrl?.trim()) {
          try {
            const parsed = new URL(form.meetingUrl.trim());
            if (!['http:', 'https:'].includes(parsed.protocol)) {
              return setError('Link phòng họp phải bắt đầu bằng http:// hoặc https://');
            }
          } catch {
            return setError('Định dạng Link phòng họp không hợp lệ (cần bắt đầu bằng https://)');
          }
        }
      }

      if (!form.maxAttendees) return setError('Vui lòng nhập số lượng người tham gia tối đa');
      if (parseInt(form.maxAttendees) <= 0) return setError('Số lượng người tham gia tối đa phải lớn hơn 0');
      if (!form.startDate) return setError('Vui lòng nhập thời gian bắt đầu');
      if (!form.endDate) return setError('Vui lòng nhập thời gian kết thúc');

      const start = vnWallTimeToMs(form.startDate);
      const end = vnWallTimeToMs(form.endDate);
      if (start >= end) {
        return setError('Thời gian bắt đầu phải trước thời gian kết thúc');
      }

      if (form.registrationDeadline) {
        const deadline = vnWallTimeToMs(form.registrationDeadline);
        if (deadline > start) {
          return setError('Hạn chót đăng ký phải trước hoặc bằng thời gian bắt đầu');
        }
      }
      setError('');
    }

    // Validation for Step 3 (Lịch trình)
    if (step === 3) {
      if (newSchedule.id) return setError('Hãy lưu hoặc hủy chỉnh sửa hoạt động trước khi tiếp tục.');
      const issue = scheduleIssue(schedules, form);
      if (issue) return setError(issue);
      setError('');
    }

    // Validation for Step 4 (Vé & Giá vé)
    if (step === 4) {
      const issue = ticketIssue(ticketTypes, form.maxAttendees);
      if (issue) return setError(issue);
      setError('');
    }

    setStep(prev => prev + 1);
  };

  const handleStepBack = () => {
    setError('');
    setStep(prev => prev - 1);
  };

  const buildEventPayload = (uploadedThumbnailUrl, uploadedAiBannerUrl) => {
    const isOnline = form.eventFormat === 'ONLINE';

    const venueValue = isOnline ? null : form.venue.trim();
    const addressValue = isOnline ? null : form.address.trim();
    const cityValue = isOnline ? null : form.city.trim();

    const baseTags = isOnline ? ['ONLINE', 'VIRTUAL', form.onlinePlatform] : ['OFFLINE', 'IN_PERSON'];
    const tags = Array.from(new Set([...baseTags, ...(Array.isArray(form.tags) ? form.tags : [])]));

    // BẢO MẬT GATED VIRTUAL VENUE: Không nối link Zoom/passcode vào description public!
    const fullDescription = form.description;

    const onlineConfig = isOnline ? {
      platform: form.onlinePlatform || 'ZOOM',
      meetingUrl: form.meetingUrl?.trim() || '',
      meetingId: form.meetingId?.trim() || '',
      passcode: form.meetingPassword?.trim() || '',
      accessInstructions: form.accessInstructions?.trim() || '',
      opensMinutesBefore: 30
    } : null;

    return {
      title: form.title,
      description: fullDescription,
      category: form.category,
      eventFormat: isOnline ? 'ONLINE' : 'OFFLINE',
      venueId: !isOnline && selectedVenueId ? selectedVenueId : undefined,
      venue: venueValue,
      address: addressValue,
      city: cityValue,
      startDate: vnWallTimeToIso(form.startDate),
      endDate: vnWallTimeToIso(form.endDate),
      registrationDeadline: form.registrationDeadline ? vnWallTimeToIso(form.registrationDeadline) : undefined,
      maxAttendees: form.maxAttendees ? parseInt(form.maxAttendees) : undefined,
      thumbnailUrl: uploadedThumbnailUrl || uploadedAiBannerUrl,
      // Ưu tiên banner AI đã áp dụng; nếu không có thì dùng chung ảnh thumbnail vừa upload.
      bannerUrl: uploadedAiBannerUrl || uploadedThumbnailUrl,
      // Giờ trên form luôn là giờ Việt Nam, bất kể máy organizer đặt múi giờ nào.
      timezone: VN_TIMEZONE,
      tags: tags,
      onlineConfig: onlineConfig
    };
  };

  const draftSaveServices = {
    eventService,
    scheduleService,
    timelineService,
    checklistService,
    ticketTypeService,
  };

  const handleRetryMissingItems = async () => {
    const currentSession = saveSessionRef.current;
    if (!currentSession?.eventId || saveActionInFlightRef.current || loading || retryingBannerUpload) {
      return;
    }
    saveActionInFlightRef.current = true;
    setLoading(true);
    setError('');
    try {
      const result = await executeDraftSave({
        session: currentSession,
        eventPayload: null,
        services: draftSaveServices,
      });
      updateSaveSession(result.session);
      const { shouldOfferBannerRetry } = resolvePostSaveBannerState({
        session: result.session,
        hasAppliedBanner: Boolean(appliedBanner?.imageBlob),
      });
      setBannerUploadPending(shouldOfferBannerRetry);
      if (result.status === 'completed' && !shouldOfferBannerRetry) {
        setSuccess(true);
        setTimeout(() => {
          navigate(redirectPath);
        }, 2000);
      } else if (result.error?.message) {
        setError(result.error.message);
      }
    } catch (err) {
      const errMsg = err.response?.data?.error || err.message || 'Không thể thử lại các mục còn thiếu';
      setError(errMsg);
    } finally {
      saveActionInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleRetryBannerUpload = async () => {
    const currentSession = saveSessionRef.current;
    if (
      !currentSession?.eventId ||
      !appliedBanner?.imageBlob ||
      saveActionInFlightRef.current ||
      loading ||
      retryingBannerUpload
    ) {
      return;
    }
    saveActionInFlightRef.current = true;
    setRetryingBannerUpload(true);
    setBannerUploadError('');
    try {
      const bannerFile = buildBannerUploadFile(
        appliedBanner.imageBlob,
        appliedBanner.imageId
      );
      const res = await retryBannerUpload({
        eventId: currentSession.eventId,
        expectedVersion: currentSession.eventVersion ?? 0,
        bannerFile,
        includeThumbnail: !thumbnailFile,
        services: draftSaveServices,
      });
      if (res.ok) {
        const retryOutcome = applyBannerRetrySuccess(saveSessionRef.current, {
          eventVersion: res.eventVersion,
        });
        updateSaveSession(retryOutcome.session);
        setUploadedBannerUrl(res.bannerUrl);
        setBannerUploadPending(false);
        setBannerUploadError('');
        if (retryOutcome.isCompleted) {
          setSuccess(true);
          setTimeout(() => {
            navigate(redirectPath);
          }, 2000);
        }
      } else {
        setBannerUploadError(
          res.error?.message || 'Không thể tải banner lên. Vui lòng thử lại.'
        );
      }
    } catch (err) {
      setBannerUploadError(
        err.response?.data?.error || err.message || 'Không thể tải banner lên. Vui lòng thử lại.'
      );
    } finally {
      saveActionInFlightRef.current = false;
      setRetryingBannerUpload(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (step < 5) {
      handleStepNext();
      return;
    }
    if (saveActionInFlightRef.current || loading || retryingBannerUpload) {
      return;
    }
    if (!saveSessionRef.current?.eventId) {
      const issue = scheduleIssue(schedules, form) || ticketIssue(ticketTypes, form.maxAttendees);
      if (issue) return setError(issue);
      if (!form.eventFormat) return setError('Vui lòng chọn hình thức tổ chức ở bước 1');
    }
    if (saveSessionRef.current?.eventId) {
      await handleRetryMissingItems();
      return;
    }
    saveActionInFlightRef.current = true;
    setLoading(true);
    setError('');

    try {
      const eventDateStr = form.startDate
        ? form.startDate.split('T')[0]
        : vnToday();

      const activeSession = prepareSaveSession({
        currentSession: saveSessionRef.current,
        schedules,
        timelines,
        checklistItems,
        ticketTypes,
        eventDateStr,
      });
      updateSaveSession(activeSession);

      let payload = activeSession.eventPayload;
      let bannerMissing = Boolean(activeSession.bannerMissing);

      if (!payload) {
        let uploadedThumbnailUrl;
        if (thumbnailFile) {
          if (uploadedThumbnail.file === thumbnailFile && uploadedThumbnail.url) {
            uploadedThumbnailUrl = uploadedThumbnail.url;
          } else {
            const uploadResponse = await eventService.uploadEventMedia(thumbnailFile);
            uploadedThumbnailUrl = eventService.resolveMediaUrl(uploadResponse.data.url);
            setUploadedThumbnail({ file: thumbnailFile, url: uploadedThumbnailUrl });
          }
        }

        let resolvedAiBannerUrl = uploadedBannerUrl || undefined;
        if (appliedBanner?.imageBlob && !resolvedAiBannerUrl) {
          try {
            const bannerFile = buildBannerUploadFile(
              appliedBanner.imageBlob,
              appliedBanner.imageId
            );
            const bannerUploadResponse = await eventService.uploadEventMedia(bannerFile);
            resolvedAiBannerUrl = eventService.resolveMediaUrl(bannerUploadResponse.data.url);
            setUploadedBannerUrl(resolvedAiBannerUrl);
            setBannerUploadPending(false);
            setBannerUploadError('');
          } catch {
            resolvedAiBannerUrl = undefined;
            setBannerUploadPending(true);
            setBannerUploadError(
              'Sự kiện đã được lưu, nhưng tải banner lên thất bại. Bạn có thể thử tải banner lại.'
            );
          }
        }

        bannerMissing = Boolean(appliedBanner?.imageBlob) && !resolvedAiBannerUrl;
        payload = buildEventPayload(uploadedThumbnailUrl, resolvedAiBannerUrl);
      }

      const result = await executeDraftSave({
        session: activeSession,
        eventPayload: payload,
        services: draftSaveServices,
        bannerMissing,
      });
      updateSaveSession(result.session);

      const { shouldOfferBannerRetry } = resolvePostSaveBannerState({
        session: result.session,
        hasAppliedBanner: Boolean(appliedBanner?.imageBlob),
      });

      setBannerUploadPending(shouldOfferBannerRetry);
      if (shouldOfferBannerRetry) {
        setBannerUploadError(
          (prev) =>
            prev ||
            'Sự kiện đã được lưu, nhưng tải banner lên thất bại. Bạn có thể thử tải banner lại.'
        );
      }

      if (result.status === 'completed') {
        if (form.eventFormat === 'OFFLINE' && seatMap && result.session?.eventId) {
          const stats = computeSeatStats(seatMap);
          const hasAnyAssigned = Object.keys(stats.byTier).length > 0;
          const preparedMap = hasAnyAssigned
            ? seatMap
            : autoDistributeTiers(seatMap, ticketTypes);
          const keyToUuid = {};
          (result.session.items || []).forEach((item) => {
            if (item.kind === 'ticketType' && item.ownerId && item.clientItemId) {
              keyToUuid[String(item.clientItemId)] = String(item.ownerId);
            }
          });
          const remapped = remapSeatMapTicketTypeIds(preparedMap, keyToUuid);
          await eventService.updateEvent(result.session.eventId, {
            venueId: selectedVenueId || null,
            seatMap: remapped,
          });
        }
        if (!shouldOfferBannerRetry) {
          setSuccess(true);
          setTimeout(() => {
            navigate(redirectPath);
          }, 2000);
        }
      } else if (result.status === 'partial') {
        if (result.error?.message) {
          setError(result.error.message);
        }
      } else if (result.status === 'failed') {
        setError(result.error?.message || 'Không thể tạo sự kiện');
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || err.response?.data?.error || err.message || 'Không thể tạo sự kiện';
      setError(errMsg);
    } finally {
      saveActionInFlightRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight font-headline">
              Tạo sự kiện mới
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
              Thiết lập thông tin, địa điểm và chương trình chi tiết cho sự kiện của bạn.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(redirectPath)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition shadow-2xs self-start sm:self-center cursor-pointer active:scale-95"
          >
            <ArrowLeft className="w-4 h-4 text-slate-500" />
            <span>Quay lại</span>
          </button>
        </div>

        {/* Modern Connected Pills Stepper */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-2">
            {[
              { num: 1, title: 'Thông tin chung', desc: 'Tên, mô tả & hình thức' },
              { num: 2, title: form.eventFormat === 'ONLINE' ? 'Trực tuyến & Thời gian' : 'Địa điểm & Thời gian', desc: form.eventFormat === 'ONLINE' ? 'Nền tảng & link họp' : 'Hội trường & quy mô' },
              { num: 3, title: 'Lịch trình sự kiện', desc: `${schedules.length} mốc hoạt động` },
              { num: 4, title: 'Vé & Giá vé', desc: `${ticketTypes.length} hạng vé` },
              { num: 5, title: 'Hình ảnh & Hoàn tất', desc: 'Banner & xác nhận' },
            ].map((s) => {
              const isPassed = step > s.num;
              const isCurrent = step === s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  disabled={!isPassed && !isCurrent}
                  onClick={() => {
                    if (isPassed) {
                      setError('');
                      setStep(s.num);
                    }
                  }}
                  className={`flex items-start gap-3 p-3 rounded-2xl transition-all text-left ${
                    isCurrent
                      ? 'bg-indigo-50/80 border border-indigo-200/80 shadow-xs ring-2 ring-indigo-500/10'
                      : isPassed
                      ? 'hover:bg-slate-50 cursor-pointer border border-transparent'
                      : 'opacity-50 cursor-not-allowed border border-transparent'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 transition-all ${
                      isPassed
                        ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/25'
                        : isCurrent
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25 ring-4 ring-indigo-500/10'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {isPassed ? <CheckCircle className="w-5 h-5 stroke-[2.5]" /> : s.num}
                  </div>
                  <div className="min-w-0">
                    <p className={`text-xs font-bold truncate ${isCurrent ? 'text-indigo-950 font-black' : isPassed ? 'text-slate-800' : 'text-slate-500'}`}>
                      {s.title}
                    </p>
                    <p className="text-[11px] text-slate-400 font-medium truncate mt-0.5">
                      {s.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Smooth Gradient Progress Track */}
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-4">
            <Motion.div
              className="h-full bg-gradient-to-r from-indigo-500 via-indigo-600 to-blue-500 rounded-full"
              initial={{ width: '0%' }}
              animate={{ width: `${(step / 4) * 100}%` }}
              transition={{ duration: 0.35, ease: 'easeInOut' }}
            />
          </div>
        </div>

        {/* Alerts & Errors */}
        <AnimatePresence>
          {error && (
            <Motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-2xl flex items-start gap-3 shadow-xs"
            >
              <AlertCircle className="w-5 h-5 shrink-0 text-rose-500 mt-0.5" />
              <div className="text-xs sm:text-sm font-semibold">{error}</div>
            </Motion.div>
          )}

          {isEventCreated && !success && countPendingItems(saveSession) > 0 && (
            <Motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-amber-50 border border-amber-200 text-amber-900 p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-bold">
                    {getPartialSaveMessage(countPendingItems(saveSession))}
                  </p>
                  <p className="text-[11px] text-amber-700">
                    Sự kiện đã được tạo trên hệ thống. Biểu mẫu và danh sách đã được khóa để tránh sai lệch; bấm thử lại để chỉ gửi các mục còn thiếu (mọi chỉnh sửa thêm thực hiện ở trang chỉnh sửa sự kiện).
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={loading || retryingBannerUpload}
                  onClick={handleRetryMissingItems}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Thử lại mục còn thiếu</span>
                </button>
                <button
                  type="button"
                  disabled={loading || retryingBannerUpload}
                  onClick={() => navigate(redirectPath)}
                  className="px-3.5 py-2 rounded-xl border border-amber-300 bg-white hover:bg-amber-100/60 text-amber-900 text-xs font-bold transition cursor-pointer"
                >
                  Về danh sách
                </button>
              </div>
            </Motion.div>
          )}

          {isEventCreated && !success && (bannerUploadPending || saveSession?.bannerMissing) && (
            <Motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-amber-50 border border-amber-200 text-amber-900 p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-bold">
                    {bannerUploadError || 'Sự kiện đã được lưu, nhưng không thể tải banner lên.'}
                  </p>
                  <p className="text-[11px] text-amber-700">
                    Sự kiện của bạn đã được tạo an toàn trên hệ thống. Bấm Thử tải banner lại để tải ảnh banner và gắn vào sự kiện.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={retryingBannerUpload || loading}
                  onClick={handleRetryBannerUpload}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{retryingBannerUpload ? 'Đang tải banner...' : 'Thử tải banner lại'}</span>
                </button>
                <button
                  type="button"
                  disabled={retryingBannerUpload || loading}
                  onClick={() => navigate(redirectPath)}
                  className="px-3.5 py-2 rounded-xl border border-amber-300 bg-white hover:bg-amber-100/60 text-amber-900 text-xs font-bold transition cursor-pointer"
                >
                  Về danh sách
                </button>
              </div>
            </Motion.div>
          )}

          {isCreateOutcomeUnknown && !success && (
            <Motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-amber-50 border border-amber-200 text-amber-900 p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-bold">
                    {saveSession?.createOutcome === 'conflict'
                      ? 'Xung đột khóa idempotency khi tạo sự kiện (409)'
                      : 'Chưa xác định được kết quả tạo sự kiện'}
                  </p>
                  <p className="text-[11px] text-amber-700">
                    {saveSession?.createOutcome === 'conflict'
                      ? 'Yêu cầu trước đó với cùng khóa đã được xử lý cho dữ liệu khác. Biểu mẫu được khóa và không tự tạo khóa mới.'
                      : 'Kết nối bị gián đoạn hoặc hết thời gian chờ. Biểu mẫu đã được khóa để giữ nguyên dữ liệu và khóa idempotency, tránh tạo trùng sự kiện.'}
                  </p>
                </div>
              </div>
              {saveSession?.createOutcome === 'unknown' && (
                <button
                  type="button"
                  disabled={loading || retryingBannerUpload}
                  onClick={handleSubmit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Thử lại tạo sự kiện</span>
                </button>
              )}
            </Motion.div>
          )}

          {success && (
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-8 rounded-3xl text-center space-y-4 shadow-xl"
            >
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle className="w-9 h-9 stroke-[2.5px]" />
              </div>
              <h3 className="text-xl font-black font-headline">Tạo sự kiện thành công!</h3>
              <p className="text-sm text-slate-500 font-medium max-w-sm mx-auto leading-relaxed">
                Sự kiện và toàn bộ lịch trình chi tiết đã được lưu thành công. Đang chuyển hướng về trang danh sách...
              </p>
            </Motion.div>
          )}
        </AnimatePresence>

        {/* Form Wizard & Live Preview Split Layout */}
        {!success && (
          <div className="space-y-6">
            {rebuildingDraft && (
              <div className="px-4 py-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold flex items-center gap-2.5">
                <div className="w-4 h-4 border-2 border-indigo-300 border-t-indigo-600 rounded-full animate-spin shrink-0" />
                <span>Đang khôi phục bản nháp từ AI...</span>
              </div>
            )}

            {fromAi && !rebuildingDraft && fieldsNeedingInput.length > 0 && (
              <div className="p-4 sm:p-5 rounded-3xl bg-amber-50/80 border border-amber-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-200/80 text-amber-900">
                      Cần bạn điền ({fieldsNeedingInput.length})
                    </span>
                    <span className="text-xs font-bold text-amber-950">
                      Một số thông tin bắt buộc chưa có trong bản nháp AI
                    </span>
                  </div>
                </div>
                <ul className="space-y-1.5">
                  {fieldsNeedingInput.map((item) => (
                    <li
                      key={item.key}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/90 border border-amber-200/80 text-xs"
                    >
                      <div className="min-w-0 flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900">{item.label}</span>
                        <span className="text-amber-800">{item.hint}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => jumpToField(item.step, item.key)}
                        className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition cursor-pointer shrink-0"
                      >
                        Đi tới bước {item.step}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Form Input Area (8 Columns) */}
              <div className="lg:col-span-7 xl:col-span-8 space-y-6">
                <AnimatePresence mode="wait">
                  {/* STEP 1: BASIC INFORMATION */}
                  {step === 1 && (
                    <Motion.div
                      key="step1"
                      initial={{ opacity: 0, x: 15 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -15 }}
                      transition={{ duration: 0.2 }}
                      className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-6"
                    >
                      <div className="border-b border-slate-100 pb-4 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-base font-black text-slate-900 font-headline">
                            1. Thông tin cơ bản sự kiện
                          </h3>
                          <p className="text-xs text-slate-500 font-medium">Đặt tên, mô tả và chọn phân loại phù hợp cho sự kiện của bạn.</p>
                        </div>
                      </div>

                      {/* Title */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 ml-0.5 flex items-center justify-between">
                          <span className="inline-flex items-center gap-2">
                            <span>Tên sự kiện <span className="text-rose-500">*</span></span>
                            {renderNeedsInputBadge('title')}
                          </span>
                          <span className="text-[11px] font-medium text-slate-400 font-mono">
                            {form.title.length}/100
                          </span>
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={100}
                          disabled={isSaveLocked || loading}
                          name="title"
                          value={form.title}
                          onChange={handleInputChange}
                          placeholder="Ví dụ: Hội thảo Phát triển Kỹ năng AI 2026"
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-bold text-slate-900 placeholder:font-normal placeholder-slate-400 bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                        />
                      </div>

                      {/* Description */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 ml-0.5 flex items-center justify-between">
                          <span className="inline-flex items-center gap-2">
                            <span>Mô tả sự kiện <span className="text-rose-500">*</span></span>
                            {renderNeedsInputBadge('description')}
                          </span>
                          <span className="text-[11px] font-medium text-slate-400 font-mono">
                            {form.description.length} ký tự
                          </span>
                        </label>
                        <textarea
                          required
                          rows={7}
                          disabled={isSaveLocked || loading}
                          name="description"
                          value={form.description}
                          onChange={handleInputChange}
                          placeholder="Mô tả cụ thể về nội dung sự kiện, các diễn giả, lợi ích khi tham gia,..."
                          className="w-full px-4 py-3 rounded-[12px] border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-medium text-slate-800 placeholder-slate-400 resize-y leading-relaxed bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                        />
                        <p className="text-[11px] text-slate-400 font-medium ml-1">
                          Khách mời sẽ đọc thông tin mô tả này trực tiếp trên trang chi tiết sự kiện và trang bán vé.
                        </p>
                      </div>

                      {/* Category Grid Selection */}
                      <div className="space-y-2.5">
                        <label className="text-xs font-bold text-slate-700 ml-0.5">
                          Hạng mục sự kiện <span className="text-rose-500">*</span>
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {CATEGORIES.map((cat) => {
                            const Icon = cat.icon;
                            const isSelected = form.category === cat.value;
                            return (
                              <div
                                key={cat.value}
                                onClick={() => {
                                  if (isSaveLocked || loading) return;
                                  setForm(p => ({ ...p, category: cat.value }));
                                  resetRekeyableSession();
                                }}
                                className={`p-3.5 rounded-2xl border-2 flex flex-col justify-between h-24 transition-all ${
                                  isSaveLocked || loading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:-translate-y-0.5'
                                } ${
                                  isSelected
                                    ? 'border-indigo-600 bg-indigo-50/70 shadow-sm ring-2 ring-indigo-500/20'
                                    : 'border-slate-100 bg-white hover:border-slate-200 shadow-2xs'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <div className={`p-2 rounded-xl ${isSelected ? 'bg-indigo-600 text-white' : cat.bg + ' ' + cat.text}`}>
                                    <Icon className="w-4 h-4" />
                                  </div>
                                  {isSelected && (
                                    <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                                      <CheckCircle className="w-3.5 h-3.5 stroke-[3]" />
                                    </span>
                                  )}
                                </div>
                                <span className={`font-bold text-xs ${isSelected ? 'text-indigo-950 font-black' : 'text-slate-700'}`}>
                                  {cat.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Event Format Selection (OFFLINE vs ONLINE) */}
                      <div className="space-y-3 pt-4 border-t border-slate-100">
                        <div>
                          <label className="text-xs font-bold text-slate-700 ml-0.5 flex flex-wrap items-center gap-2">
                            <span>Hình thức tổ chức sự kiện <span className="text-rose-500">*</span></span>
                            {renderAiPrefilledBadge('eventFormat')}
                          </label>
                          <p className="text-xs text-slate-400 font-medium ml-0.5 mt-0.5">
                            Chọn hình thức tổ chức để thiết lập thông tin địa điểm hoặc phòng họp trực tuyến phù hợp.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {/* OFFLINE CARD */}
                          <div
                            onClick={() => {
                              if (isSaveLocked || loading) return;
                              if (form.eventFormat !== 'OFFLINE') {
                                clearAiPrefilledBadge('eventFormat');
                              }
                              setForm(p => ({ ...p, eventFormat: 'OFFLINE' }));
                              resetRekeyableSession();
                            }}
                            className={`p-4 sm:p-5 rounded-2xl border-2 flex items-start gap-3.5 transition-all ${
                              isSaveLocked || loading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                            } ${
                              form.eventFormat === 'OFFLINE'
                                ? 'border-indigo-600 bg-indigo-50/70 shadow-sm ring-2 ring-indigo-500/20'
                                : 'border-slate-100 bg-white hover:border-slate-200 shadow-2xs'
                            }`}
                          >
                            <div className={`p-3 rounded-xl shrink-0 ${
                              form.eventFormat === 'OFFLINE' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                            }`}>
                              <Building2 className="w-5 h-5" />
                            </div>
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-sm text-slate-900">Trực tiếp (Offline)</span>
                                {form.eventFormat === 'OFFLINE' && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                                    Đã chọn
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 font-medium leading-relaxed">
                                Diễn ra tại hội trường, sân khấu. Khách tham gia check-in bằng mã QR tại quầy.
                              </p>
                            </div>
                          </div>

                          {/* ONLINE CARD */}
                          <div
                            onClick={() => {
                              if (isSaveLocked || loading) return;
                              if (form.eventFormat !== 'ONLINE') {
                                clearAiPrefilledBadge('eventFormat');
                              }
                              setForm(p => ({ ...p, eventFormat: 'ONLINE' }));
                              resetRekeyableSession();
                            }}
                            className={`p-4 sm:p-5 rounded-2xl border-2 flex items-start gap-3.5 transition-all ${
                              isSaveLocked || loading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                            } ${
                              form.eventFormat === 'ONLINE'
                                ? 'border-indigo-600 bg-indigo-50/70 shadow-sm ring-2 ring-indigo-500/20'
                                : 'border-slate-100 bg-white hover:border-slate-200 shadow-2xs'
                            }`}
                          >
                            <div className={`p-3 rounded-xl shrink-0 ${
                              form.eventFormat === 'ONLINE' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                            }`}>
                              <Video className="w-5 h-5" />
                            </div>
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-sm text-slate-900">Trực tuyến (Online)</span>
                                {form.eventFormat === 'ONLINE' && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                                    Đã chọn
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 font-medium leading-relaxed">
                                Tổ chức qua Zoom, Google Meet, Teams hoặc Livestream qua đường dẫn phòng họp.
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </Motion.div>
                  )}

                  {/* STEP 2: TIME, LOCATION OR ONLINE MEETING */}
                  {step === 2 && (
                    <Motion.div
                      key="step2"
                      initial={{ opacity: 0, x: 15 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -15 }}
                      transition={{ duration: 0.2 }}
                      className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-6"
                    >
                      <div className="border-b border-slate-100 pb-4 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          {form.eventFormat === 'ONLINE' ? <Video className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
                        </div>
                        <div>
                          <h3 className="text-base font-black text-slate-900 font-headline">
                            {form.eventFormat === 'ONLINE'
                              ? '2. Nền tảng trực tuyến, Thời gian & Quy mô'
                              : '2. Địa điểm tổ chức, Thời gian & Quy mô'}
                          </h3>
                          <p className="text-xs text-slate-500 font-medium">
                            {form.eventFormat === 'ONLINE'
                              ? 'Cấu hình link phòng họp, nền tảng phát sóng và thời gian diễn ra sự kiện trực tuyến.'
                              : 'Xác định địa điểm tổ chức, thời gian diễn ra và số lượng người tham gia tối đa.'}
                          </p>
                        </div>
                      </div>

                      {/* CONDITIONAL: OFFLINE LOCATION GRID */}
                      {form.eventFormat === 'OFFLINE' ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Venue */}
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-700 ml-0.5 flex items-center gap-2">
                              <span>Tên địa điểm tổ chức <span className="text-rose-500">*</span></span>
                              {renderNeedsInputBadge('venue')}
                            </label>
                            <input
                              type="text"
                              required
                              disabled={isSaveLocked || loading}
                              name="venue"
                              value={form.venue}
                              onChange={handleInputChange}
                              placeholder="Ví dụ: Trung tâm Hội nghị Quốc gia"
                              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-semibold text-slate-900 placeholder:font-normal placeholder-slate-400 bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                          </div>

                          {/* City */}
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-700 ml-0.5 flex items-center gap-2">
                              <span>Thành phố / Tỉnh thành <span className="text-rose-500">*</span></span>
                              {renderNeedsInputBadge('city')}
                            </label>
                            <input
                              type="text"
                              required
                              disabled={isSaveLocked || loading}
                              name="city"
                              value={form.city}
                              onChange={handleInputChange}
                              placeholder="Ví dụ: Hà Nội hoặc TP. Hồ Chí Minh"
                              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-semibold text-slate-900 placeholder:font-normal placeholder-slate-400 bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                          </div>

                          {/* Detailed Address */}
                          <div className="space-y-1.5 md:col-span-2">
                            <label className="text-xs font-bold text-slate-700 ml-0.5 flex items-center gap-2">
                              <span>Địa chỉ chi tiết <span className="text-rose-500">*</span></span>
                              {renderNeedsInputBadge('address')}
                            </label>
                            <input
                              type="text"
                              required
                              disabled={isSaveLocked || loading}
                              name="address"
                              value={form.address}
                              onChange={handleInputChange}
                              placeholder="Ví dụ: Số 57 Phạm Hùng, Mễ Trì, Nam Từ Liêm"
                              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-semibold text-slate-900 placeholder:font-normal placeholder-slate-400 bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                          </div>

                          {/* Seat Map Lookup & Selector based on the 3 fields above */}
                          <EventSeatMapPicker
                            form={form}
                            selectedVenueId={selectedVenueId}
                            seatMap={seatMap}
                            onSelectVenue={handleSelectSurveyedVenue}
                            onClearSeatMap={handleClearSeatMap}
                            onGoCreateVenue={handleGoCreateVenue}
                            restoredVenueId={restoredVenueIdParam}
                            disabled={isSaveLocked || loading}
                          />
                        </div>
                      ) : (
                        /* CONDITIONAL: ONLINE MEETING DETAILS */
                        <div className="space-y-5">
                          {/* Platform Selection */}
                          <div className="space-y-2">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Nền tảng phát sóng / Họp trực tuyến <span className="text-rose-500">*</span>
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              {ONLINE_PLATFORMS.map((plat) => {
                                const Icon = plat.icon;
                                const isSelected = form.onlinePlatform === plat.value;
                                return (
                                  <button
                                    key={plat.value}
                                    type="button"
                                    disabled={isSaveLocked || loading}
                                    onClick={() => {
                                      if (isSaveLocked || loading) return;
                                      setForm(p => ({ ...p, onlinePlatform: plat.value }));
                                      resetRekeyableSession();
                                    }}
                                    className={`p-3.5 rounded-2xl border-2 flex items-center justify-center gap-2.5 transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ${
                                      isSelected
                                        ? 'border-indigo-600 bg-indigo-50/70 shadow-sm ring-2 ring-indigo-500/20'
                                        : 'border-slate-100 bg-white hover:border-slate-200 shadow-2xs'
                                    }`}
                                  >
                                    <div className={`p-2 rounded-xl ${isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                      <Icon className="w-4 h-4" />
                                    </div>
                                    <span className={`text-xs font-bold ${isSelected ? 'text-indigo-950 font-black' : 'text-slate-700'}`}>
                                      {plat.label}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Meeting URL */}
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="text-xs font-bold text-slate-700 ml-0.5 flex items-center gap-1.5">
                                <LinkIcon className="w-3.5 h-3.5 text-indigo-500" />
                                <span>Link phòng họp trực tuyến</span>
                              </label>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                                Không bắt buộc - Có thể bổ sung sau
                              </span>
                            </div>
                            <input
                              type="url"
                              disabled={isSaveLocked || loading}
                              name="meetingUrl"
                              value={form.meetingUrl}
                              onChange={handleInputChange}
                              placeholder={
                                form.onlinePlatform === 'ZOOM'
                                  ? 'Ví dụ: https://zoom.us/j/1234567890 (Tùy chọn)'
                                  : form.onlinePlatform === 'GOOGLE_MEET'
                                  ? 'Ví dụ: https://meet.google.com/abc-defg-hij (Tùy chọn)'
                                  : 'Ví dụ: https://teams.microsoft.com/l/meetup-join/... (Tùy chọn)'
                              }
                              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-semibold text-slate-900 placeholder:font-normal placeholder-slate-400 bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                            <p className="text-[11px] text-slate-400 font-medium ml-1">
                              Bạn có thể để trống và bổ sung link này sau khi tạo sự kiện. Hệ thống sẽ tự gửi cho người tham dự sau khi đăng ký hoặc mua vé thành công.
                            </p>
                          </div>

                          {/* Meeting ID & Password */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="text-xs font-bold text-slate-700 ml-0.5">
                                ID phòng họp (Meeting ID)
                              </label>
                              <input
                                type="text"
                                disabled={isSaveLocked || loading}
                                name="meetingId"
                                value={form.meetingId}
                                onChange={handleInputChange}
                                placeholder="Ví dụ: 890 1234 5678 (Tùy chọn)"
                                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-semibold text-slate-900 placeholder:font-normal placeholder-slate-400 bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-xs font-bold text-slate-700 ml-0.5 flex items-center gap-1.5">
                                <Lock className="w-3.5 h-3.5 text-slate-400" />
                                <span>Mật khẩu phòng họp (Passcode)</span>
                              </label>
                              <input
                                type="text"
                                disabled={isSaveLocked || loading}
                                name="meetingPassword"
                                value={form.meetingPassword}
                                onChange={handleInputChange}
                                placeholder="Ví dụ: 123456 (Tùy chọn)"
                                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-semibold text-slate-900 placeholder:font-normal placeholder-slate-400 bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                              />
                            </div>
                          </div>

                          {/* Access Instructions */}
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Hướng dẫn tham gia & Quy định phòng họp
                            </label>
                            <textarea
                              rows={3}
                              disabled={isSaveLocked || loading}
                              name="accessInstructions"
                              value={form.accessInstructions}
                              onChange={handleInputChange}
                              placeholder="Ví dụ: Vui lòng vào phòng trước 10 phút để kiểm tra âm thanh, đặt tên hiển thị đúng với thông tin đăng ký..."
                              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-xs font-medium text-slate-800 placeholder-slate-400 resize-none bg-white shadow-2xs leading-relaxed disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                          </div>
                        </div>
                      )}

                      {/* Max Attendees */}
                      <div className="space-y-1.5 pt-4 border-t border-slate-100">
                        <label className="text-xs font-bold text-slate-700 ml-0.5 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-indigo-500" />
                          <span>Số lượng người tham gia tối đa <span className="text-rose-500">*</span></span>
                          {renderNeedsInputBadge('maxAttendees')}
                        </label>
                        <input
                          type="number"
                          required
                          disabled={isSaveLocked || loading}
                          name="maxAttendees"
                          value={form.maxAttendees}
                          onChange={handleInputChange}
                          placeholder="Ví dụ: 100"
                          min="1"
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-semibold text-slate-900 placeholder:font-normal placeholder-slate-400 bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                        />
                      </div>

                      {/* Dates Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                        {/* Start Date */}
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 ml-0.5 flex flex-wrap items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                            <span>Thời gian bắt đầu <span className="text-rose-500">*</span></span>
                            {renderNeedsInputBadge('startDate')}
                            {renderAiPrefilledBadge('startDate')}
                          </label>
                          <input
                            type="datetime-local"
                            required
                            disabled={isSaveLocked || loading}
                            name="startDate"
                            value={form.startDate}
                            onChange={handleInputChange}
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-semibold text-slate-900 bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                          />
                        </div>

                        {/* End Date */}
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 ml-0.5 flex flex-wrap items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                            <span>Thời gian kết thúc <span className="text-rose-500">*</span></span>
                            {renderNeedsInputBadge('endDate')}
                            {renderAiPrefilledBadge('endDate')}
                          </label>
                          <input
                            type="datetime-local"
                            required
                            disabled={isSaveLocked || loading}
                            name="endDate"
                            value={form.endDate}
                            onChange={handleInputChange}
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-semibold text-slate-900 bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                          />
                        </div>

                        {/* Registration Deadline */}
                        <div className="space-y-1.5 md:col-span-2">
                          <label className="text-xs font-bold text-slate-700 ml-0.5 flex flex-wrap items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-amber-500" />
                            <span>Hạn chót đăng ký vé (Không bắt buộc)</span>
                            {renderAiPrefilledBadge('registrationDeadline')}
                          </label>
                          <input
                            type="datetime-local"
                            disabled={isSaveLocked || loading}
                            name="registrationDeadline"
                            value={form.registrationDeadline}
                            onChange={handleInputChange}
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-semibold text-slate-900 bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                          />
                        </div>
                      </div>
                    </Motion.div>
                  )}

                  {/* STEP 3: EVENT SCHEDULE & AGENDA TIMELINE */}
                  {step === 3 && (
                    <Motion.div
                      key="step3"
                      initial={{ opacity: 0, x: 15 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -15 }}
                      transition={{ duration: 0.2 }}
                      className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-6"
                    >
                      <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                            <Clock className="w-5 h-5" />
                          </div>
                          <div>
                            <h3 className="text-base font-black text-slate-900 font-headline">
                              3. Lịch trình sự kiện (Timeline / Agenda)
                            </h3>
                            <p className="text-xs text-slate-500 font-medium">
                              Thiết lập các mốc thời gian và hoạt động chi tiết trong sự kiện.
                            </p>
                          </div>
                        </div>
                        {eventTimeWindow.startClock && eventTimeWindow.endClock && (
                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs font-bold">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Khung giờ sự kiện: {eventTimeWindow.startClock} - {eventTimeWindow.endClock}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Existing Schedules Timeline List */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-slate-700 ml-0.5">
                            Danh sách mục hoạt động ({schedules.length})
                          </label>
                          {schedules.length > 0 && !isSaveLocked && (
                            <button
                              type="button"
                              disabled={loading || isSaveLocked}
                              onClick={handleClearSchedules}
                              className="text-xs font-semibold text-rose-500 hover:text-rose-700 disabled:opacity-40 cursor-pointer"
                            >
                              Xóa tất cả
                            </button>
                          )}
                        </div>

                        {schedules.length === 0 ? (
                          <div className="p-8 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200 text-slate-400 space-y-2">
                            <Clock className="w-8 h-8 text-slate-300 mx-auto" />
                            <p className="text-sm font-bold text-slate-700">Chưa có mốc thời gian nào được thêm</p>
                            <p className="text-xs text-slate-400 max-w-sm mx-auto">
                              Hãy thêm các mốc thời gian và hoạt động bên dưới để xây dựng lịch trình sự kiện.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                            {schedules.map((item, idx) => (
                              <div
                                key={item.id || idx}
                                className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-2xs hover:shadow-sm hover:border-indigo-200 transition-all flex items-start justify-between gap-4"
                              >
                                <div className="flex items-start gap-3.5 min-w-0">
                                  <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 font-black text-xs">
                                    {idx + 1}
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold">
                                          <Clock className="w-3 h-3" />
                                          <span>{formatScheduleDayLabel(item, schedules, true)} ·</span>
                                          {item.startTime?.includes('T')
                                            ? new Date(item.startTime).toLocaleTimeString('vi-VN', { timeZone: VN_TIMEZONE, hour: '2-digit', minute: '2-digit' })
                                            : (item.startTime || item.startClock || '')}
                                          {' - '}
                                          {item.endTime?.includes('T')
                                            ? new Date(item.endTime).toLocaleTimeString('vi-VN', { timeZone: VN_TIMEZONE, hour: '2-digit', minute: '2-digit' })
                                            : (item.endTime || item.endClock || '')}
                                        </span>
                                      {!form.startDate && !item.startTime && (item.startClock || item.endClock) && (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 text-[11px] font-semibold border border-amber-200/70">
                                          Sẽ gắn vào ngày bắt đầu ở bước 2
                                        </span>
                                      )}
                                      {item.location && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-medium">
                                          <MapPin className="w-3 h-3 text-slate-400" />
                                          {item.location}
                                        </span>
                                      )}
                                      {item.speaker && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 text-[11px] font-bold border border-amber-200/50">
                                          <User className="w-3 h-3 text-amber-600" />
                                          {item.speaker}
                                        </span>
                                      )}
                                    </div>
                                    <h4 className="font-bold text-slate-900 text-sm leading-snug">{item.title}</h4>
                                    {item.description && (
                                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{item.description}</p>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={loading || isSaveLocked}
                                  onClick={() => {
                                    setError('');
                                    setNewSchedule(scheduleEdit(item, form));
                                    document.getElementById('schedule-editor')?.scrollIntoView({ block: 'center' });
                                  }}
                                  className="ml-auto p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-[8px] transition disabled:opacity-40 cursor-pointer shrink-0"
                                  title="Sửa mốc lịch trình"
                                  aria-label="Sửa mốc lịch trình"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={loading || isSaveLocked}
                                  onClick={() => handleRemoveScheduleItem(item.id)}
                                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition disabled:opacity-40 cursor-pointer shrink-0"
                                  title="Xóa mốc lịch trình"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Form to Add Schedule Item */}
                      <div id="schedule-editor" className="p-5 rounded-2xl bg-indigo-50/40 border border-indigo-100 space-y-3.5">
                        <h4 className="text-xs font-black text-indigo-950 flex items-center gap-1.5">
                          <Plus className="w-4 h-4 text-indigo-600" />
                          {newSchedule.id ? 'Chỉnh sửa hoạt động' : 'Thêm mục hoạt động mới vào lịch trình'}
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          {!eventTimeWindow.isSameDay && ['day', 'endDay'].map(key => (
                            <label key={key} className="text-xs font-semibold text-slate-700">
                              {key === 'day' ? 'Ngày bắt đầu hoạt động' : 'Ngày kết thúc hoạt động'}
                              <input type="date" disabled={isSaveLocked || loading}
                                min={form.startDate.slice(0, 10)} max={form.endDate.slice(0, 10)}
                                value={newSchedule[key] || newSchedule.day || form.startDate.slice(0, 10)}
                                className="block mt-1 w-full rounded-xl border border-slate-200 bg-white p-3"
                                onChange={e => {
                                  const date = e.target.value;
                                  setNewSchedule(prev => ({
                                    ...prev, [key]: date,
                                    ...(key === 'day' && (!prev.endDay || prev.day === prev.endDay)
                                      ? { endDay: date } : {}),
                                  }));
                                }} />
                            </label>
                          ))}
                          {/* Start Time */}
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Giờ bắt đầu <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="time"
                              disabled={isSaveLocked || loading}
                              min={eventTimeWindow.isSameDay ? eventTimeWindow.startClock : undefined}
                              max={eventTimeWindow.isSameDay ? eventTimeWindow.endClock : undefined}
                              value={newSchedule.startTime}
                              onChange={(e) => setNewSchedule(prev => ({ ...prev, startTime: e.target.value }))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800 shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                          </div>

                          {/* End Time */}
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Giờ kết thúc <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="time"
                              disabled={isSaveLocked || loading}
                              min={eventTimeWindow.isSameDay ? eventTimeWindow.startClock : undefined}
                              max={eventTimeWindow.isSameDay ? eventTimeWindow.endClock : undefined}
                              value={newSchedule.endTime}
                              onChange={(e) => setNewSchedule(prev => ({ ...prev, endTime: e.target.value }))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800 shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                          </div>

                          {/* Title / Work item */}
                          <div className="space-y-1 sm:col-span-2">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Tên hoạt động / Mục làm việc <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="text"
                              disabled={isSaveLocked || loading}
                              placeholder="Ví dụ: Lễ Khai mạc & Giới thiệu đại biểu"
                              value={newSchedule.title}
                              onChange={(e) => setNewSchedule(prev => ({ ...prev, title: e.target.value }))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800 shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                          </div>

                          {/* Speaker */}
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Diễn giả / Người phụ trách (Tùy chọn)
                            </label>
                            <input
                              type="text"
                              disabled={isSaveLocked || loading}
                              placeholder="Ví dụ: TS. Nguyễn Văn A hoặc BTC"
                              value={newSchedule.speaker}
                              onChange={(e) => setNewSchedule(prev => ({ ...prev, speaker: e.target.value }))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800 shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                          </div>

                          {/* Location / Room */}
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Địa điểm / Phòng (Tùy chọn)
                            </label>
                            <input
                              type="text"
                              disabled={isSaveLocked || loading}
                              placeholder="Ví dụ: Hội trường chính hoặc Sảnh A"
                              value={newSchedule.location}
                              onChange={(e) => setNewSchedule(prev => ({ ...prev, location: e.target.value }))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800 shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                          </div>

                          {/* Description */}
                          <div className="space-y-1 sm:col-span-2">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Nội dung chi tiết (Tùy chọn)
                            </label>
                            <textarea
                              rows={2}
                              disabled={isSaveLocked || loading}
                              placeholder="Mô tả cụ thể về nội dung diễn ra trong khoảng thời gian này..."
                              value={newSchedule.description}
                              onChange={(e) => setNewSchedule(prev => ({ ...prev, description: e.target.value }))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-medium text-slate-800 resize-none shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end pt-1">
                          {newSchedule.id && (
                            <button type="button" className="mr-4 text-xs font-semibold"
                              onClick={() => { clearScheduleEditor(); setError(''); }}>Hủy sửa</button>
                          )}
                          <button
                            type="button"
                            disabled={isSaveLocked || loading}
                            onClick={handleAddScheduleItem}
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/25 transition disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            <span>{newSchedule.id ? 'Lưu thay đổi' : 'Thêm vào lịch trình'}</span>
                          </button>
                        </div>
                      </div>
                    </Motion.div>
                  )}

                  {/* STEP 4: TICKET TYPES & PRICING */}
                  {step === 4 && (
                    <Motion.div
                      key="step4"
                      initial={{ opacity: 0, x: 15 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -15 }}
                      transition={{ duration: 0.2 }}
                      className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-6"
                    >
                      <div className="border-b border-slate-100 pb-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                            <Ticket className="w-5 h-5" />
                          </div>
                          <div>
                            <h3 className="text-base font-black text-slate-900 font-headline">
                              4. Thiết lập hạng vé &amp; Giá vé
                            </h3>
                            <p className="text-xs text-slate-500 font-medium">
                              Cấu hình hạng vé sẵn trước khi lưu. Sau khi Admin duyệt, bạn chỉ cần bấm Mở bán vé là phát hành ngay.
                            </p>
                          </div>
                        </div>
                        {form.maxAttendees && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
                            <Users className="w-3.5 h-3.5 text-indigo-600" />
                            Quy mô sự kiện: {Number(form.maxAttendees).toLocaleString('vi-VN')} chỗ
                          </span>
                        )}
                      </div>

                      {/* Configured ticket types list */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-slate-700 ml-0.5">
                            Danh sách hạng vé ({ticketTypes.length})
                          </label>
                          {ticketTypes.length > 0 && !isSaveLocked && (
                            <button
                              type="button"
                              disabled={loading || isSaveLocked}
                              onClick={handleClearTicketTypes}
                              className="text-xs font-semibold text-rose-500 hover:text-rose-700 disabled:opacity-40 cursor-pointer"
                            >
                              Xóa tất cả
                            </button>
                          )}
                        </div>

                        {ticketTypes.length === 0 ? (
                          <div className="p-8 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200 text-slate-400 space-y-2">
                            <Ticket className="w-8 h-8 text-slate-300 mx-auto" />
                            <p className="text-sm font-bold text-slate-700">Chưa có hạng vé nào</p>
                            <p className="text-xs text-slate-400 max-w-sm mx-auto">
                              Thêm ít nhất 1 hạng vé bên dưới để Admin kiểm duyệt và tự động mở bán sau khi duyệt.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {ticketTypes.map((tt, idx) => tt.fromAi ? (
                              <fieldset key={tt.id} disabled={loading || isSaveLocked}
                                className="rounded-2xl bg-indigo-50/60 border border-indigo-100 p-4">
                                <legend className="text-xs text-indigo-800 font-semibold">Vé từ mô tả · Kiểm tra trước khi lưu</legend>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                  {[
                                    ['name', 'Hạng vé'], ['price', 'Giá (đ)'],
                                    ['totalQuantity', 'Số lượng'], ['maxPerOrder', 'Tối đa / đơn'],
                                  ].map(([key, label]) => (
                                    <label key={key} className="text-xs font-semibold text-slate-700">
                                      {label}
                                      <input type={key === 'name' ? 'text' : 'number'}
                                        min={key === 'price' ? 0 : 1} step="1"
                                        placeholder="Cần bổ sung" value={tt[key]}
                                        className="mt-1.5 block w-full h-10 border border-slate-200 rounded-[8px] px-3 py-2 bg-white"
                                        onChange={(e) => {
                                          const raw = e.target.value;
                                          const value = key === 'name' || raw === '' ? raw : Number(raw);
                                          setTicketTypes(prev => prev.map(t => t.id === tt.id ? { ...t, [key]: value } : t));
                                          resetRekeyableSession();
                                        }} />
                                    </label>
                                  ))}
                                </div>
                                <div className="flex justify-between mt-2 text-xs">
                                  <span>Nhập giá 0 nếu miễn phí. Mặc định tối đa 5 vé/đơn.</span>
                                  <button type="button" className="font-semibold text-rose-600"
                                    onClick={() => handleRemoveTicketType(tt.id)}>Xóa hạng vé</button>
                                </div>
                              </fieldset>
                            ) : (
                              <div
                                key={tt.id || idx}
                                className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex items-center justify-between gap-4"
                              >
                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-sm text-slate-900">{tt.name}</span>
                                    <span className={`px-2.5 py-0.5 rounded-lg text-xs font-black ${
                                      Number(tt.price) === 0
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-indigo-50 text-indigo-700'
                                    }`}>
                                      {Number(tt.price) === 0 ? 'Miễn phí' : `${Number(tt.price).toLocaleString('vi-VN')} đ`}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-500 font-medium">
                                    Số lượng: <strong className="text-slate-700">{tt.totalQuantity.toLocaleString('vi-VN')}</strong> vé · Tối đa <strong className="text-slate-700">{tt.maxPerOrder}</strong> vé/đơn
                                  </p>
                                  {tt.description && (
                                    <p className="text-xs text-slate-400 line-clamp-1">{tt.description}</p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={loading || isSaveLocked}
                                  onClick={() => handleRemoveTicketType(tt.id)}
                                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition disabled:opacity-40 cursor-pointer shrink-0"
                                  title="Xóa hạng vé"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Add new ticket type form */}
                      {form.eventFormat === 'OFFLINE' && seatMap && (
                        <EventTierSeatAssigner
                          seatMap={seatMap}
                          ticketTypes={ticketTypes}
                          onChangeSeatMap={handleSeatMapTierChange}
                          disabled={isSaveLocked || loading}
                        />
                      )}

                      <div className="p-5 rounded-2xl bg-indigo-50/40 border border-indigo-100 space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-xs font-black text-indigo-950 flex items-center gap-1.5">
                            <Plus className="w-4 h-4 text-indigo-600" />
                            Thêm hạng vé mới
                          </h4>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isSaveLocked || loading}
                              onClick={() => setNewTicket(prev => ({
                                ...prev,
                                name: prev.name || 'Vé Tiêu Chuẩn',
                                price: '0',
                                totalQuantity: prev.totalQuantity || form.maxAttendees || '100',
                              }))}
                              className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-700 text-[11px] font-bold hover:bg-emerald-50 transition cursor-pointer"
                            >
                              + Vé miễn phí
                            </button>
                            <button
                              type="button"
                              disabled={isSaveLocked || loading}
                              onClick={() => setNewTicket(prev => ({
                                ...prev,
                                name: prev.name || 'Vé VIP',
                                price: prev.price || '200000',
                                totalQuantity: prev.totalQuantity || '50',
                              }))}
                              className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-700 text-[11px] font-bold hover:bg-indigo-50 transition cursor-pointer"
                            >
                              + Vé VIP
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div className="space-y-1 sm:col-span-2">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Tên hạng vé <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="text"
                              disabled={isSaveLocked || loading}
                              placeholder="Ví dụ: Vé Thường (Standard), Vé VIP, Early Bird..."
                              value={newTicket.name}
                              onChange={(e) => setNewTicket(prev => ({ ...prev, name: e.target.value }))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800 shadow-2xs"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Giá vé (VNĐ) <span className="text-slate-400 font-normal">(0 = Miễn phí)</span>
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="1000"
                              disabled={isSaveLocked || loading}
                              placeholder="0"
                              value={newTicket.price}
                              onChange={(e) => setNewTicket(prev => ({ ...prev, price: e.target.value }))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800 shadow-2xs"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Số lượng phát hành <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="number"
                              min="1"
                              disabled={isSaveLocked || loading}
                              placeholder="100"
                              value={newTicket.totalQuantity}
                              onChange={(e) => setNewTicket(prev => ({ ...prev, totalQuantity: e.target.value }))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800 shadow-2xs"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Tối đa mỗi đơn
                            </label>
                            <input
                              type="number"
                              min="1"
                              max="20"
                              disabled={isSaveLocked || loading}
                              value={newTicket.maxPerOrder}
                              onChange={(e) => setNewTicket(prev => ({ ...prev, maxPerOrder: e.target.value }))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800 shadow-2xs"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Quyền lợi / Ghi chú (Tùy chọn)
                            </label>
                            <input
                              type="text"
                              disabled={isSaveLocked || loading}
                              placeholder="Ví dụ: Bao gồm tài liệu & teabreak"
                              value={newTicket.description}
                              onChange={(e) => setNewTicket(prev => ({ ...prev, description: e.target.value }))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-medium text-slate-800 shadow-2xs"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            disabled={isSaveLocked || loading}
                            onClick={handleAddTicketType}
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/25 transition disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Thêm hạng vé</span>
                          </button>
                        </div>
                      </div>
                    </Motion.div>
                  )}

                  {/* STEP 5: THUMBNAIL & CONFIRMATION */}
                  {step === 5 && (
                    <Motion.div
                      key="step5"
                      initial={{ opacity: 0, x: 15 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -15 }}
                      transition={{ duration: 0.2 }}
                      className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-6"
                    >
                      <div className="border-b border-slate-100 pb-4 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          <ImageIcon className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-base font-black text-slate-900 font-headline">
                            5. Hình ảnh &amp; Hoàn tất
                          </h3>
                          <p className="text-xs text-slate-500 font-medium">Thêm ảnh đại diện và xem lại tóm tắt sự kiện trước khi lưu. Bạn có thể bấm gửi duyệt ở màn Quản lý sự kiện.</p>
                        </div>
                      </div>

                      {/* Thumbnail upload */}
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label htmlFor="event-thumbnail" className="text-xs font-bold text-slate-700 ml-0.5">
                            Hình ảnh Thumbnail / Banner sự kiện
                          </label>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
                            Không bắt buộc (Tỉ lệ khuyến nghị 16:9)
                          </span>
                        </div>
                        <div className="relative rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 transition-colors hover:border-indigo-400 hover:bg-indigo-50 focus-within:ring-4 focus-within:ring-indigo-500/20">
                          <input
                            id="event-thumbnail"
                            type="file"
                            name="thumbnailFile"
                            accept="image/*"
                            disabled={loading || isSaveLocked}
                            aria-describedby="thumbnail-help"
                            onChange={handleThumbnailChange}
                            className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                          />
                          <div className="flex flex-col items-center gap-3 px-6 py-8 text-center">
                            {thumbnailPreviewUrl || appliedBannerPreviewUrl ? (
                              <img
                                src={thumbnailPreviewUrl || appliedBannerPreviewUrl}
                                alt="Xem trước ảnh thumbnail"
                                className="max-h-56 w-full rounded-xl object-contain shadow-sm"
                              />
                            ) : (
                              <span className="rounded-2xl bg-white p-4 text-indigo-600 shadow-sm border border-slate-100">
                                <ImageIcon className="h-8 w-8" />
                              </span>
                            )}
                            <span className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm shadow-indigo-600/20">
                              {thumbnailFile || appliedBanner ? 'Đổi ảnh khác' : 'Chọn ảnh từ thiết bị'}
                            </span>
                            <p id="thumbnail-help" className="text-xs leading-relaxed text-slate-500">
                              Chọn một tệp hình ảnh PNG, JPG hoặc WEBP, dung lượng tối đa 5 MB.
                            </p>
                          </div>
                        </div>
                        {thumbnailFile && (
                          <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-3">
                            <div className="min-w-0" aria-live="polite">
                              <p className="truncate text-xs font-bold text-slate-800" title={thumbnailFile.name}>{thumbnailFile.name}</p>
                              <p className="mt-0.5 text-[11px] text-slate-500">{(thumbnailFile.size / 1024 / 1024).toFixed(2)} MB</p>
                            </div>
                            <button
                              type="button"
                              disabled={loading || isSaveLocked}
                              onClick={() => {
                                if (loading || isSaveLocked) return;
                                setThumbnailFile(null);
                                setThumbnailPreviewUrl('');
                                setError('');
                                resetRekeyableSession();
                              }}
                              className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                            >
                              Bỏ ảnh
                            </button>
                          </div>
                        )}
                      </div>

                      {appliedBanner && (
                        <div className="flex items-center justify-between gap-4 rounded-[10px] border border-indigo-200/80 bg-indigo-50/60 px-4 py-3">
                          <div className="min-w-0" aria-live="polite">
                            <p className="truncate text-xs font-bold text-indigo-950">
                              Banner AI đã áp dụng ({AI_GENERATED_LABEL})
                            </p>
                            <p className="mt-0.5 text-[11px] text-indigo-700">
                              Chưa tải lên — banner sẽ được tải lên khi bạn bấm Lưu sự kiện.
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={loading || retryingBannerUpload || isSaveLocked}
                            onClick={handleClearAppliedBanner}
                            className="shrink-0 rounded-[8px] px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                          >
                            Bỏ banner AI
                          </button>
                        </div>
                      )}

                      {/* Summary Overview Card */}
                      <div className="p-5 rounded-[12px] bg-slate-50 border border-slate-200/80 space-y-3">
                        <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                          <CheckCircle className="w-4 h-4 text-emerald-600" />
                          Tóm tắt thông tin sự kiện sắp tạo
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div className="p-2.5 rounded-[8px] bg-white border border-slate-100">
                            <span className="text-slate-400 block mb-0.5 font-medium">Tên sự kiện:</span>
                            <p className="font-bold text-slate-900 truncate">{form.title || 'Chưa đặt tên'}</p>
                          </div>

                          <div className="p-2.5 rounded-[8px] bg-white border border-slate-100">
                            <span className="text-slate-400 block mb-0.5 font-medium">Hình thức tổ chức:</span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              {form.eventFormat === 'ONLINE' ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                  <Video className="w-3 h-3" />
                                  Trực tuyến (Online)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  <Building2 className="w-3 h-3" />
                                  Trực tiếp (Offline)
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="p-2.5 rounded-[8px] bg-white border border-slate-100">
                            <span className="text-slate-400 block mb-0.5 font-medium">
                              {form.eventFormat === 'ONLINE' ? 'Nền tảng & Phòng họp:' : 'Địa điểm tổ chức:'}
                            </span>
                            <p className="font-bold text-slate-900 truncate">
                              {form.eventFormat === 'ONLINE'
                                ? `${(ONLINE_PLATFORMS.find(p => p.value === form.onlinePlatform) || ONLINE_PLATFORMS[0]).label} • ${form.meetingUrl?.trim() ? 'Phòng họp đã cấu hình (bảo mật)' : 'Chưa cấu hình link'}`
                                : (form.venue ? formatBannerVenue(form.venue, form.city) : 'Chưa có')}
                            </p>
                          </div>

                          <div className="p-2.5 rounded-[8px] bg-white border border-slate-100">
                            <span className="text-slate-400 block mb-0.5 font-medium">Quy mô tối đa:</span>
                            <p className="font-bold text-slate-900">
                              {form.maxAttendees ? `${Number(form.maxAttendees).toLocaleString('vi-VN')} người tham dự` : 'Chưa giới hạn'}
                            </p>
                          </div>

                          <div className="p-2.5 rounded-[8px] bg-white border border-slate-100">
                            <span className="text-slate-400 block mb-0.5 font-medium">Thời gian bắt đầu:</span>
                            <p className="font-bold text-slate-900">
                              {formatEventStartDisplay(form.startDate) || '—'}
                            </p>
                          </div>

                          <div className="p-2.5 rounded-[8px] bg-white border border-slate-100">
                            <span className="text-slate-400 block mb-0.5 font-medium">Lịch trình làm việc:</span>
                            <p className="font-black text-indigo-600">
                              {schedules.length > 0 ? `${schedules.length} mốc hoạt động đã tạo` : 'Chưa thiết lập (có thể thêm sau)'}
                            </p>
                          </div>

                          <div className="p-2.5 rounded-[8px] bg-white border border-slate-100 sm:col-span-2">
                            <span className="text-slate-400 block mb-0.5 font-medium">Hạng vé &amp; Giá vé:</span>
                            <p className="font-black text-indigo-600">
                              {ticketTypes.length > 0
                                ? `${ticketTypes.length} hạng vé (${ticketTypes.map(t => `${t.name}: ${t.price === '' ? 'Chưa có giá' : Number(t.price) === 0 ? 'Miễn phí' : `${Number(t.price).toLocaleString('vi-VN')} đ`}`).join(' · ')})`
                                : 'Chưa thiết lập hạng vé (có thể thêm sau khi lưu)'}
                            </p>
                          </div>
                        </div>
                        {fromAi && (timelines.length > 0 || checklistItems.length > 0) && (
                          <p className="text-xs font-semibold text-indigo-700 pt-1">
                            Từ bản nháp AI: {timelines.length} mốc chuẩn bị, {checklistItems.length} việc cần làm
                          </p>
                        )}
                      </div>

                      {fromAi && aiAssumptions.length > 0 && (
                        <div className="p-4 rounded-[12px] bg-amber-50/80 border border-amber-200 space-y-1.5 text-xs">
                          <div className="flex items-center gap-2 font-bold text-amber-900">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>AI đã tự giả định — kiểm tra lại</span>
                          </div>
                          <ul className="list-disc list-inside text-amber-800 space-y-0.5">
                            {aiAssumptions.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </Motion.div>
                  )}
                </AnimatePresence>

                {/* Stepper Navigation Buttons */}
                <div className="flex justify-between items-center bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                  <button
                    type="button"
                    disabled={step === 1 || loading || retryingBannerUpload}
                    onClick={handleStepBack}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 font-bold text-xs sm:text-sm text-slate-700 disabled:opacity-30 disabled:pointer-events-none transition active:scale-95 cursor-pointer shadow-2xs"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Trở lại</span>
                  </button>

                  {step < 5 ? (
                    <button
                      key="next-step"
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        handleStepNext();
                      }}
                      className="flex items-center gap-2 px-6 sm:px-8 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm transition shadow-md shadow-indigo-600/25 active:scale-95 cursor-pointer"
                    >
                      <span>Tiếp theo</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      key="create-event"
                      type="submit"
                      disabled={loading || retryingBannerUpload}
                      className="flex items-center gap-2 px-8 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-bold text-xs sm:text-sm transition shadow-md shadow-indigo-600/25 disabled:opacity-50 disabled:pointer-events-none active:scale-95 cursor-pointer"
                    >
                      {loading ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                          <span>Đang xử lý...</span>
                        </>
                      ) : (
                        <>
                          <span>
                            {isEventCreated
                              ? 'Thử lại mục còn thiếu'
                              : isCreateOutcomeUnknown
                              ? 'Thử lại tạo sự kiện'
                              : 'Tạo sự kiện & Lưu cấu hình'}
                          </span>
                          <CheckCircle className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Right: Live Preview Sidebar (4 Columns, sticky) */}
              <div className="lg:col-span-5 xl:col-span-4 hidden lg:block sticky top-6 space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500 px-1">
                  <span className="text-slate-700">
                    Xem trước thẻ sự kiện
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-50 text-indigo-700 border border-indigo-100">
                    Thời gian thực
                  </span>
                </div>

                {/* Event Card Mockup */}
                <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden transition hover:shadow-md">
                  {/* Thumbnail / Header Media */}
                  <div className="h-44 bg-gradient-to-tr from-slate-900 via-indigo-950 to-blue-900 relative overflow-hidden flex items-center justify-center">
                    {appliedBannerPreviewUrl || thumbnailPreviewUrl ? (
                      <>
                        <img
                          src={appliedBannerPreviewUrl || thumbnailPreviewUrl}
                          alt="Preview Thumbnail"
                          className="w-full h-full object-cover"
                        />
                        {appliedBannerPreviewUrl && (
                          <span className="absolute bottom-2.5 left-3 inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900/80 text-white backdrop-blur-xs">
                            {AI_GENERATED_LABEL}
                          </span>
                        )}
                      </>
                    ) : (
                      <div className="text-center p-6 text-white/40 space-y-1.5">
                        <ImageIcon className="w-9 h-9 mx-auto text-white/30" />
                        <p className="text-xs font-medium">Chưa chọn ảnh thumbnail</p>
                      </div>
                    )}

                    {/* Category chip on top of thumbnail */}
                    <div className="absolute top-3 left-3">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold bg-white/95 backdrop-blur-md text-slate-900 shadow-sm">
                        {selectedCategoryObj?.label || 'Chưa chọn'}
                      </span>
                    </div>

                    {/* Format tag */}
                    <div className="absolute top-3 right-3">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold shadow-sm ${
                        form.eventFormat === 'ONLINE'
                          ? 'bg-blue-600 text-white'
                          : 'bg-emerald-600 text-white'
                      }`}>
                        {form.eventFormat === 'ONLINE' ? (
                          <>
                            <Video className="w-3 h-3" />
                            Trực tuyến
                          </>
                        ) : (
                          <>
                            <Building2 className="w-3 h-3" />
                            Trực tiếp
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Card Content */}
                  <div className="p-5 space-y-3.5">
                    <h3 className="font-bold text-slate-900 text-sm sm:text-base line-clamp-2 leading-snug">
                      {form.title || 'Tên sự kiện của bạn sẽ xuất hiện ở đây...'}
                    </h3>

                    <div className="space-y-2 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="font-semibold truncate">
                          {formatEventStartDisplay(form.startDate) || 'Chưa đặt thời gian bắt đầu'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {form.eventFormat === 'ONLINE' ? (
                          <>
                            <Video className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span className="truncate">
                              {ONLINE_PLATFORMS.find(p => p.value === form.onlinePlatform)?.label || 'Phòng họp trực tuyến'}
                            </span>
                          </>
                        ) : (
                          <>
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span className="truncate">
                              {form.venue ? formatBannerVenue(form.venue, form.city) : 'Chưa nhập địa điểm'}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          Quy mô:{' '}
                          <strong className="text-slate-800">
                            {form.maxAttendees ? `${Number(form.maxAttendees).toLocaleString('vi-VN')} người` : 'Chưa giới hạn'}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* Progress tip badge */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                      <span>Lịch trình: <strong className="text-slate-700">{schedules.length}</strong> mốc</span>
                      <span className="text-indigo-600 font-bold">Bước {step}/5</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default CreateEventPage;
