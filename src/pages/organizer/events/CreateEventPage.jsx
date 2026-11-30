import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Trash2,
  User,
  ListOrdered,
  Video,
  Building2,
  Link as LinkIcon,
  Lock,
  RotateCcw
} from 'lucide-react';
import { eventService } from '@/services/events/eventService';
import { scheduleService } from '@/services/organizer/scheduleService';
import { timelineService } from '@/services/organizer/timelineService';
import { checklistService } from '@/services/organizer/checklistService';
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
import CopilotPanel from '@/components/ai/copilot/CopilotPanel.jsx';
import BannerGenerator from '@/components/ai/copilot/banner/BannerGenerator.jsx';
import {
  AI_GENERATED_LABEL,
  buildBannerUploadFile,
} from '@/components/ai/copilot/banner/bannerState.js';
import { VN_TIMEZONE, vnToday, vnWallTimeToIso, vnWallTimeToMs } from '@/lib/vnTime';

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

const CreateEventPage = () => {
  const navigate = useNavigate();
  const redirectPath = '/organizer/events';

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  // Form states
  const [form, setForm] = useState({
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
  });

  // Schedules, timelines & checklist local states
  const [schedules, setSchedules] = useState([]);
  const [timelines, setTimelines] = useState([]);
  const [checklistItems, setChecklistItems] = useState([]);
  const [newSchedule, setNewSchedule] = useState({
    startTime: '08:00',
    endTime: '09:00',
    title: '',
    description: '',
    speaker: '',
    location: '',
    icon: 'schedule'
  });

  // Image preview state
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState('');
  const [uploadedThumbnail, setUploadedThumbnail] = useState({ file: null, url: '' });

  // AI Banner state (AC-65, Decision 33: Apply stores only selected image; upload happens on Save)
  const [appliedBanner, setAppliedBanner] = useState(null);
  const [appliedBannerPreviewUrl, setAppliedBannerPreviewUrl] = useState('');
  const [uploadedBannerUrl, setUploadedBannerUrl] = useState('');
  const [bannerUploadPending, setBannerUploadPending] = useState(false);
  const [bannerUploadError, setBannerUploadError] = useState('');
  const [retryingBannerUpload, setRetryingBannerUpload] = useState(false);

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

  useEffect(() => () => {
    if (appliedBannerPreviewUrl) URL.revokeObjectURL(appliedBannerPreviewUrl);
  }, [appliedBannerPreviewUrl]);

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
    resetRekeyableSession();
  };

  // Add schedule item to local list
  const handleAddScheduleItem = () => {
    if (isSaveLocked || loading) return;
    if (!newSchedule.title.trim()) {
      setError('Vui lòng nhập tiêu đề mục làm việc');
      return;
    }
    if (!newSchedule.startTime || !newSchedule.endTime) {
      setError('Vui lòng chọn thời gian bắt đầu và kết thúc');
      return;
    }
    setError('');
    setSchedules(prev => [
      ...prev,
      {
        ...newSchedule,
        id: `sch-${Date.now()}`
      }
    ]);
    setNewSchedule({
      startTime: newSchedule.endTime || '09:00',
      endTime: '10:00',
      title: '',
      description: '',
      speaker: '',
      location: '',
      icon: 'schedule'
    });
    resetRekeyableSession();
  };

  const handleClearSchedules = () => {
    if (loading || isSaveLocked) return;
    setSchedules([]);
    resetRekeyableSession();
  };

  const handleRemoveScheduleItem = (id) => {
    if (loading || isSaveLocked) return;
    setSchedules(prev => prev.filter(s => s.id !== id));
    resetRekeyableSession();
  };

  const handleRemoveTimelineItem = (clientItemId) => {
    if (loading || isSaveLocked) return;
    setTimelines(prev => prev.filter((t, idx) => String(t.clientItemId || t.id || `tl-${idx}`) !== String(clientItemId)));
    resetRekeyableSession();
  };

  const handleRemoveChecklistItem = (clientItemId) => {
    if (loading || isSaveLocked) return;
    setChecklistItems(prev => prev.filter((c, idx) => String(c.clientItemId || c.id || `chk-${idx}`) !== String(clientItemId)));
    resetRekeyableSession();
  };

  const handleApplyCopilot = (applied) => {
    if (loading || isSaveLocked || !applied) return;
    if (applied.form) setForm(applied.form);
    if (Array.isArray(applied.schedules)) setSchedules(applied.schedules);
    if (Array.isArray(applied.timelines)) setTimelines(applied.timelines);
    if (Array.isArray(applied.checklistItems)) setChecklistItems(applied.checklistItems);
    resetRekeyableSession();
  };

  const handleApplyBanner = (applied) => {
    if (loading || isSaveLocked || !applied?.imageBlob) return;
    setAppliedBanner(applied);
    setAppliedBannerPreviewUrl(URL.createObjectURL(applied.imageBlob));
    setUploadedBannerUrl('');
    setBannerUploadPending(false);
    setBannerUploadError('');
    resetRekeyableSession();
  };

  const handleClearAppliedBanner = () => {
    if (loading || isSaveLocked) return;
    setAppliedBanner(null);
    setAppliedBannerPreviewUrl('');
    setUploadedBannerUrl('');
    setBannerUploadPending(false);
    setBannerUploadError('');
    resetRekeyableSession();
  };

  const handleStepNext = () => {
    // Validation for Step 1
    if (step === 1) {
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
        if (deadline >= start) {
          return setError('Hạn chót đăng ký phải trước thời gian bắt đầu');
        }
      }
      setError('');
    }

    // Validation for Step 3 (Lịch trình)
    if (step === 3) {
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
    const platformObj = ONLINE_PLATFORMS.find(p => p.value === form.onlinePlatform) || ONLINE_PLATFORMS[0];
    const platformLabel = platformObj.label;

    const venueValue = isOnline ? `Trực tuyến (${platformLabel})` : form.venue;
    const addressValue = isOnline
      ? 'Phòng chờ trực tuyến Prestige Planner (Bảo mật link tham dự)'
      : form.address;
    const cityValue = isOnline ? 'Online' : form.city;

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
    if (step < 4) {
      handleStepNext();
      return;
    }
    if (saveActionInFlightRef.current || loading || retryingBannerUpload) {
      return;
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
      const errMsg = err.response?.data?.error || err.message || 'Không thể tạo sự kiện';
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
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-2">
            {[
              { num: 1, title: 'Thông tin chung', desc: 'Tên, mô tả & hình thức' },
              { num: 2, title: form.eventFormat === 'ONLINE' ? 'Trực tuyến & Thời gian' : 'Địa điểm & Thời gian', desc: form.eventFormat === 'ONLINE' ? 'Nền tảng & link họp' : 'Hội trường & quy mô' },
              { num: 3, title: 'Lịch trình sự kiện', desc: `${schedules.length} mốc hoạt động` },
              { num: 4, title: 'Hình ảnh & Hoàn tất', desc: 'Banner & xác nhận' },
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
            {!isSaveLocked && (
              <CopilotPanel
                form={form}
                schedules={schedules}
                timelines={timelines}
                checklistItems={checklistItems}
                onApply={handleApplyCopilot}
              />
            )}

            {(timelines.length > 0 || checklistItems.length > 0) && (
              <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">
                      Mốc chuẩn bị &amp; Công việc đã áp dụng từ Copilot
                    </h3>
                    <p className="text-xs text-amber-700 font-medium mt-0.5">
                      Chưa lưu lên hệ thống — các mục này chỉ được lưu khi bạn bấm Tạo sự kiện.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {timelines.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-slate-700">
                        Timeline chuẩn bị ({timelines.length})
                      </p>
                      <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {timelines.map((t, idx) => {
                          const itemId = t.clientItemId || t.id || `tl-${idx}`;
                          const dueStr = t.endTime || t.startTime;
                          return (
                            <li
                              key={itemId}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/70 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-slate-800 truncate">{t.title}</p>
                                {dueStr && (
                                  <p className="text-[11px] text-slate-500">
                                    Hạn: {new Date(dueStr).toLocaleString('vi-VN')}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={loading || isSaveLocked}
                                onClick={() => handleRemoveTimelineItem(itemId)}
                                aria-label={`Xóa mốc timeline ${t.title}`}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition disabled:opacity-40 cursor-pointer shrink-0"
                                title="Xóa khỏi danh sách trước khi lưu"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {checklistItems.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-slate-700">
                        Danh sách công việc ({checklistItems.length})
                      </p>
                      <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {checklistItems.map((c, idx) => {
                          const itemId = c.clientItemId || c.id || `chk-${idx}`;
                          return (
                            <li
                              key={itemId}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/70 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-slate-800 truncate">{c.title}</p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {[c.category, c.dueAt ? new Date(c.dueAt).toLocaleString('vi-VN') : null]
                                    .filter(Boolean)
                                    .join(' · ') || 'Chưa đặt hạn'}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={loading || isSaveLocked}
                                onClick={() => handleRemoveChecklistItem(itemId)}
                                aria-label={`Xóa công việc ${c.title}`}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition disabled:opacity-40 cursor-pointer shrink-0"
                                title="Xóa khỏi danh sách trước khi lưu"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>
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
                          <span>Tên sự kiện <span className="text-rose-500">*</span></span>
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
                          <span>Mô tả sự kiện <span className="text-rose-500">*</span></span>
                          <span className="text-[11px] font-medium text-slate-400 font-mono">
                            {form.description.length} ký tự
                          </span>
                        </label>
                        <textarea
                          required
                          rows={5}
                          disabled={isSaveLocked || loading}
                          name="description"
                          value={form.description}
                          onChange={handleInputChange}
                          placeholder="Mô tả cụ thể về nội dung sự kiện, các diễn giả, lợi ích khi tham gia,..."
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition text-sm font-medium text-slate-800 placeholder-slate-400 resize-none leading-relaxed bg-white shadow-2xs disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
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
                          <label className="text-xs font-bold text-slate-700 ml-0.5">
                            Hình thức tổ chức sự kiện <span className="text-rose-500">*</span>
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
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Tên địa điểm tổ chức <span className="text-rose-500">*</span>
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
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Thành phố / Tỉnh thành <span className="text-rose-500">*</span>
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
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Địa chỉ chi tiết <span className="text-rose-500">*</span>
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
                          <label className="text-xs font-bold text-slate-700 ml-0.5 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                            <span>Thời gian bắt đầu <span className="text-rose-500">*</span></span>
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
                          <label className="text-xs font-bold text-slate-700 ml-0.5 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                            <span>Thời gian kết thúc <span className="text-rose-500">*</span></span>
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
                          <label className="text-xs font-bold text-slate-700 ml-0.5 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-amber-500" />
                            <span>Hạn chót đăng ký vé (Không bắt buộc)</span>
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
                              Hãy thêm các mốc thời gian bên dưới hoặc bấm nút <strong>"Áp dụng mẫu có sẵn"</strong> để thiết lập nhanh.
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
                                          {item.startTime?.includes('T')
                                            ? new Date(item.startTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
                                            : item.startTime}
                                          {' - '}
                                          {item.endTime?.includes('T')
                                            ? new Date(item.endTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
                                            : item.endTime}
                                        </span>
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
                      <div className="p-5 rounded-2xl bg-indigo-50/40 border border-indigo-100 space-y-3.5">
                        <h4 className="text-xs font-black text-indigo-950 flex items-center gap-1.5">
                          <Plus className="w-4 h-4 text-indigo-600" />
                          Thêm mục hoạt động mới vào lịch trình
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          {/* Start Time */}
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-700 ml-0.5">
                              Giờ bắt đầu <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="time"
                              disabled={isSaveLocked || loading}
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
                          <button
                            type="button"
                            disabled={isSaveLocked || loading}
                            onClick={handleAddScheduleItem}
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/25 transition disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Thêm vào lịch trình</span>
                          </button>
                        </div>
                      </div>
                    </Motion.div>
                  )}

                  {/* STEP 4: THUMBNAIL & CONFIRMATION */}
                  {step === 4 && (
                    <Motion.div
                      key="step4"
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
                            4. Hình ảnh & Xác nhận khởi tạo
                          </h3>
                          <p className="text-xs text-slate-500 font-medium">Thêm ảnh đại diện và xem lại tóm tắt sự kiện trước khi lưu.</p>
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
                            {thumbnailPreviewUrl ? (
                              <img src={thumbnailPreviewUrl} alt="Xem trước ảnh thumbnail" className="max-h-56 w-full rounded-xl object-contain shadow-sm" />
                            ) : (
                              <span className="rounded-2xl bg-white p-4 text-indigo-600 shadow-sm border border-slate-100">
                                <ImageIcon className="h-8 w-8" />
                              </span>
                            )}
                            <span className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm shadow-indigo-600/20">
                              {thumbnailFile ? 'Đổi ảnh khác' : 'Chọn ảnh từ thiết bị'}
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
                        <div className="flex items-center justify-between gap-4 rounded-xl border border-indigo-200/80 bg-indigo-50/60 px-4 py-3">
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
                            className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                          >
                            Bỏ banner AI
                          </button>
                        </div>
                      )}

                      {/* Summary Overview Card */}
                      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                        <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                          <CheckCircle className="w-4 h-4 text-emerald-600" />
                          Tóm tắt thông tin sự kiện sắp tạo
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div className="p-2.5 rounded-xl bg-white border border-slate-100">
                            <span className="text-slate-400 block mb-0.5 font-medium">Tên sự kiện:</span>
                            <p className="font-bold text-slate-900 truncate">{form.title || 'Chưa đặt tên'}</p>
                          </div>

                          <div className="p-2.5 rounded-xl bg-white border border-slate-100">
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

                          <div className="p-2.5 rounded-xl bg-white border border-slate-100">
                            <span className="text-slate-400 block mb-0.5 font-medium">
                              {form.eventFormat === 'ONLINE' ? 'Nền tảng & Phòng họp:' : 'Địa điểm tổ chức:'}
                            </span>
                            <p className="font-bold text-slate-900 truncate">
                              {form.eventFormat === 'ONLINE'
                                ? `${(ONLINE_PLATFORMS.find(p => p.value === form.onlinePlatform) || ONLINE_PLATFORMS[0]).label} • ${form.meetingUrl?.trim() ? 'Phòng họp đã cấu hình (bảo mật)' : 'Chưa cấu hình link'}`
                                : (form.venue ? `${form.venue}, ${form.city}` : 'Chưa có')}
                            </p>
                          </div>

                          <div className="p-2.5 rounded-xl bg-white border border-slate-100">
                            <span className="text-slate-400 block mb-0.5 font-medium">Quy mô tối đa:</span>
                            <p className="font-bold text-slate-900">
                              {form.maxAttendees ? `${Number(form.maxAttendees).toLocaleString('vi-VN')} người tham dự` : 'Chưa giới hạn'}
                            </p>
                          </div>

                          <div className="p-2.5 rounded-xl bg-white border border-slate-100">
                            <span className="text-slate-400 block mb-0.5 font-medium">Thời gian bắt đầu:</span>
                            <p className="font-bold text-slate-900">
                              {form.startDate ? new Date(vnWallTimeToMs(form.startDate)).toLocaleString('vi-VN', { timeZone: VN_TIMEZONE }) : '—'}
                            </p>
                          </div>

                          <div className="p-2.5 rounded-xl bg-white border border-slate-100">
                            <span className="text-slate-400 block mb-0.5 font-medium">Lịch trình làm việc:</span>
                            <p className="font-black text-indigo-600">
                              {schedules.length > 0 ? `${schedules.length} mốc hoạt động đã tạo` : 'Chưa thiết lập (có thể thêm sau)'}
                            </p>
                          </div>
                        </div>
                      </div>
                    </Motion.div>
                  )}
                </AnimatePresence>

                {/* Keep BannerGenerator mounted across steps so leaving & returning to step 4 preserves Idempotency-Key, generation & loaded images */}
                <div
                  className={step === 4 ? 'bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs' : 'hidden'}
                  aria-hidden={step !== 4}
                >
                  <BannerGenerator
                    form={form}
                    schedules={schedules}
                    timelines={timelines}
                    checklistItems={checklistItems}
                    appliedBanner={appliedBanner}
                    disabled={loading || retryingBannerUpload || isSaveLocked}
                    onApply={handleApplyBanner}
                  />
                </div>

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

                  {step < 4 ? (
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
                              : 'Tạo sự kiện & Lưu lịch trình'}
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
                          {form.startDate
                            ? new Date(vnWallTimeToMs(form.startDate)).toLocaleString('vi-VN', {
                                timeZone: VN_TIMEZONE,
                                weekday: 'short',
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit'
                              })
                            : 'Chưa đặt thời gian bắt đầu'}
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
                              {form.venue ? `${form.venue}${form.city ? `, ${form.city}` : ''}` : 'Chưa nhập địa điểm'}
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
                      {(timelines.length > 0 || checklistItems.length > 0) && (
                        <span>
                          Timeline: <strong className="text-slate-700">{timelines.length}</strong> · Checklist: <strong className="text-slate-700">{checklistItems.length}</strong>
                        </span>
                      )}
                      <span className="text-indigo-600 font-bold">Bước {step}/4</span>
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
