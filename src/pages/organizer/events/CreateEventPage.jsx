import React, { useEffect, useState } from 'react';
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
  Sparkles,
  User,
  ListOrdered,
  Video,
  Building2,
  Link as LinkIcon,
  Lock
} from 'lucide-react';
import { eventService } from '@/services/events/eventService';
import { scheduleService } from '@/services/organizer/scheduleService';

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

  // Schedules state
  const [schedules, setSchedules] = useState([]);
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

  useEffect(() => () => {
    if (thumbnailPreviewUrl) URL.revokeObjectURL(thumbnailPreviewUrl);
  }, [thumbnailPreviewUrl]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  };

  const handleThumbnailChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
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
  };

  // Add schedule item to local list
  const handleAddScheduleItem = () => {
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
  };

  const handleRemoveScheduleItem = (id) => {
    setSchedules(prev => prev.filter(s => s.id !== id));
  };

  // Sample templates to quickly populate standard schedule
  const handleLoadSampleSchedules = () => {
    if (form.eventFormat === 'ONLINE') {
      const platformObj = ONLINE_PLATFORMS.find(p => p.value === form.onlinePlatform) || ONLINE_PLATFORMS[0];
      setSchedules([
        {
          id: 'sample-1',
          startTime: '08:00',
          endTime: '08:30',
          title: 'Mở phòng họp & Điểm danh trực tuyến',
          description: 'Ban tổ chức mở phòng chờ, kiểm tra âm thanh, camera và điểm danh thành viên tham gia',
          speaker: 'Ban Kỹ thuật & Điều phối',
          location: `Phòng chờ ${platformObj.label}`,
          icon: 'how_to_reg'
        },
        {
          id: 'sample-2',
          startTime: '08:30',
          endTime: '09:00',
          title: 'Khai mạc Webinar & Giới thiệu chương trình',
          description: 'Tuyên bố lý do, phổ biến nội quy phòng họp trực tuyến và giới thiệu diễn giả',
          speaker: 'Ban Tổ Chức / Host',
          location: platformObj.label,
          icon: 'campaign'
        },
        {
          id: 'sample-3',
          startTime: '09:00',
          endTime: '11:00',
          title: 'Thuyết trình chuyên đề & Thảo luận Q&A trực tuyến',
          description: 'Diễn giả trình bày slide chuyên môn và giải đáp câu hỏi trực tiếp qua khung chat và mic',
          speaker: 'Chuyên gia khách mời',
          location: platformObj.label,
          icon: 'groups'
        },
        {
          id: 'sample-4',
          startTime: '11:00',
          endTime: '11:30',
          title: 'Tổng kết, Khảo sát & Bế mạc Webinar',
          description: 'Gửi link khảo sát đánh giá, chia sẻ tài liệu số và lời cảm ơn từ ban tổ chức',
          speaker: 'Ban Tổ Chức',
          location: platformObj.label,
          icon: 'workspace_premium'
        }
      ]);
    } else {
      setSchedules([
        {
          id: 'sample-1',
          startTime: '08:00',
          endTime: '08:30',
          title: 'Check-in & Đón tiếp đại biểu',
          description: 'Đón tiếp khách mời, phát tài liệu và thẻ đeo đại biểu',
          speaker: 'Ban Lễ Tân',
          location: form.venue || 'Sảnh chính (Main Lobby)',
          icon: 'how_to_reg'
        },
        {
          id: 'sample-2',
          startTime: '08:30',
          endTime: '09:30',
          title: 'Khai mạc & Giới thiệu chương trình',
          description: 'Tuyên bố lý do, giới thiệu đoàn chủ tọa và phát biểu khai mạc',
          speaker: 'Ban Tổ Chức',
          location: 'Hội trường chính',
          icon: 'campaign'
        },
        {
          id: 'sample-3',
          startTime: '09:45',
          endTime: '11:30',
          title: 'Thuyết trình chuyên đề & Tọa đàm thảo luận',
          description: 'Báo cáo chuyên sâu và phần hỏi đáp trực tiếp cùng các chuyên gia hàng đầu',
          speaker: 'Chuyên gia khách mời',
          location: 'Hội trường chính',
          icon: 'groups'
        },
        {
          id: 'sample-4',
          startTime: '11:30',
          endTime: '12:00',
          title: 'Tổng kết & Bế mạc sự kiện',
          description: 'Lời cảm ơn từ ban tổ chức, chụp ảnh lưu niệm và trao chứng nhận tham gia',
          speaker: 'Ban Tổ Chức',
          location: 'Sân khấu trung tâm',
          icon: 'workspace_premium'
        }
      ]);
    }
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

      const start = new Date(form.startDate);
      const end = new Date(form.endDate);
      if (start >= end) {
        return setError('Thời gian bắt đầu phải trước thời gian kết thúc');
      }

      if (form.registrationDeadline) {
        const deadline = new Date(form.registrationDeadline);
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (step < 4) {
      handleStepNext();
      return;
    }
    setLoading(true);
    setError('');

    try {
      let uploadedThumbnailUrl;
      if (thumbnailFile) {
        const uploadResponse = await eventService.uploadEventMedia(thumbnailFile);
        uploadedThumbnailUrl = eventService.resolveMediaUrl(uploadResponse.data.url);
      }

      const isOnline = form.eventFormat === 'ONLINE';
      const platformObj = ONLINE_PLATFORMS.find(p => p.value === form.onlinePlatform) || ONLINE_PLATFORMS[0];
      const platformLabel = platformObj.label;

      const venueValue = isOnline ? `Trực tuyến (${platformLabel})` : form.venue;
      const addressValue = isOnline
        ? (form.meetingUrl?.trim() || `Trực tuyến qua ${platformLabel} (Link phòng họp sẽ được cập nhật sau)`)
        : form.address;
      const cityValue = isOnline ? 'Online' : form.city;

      const tags = isOnline ? ['ONLINE', 'VIRTUAL', form.onlinePlatform] : ['OFFLINE', 'IN_PERSON'];

      let fullDescription = form.description;
      if (isOnline) {
        const onlineDetails = [];
        onlineDetails.push(`\n\n📌 THÔNG TIN THAM DỰ TRỰC TUYẾN:`);
        onlineDetails.push(`- Hình thức: Trực tuyến (Online Webinar)`);
        onlineDetails.push(`- Nền tảng: ${platformLabel}`);
        onlineDetails.push(`- Link tham gia: ${form.meetingUrl?.trim() || 'Ban tổ chức sẽ cập nhật link phòng họp trước giờ diễn ra sự kiện'}`);
        if (form.meetingId?.trim()) onlineDetails.push(`- ID phòng họp: ${form.meetingId.trim()}`);
        if (form.meetingPassword?.trim()) onlineDetails.push(`- Mật khẩu (Passcode): ${form.meetingPassword.trim()}`);
        if (form.accessInstructions?.trim()) onlineDetails.push(`- Hướng dẫn truy cập: ${form.accessInstructions.trim()}`);
        fullDescription += onlineDetails.join('\n');
      }

      const payload = {
        title: form.title,
        description: fullDescription,
        category: form.category,
        venue: venueValue,
        address: addressValue,
        city: cityValue,
        startDate: new Date(form.startDate).toISOString(),
        endDate: new Date(form.endDate).toISOString(),
        registrationDeadline: form.registrationDeadline ? new Date(form.registrationDeadline).toISOString() : undefined,
        maxAttendees: form.maxAttendees ? parseInt(form.maxAttendees) : undefined,
        thumbnailUrl: uploadedThumbnailUrl,
        // Banner dùng chung ảnh vừa upload — FE luôn ưu tiên thumbnailUrl khi hiển thị (lib/eventImage.js).
        bannerUrl: uploadedThumbnailUrl,
        // Múi giờ của máy organizer; backend tự quy về "UTC" nếu trống (EventRepositoryCustomImpl.timezone).
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        tags: tags,
      };

      const res = await eventService.createEvent(payload);
      const createdEventId = res?.data?.id;

      // Persist all configured schedules for the created event
      if (createdEventId && schedules.length > 0) {
        const eventDateStr = form.startDate ? form.startDate.split('T')[0] : new Date().toISOString().split('T')[0];

        for (let i = 0; i < schedules.length; i++) {
          const s = schedules[i];
          if (!s.title?.trim()) continue;

          let startIso, endIso;
          if (s.startTime && s.startTime.includes('T')) {
            startIso = new Date(s.startTime).toISOString();
          } else {
            startIso = new Date(`${eventDateStr}T${s.startTime || '08:00'}:00`).toISOString();
          }

          if (s.endTime && s.endTime.includes('T')) {
            endIso = new Date(s.endTime).toISOString();
          } else {
            endIso = new Date(`${eventDateStr}T${s.endTime || '09:00'}:00`).toISOString();
          }

          // Ensure start_time is before end_time
          if (new Date(startIso) >= new Date(endIso)) {
            endIso = new Date(new Date(startIso).getTime() + 60 * 60 * 1000).toISOString();
          }

          try {
            await scheduleService.createSchedule(createdEventId, {
              title: s.title.trim(),
              description: s.description?.trim() || undefined,
              speaker: s.speaker?.trim() || undefined,
              location: s.location?.trim() || undefined,
              icon: s.icon || 'schedule',
              startTime: startIso,
              endTime: endIso,
              sortOrder: i
            });
          } catch (schErr) {
            console.warn('Lỗi lưu mục lịch trình:', schErr);
          }
        }
      }

      setSuccess(true);
      setTimeout(() => {
        navigate(redirectPath);
      }, 2000);
    } catch (err) {
      const errMsg = err.response?.data?.error || err.message || 'Không thể tạo sự kiện';
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/50 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-black text-slate-900 tracking-tight font-headline">
              Tạo sự kiện mới
            </h1>
            <p className="text-slate-500 text-sm mt-1">Cung cấp các thông tin cần thiết và lịch trình để khởi tạo sự kiện của bạn.</p>
          </div>
          <button
            onClick={() => navigate(redirectPath)}
            className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-bold text-sm transition-all shadow-sm flex items-center gap-2 cursor-pointer"
          >
            Quay lại
          </button>
        </div>

        {/* Progress Bar & Stepper */}
        <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-black text-indigo-600 uppercase tracking-widest">Bước {step} trên 4</span>
            <span className="text-xs font-bold text-slate-400">
              {step === 1 && 'Thông tin cơ bản & Hình thức'}
              {step === 2 && (form.eventFormat === 'ONLINE' ? 'Nền tảng trực tuyến, Thời gian & Quy mô' : 'Thời gian, Địa điểm & Quy mô')}
              {step === 3 && 'Lịch trình sự kiện (Timeline)'}
              {step === 4 && 'Hình ảnh & Hoàn tất'}
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <Motion.div
              className="h-full bg-gradient-to-r from-indigo-500 to-blue-500 rounded-full"
              initial={{ width: '0%' }}
              animate={{ width: `${(step / 4) * 100}%` }}
              transition={{ duration: 0.3 }}
            />
          </div>

          <div className="grid grid-cols-4 gap-2 mt-6">
            {[1, 2, 3, 4].map((num) => (
              <div
                key={num}
                className={`flex items-center gap-2.5 py-1 px-2 border-b-2 transition-all duration-300 ${
                  step >= num
                    ? 'border-indigo-600 text-slate-800 font-bold'
                    : 'border-slate-100 text-slate-400 font-medium'
                }`}
              >
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                  step === num
                    ? 'bg-indigo-600 text-white'
                    : step > num
                    ? 'bg-indigo-100 text-indigo-700'
                    : 'bg-slate-100 text-slate-400'
                }`}>
                  {num}
                </span>
                <span className="text-[11px] uppercase tracking-wider hidden sm:inline">
                  {num === 1 && 'Cơ bản'}
                  {num === 2 && (form.eventFormat === 'ONLINE' ? 'Trực tuyến' : 'Địa điểm')}
                  {num === 3 && 'Lịch trình'}
                  {num === 4 && 'Hoàn tất'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Alerts & Errors */}
        <AnimatePresence>
          {error && (
            <Motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-rose-50 border border-rose-200/50 text-rose-700 p-4 rounded-2xl flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 shrink-0 text-rose-500 mt-0.5" />
              <div className="text-sm font-semibold">{error}</div>
            </Motion.div>
          )}

          {success && (
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-emerald-50 border border-emerald-200/50 text-emerald-800 p-8 rounded-[2rem] text-center space-y-4 shadow-xl"
            >
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle className="w-10 h-10 stroke-[2.5px]" />
              </div>
              <h3 className="text-xl font-black font-headline">Tạo sự kiện thành công!</h3>
              <p className="text-sm text-slate-500 font-medium max-w-sm mx-auto">
                Sự kiện và toàn bộ lịch trình chi tiết đã được lưu thành công. Đang chuyển hướng về trang danh sách...
              </p>
            </Motion.div>
          )}
        </AnimatePresence>

        {/* Form Wizard */}
        {!success && (
          <form onSubmit={handleSubmit} className="space-y-8">
            <AnimatePresence mode="wait">
              {/* STEP 1: BASIC INFORMATION */}
              {step === 1 && (
                <Motion.div
                  key="step1"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.2 }}
                  className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm space-y-6"
                >
                  <div className="border-b border-slate-100 pb-4">
                    <h3 className="text-lg font-black text-slate-800 font-headline flex items-center gap-2">
                      <FileText className="w-5 h-5 text-indigo-600" />
                      Thông tin cơ bản sự kiện
                    </h3>
                    <p className="text-xs text-slate-400 font-medium">Đặt tên, mô tả và phân loại sự kiện.</p>
                  </div>

                  {/* Title */}
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                      Tên sự kiện *
                    </label>
                    <input
                      type="text"
                      required
                      name="title"
                      value={form.title}
                      onChange={handleInputChange}
                      placeholder="Ví dụ: Hội thảo Phát triển Kỹ năng AI 2026"
                      className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-bold text-slate-800 placeholder-slate-400"
                    />
                  </div>

                  {/* Description */}
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                      Mô tả sự kiện *
                    </label>
                    <textarea
                      required
                      rows={5}
                      name="description"
                      value={form.description}
                      onChange={handleInputChange}
                      placeholder="Mô tả cụ thể về nội dung sự kiện, các diễn giả, lợi ích khi tham gia,..."
                      className="w-full px-5 py-4 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-bold text-slate-700 placeholder-slate-400 resize-none leading-relaxed"
                    />
                    <p className="text-[11px] text-slate-400 font-medium ml-1">
                      Nhập toàn bộ thông tin mô tả sự kiện. Khách mời sẽ đọc thông tin này trên trang chi tiết sự kiện.
                    </p>
                  </div>

                  {/* Category Grid Selection */}
                  <div className="space-y-4">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                      Hạng mục sự kiện *
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {CATEGORIES.map((cat) => {
                        const Icon = cat.icon;
                        const isSelected = form.category === cat.value;
                        return (
                          <div
                            key={cat.value}
                            onClick={() => setForm(p => ({ ...p, category: cat.value }))}
                            className={`p-4 rounded-2xl border-2 cursor-pointer flex flex-col justify-between h-28 transition-all hover:translate-y-[-2px] ${
                              isSelected
                                ? 'border-indigo-600 bg-indigo-50/50 shadow-md shadow-indigo-100 dark:shadow-none'
                                : 'border-slate-100 bg-white hover:border-slate-200'
                            }`}
                          >
                            <div className={`p-2 rounded-xl w-fit ${isSelected ? 'bg-indigo-600 text-white' : cat.bg + ' ' + cat.text}`}>
                              <Icon className="w-5 h-5" />
                            </div>
                            <span className="font-black text-sm text-slate-800">{cat.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Event Format Selection (OFFLINE vs ONLINE) */}
                  <div className="space-y-3 pt-4 border-t border-slate-100">
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                        Hình thức tổ chức sự kiện *
                      </label>
                      <p className="text-xs text-slate-400 font-medium ml-1 mt-0.5">
                        Chọn hình thức tổ chức để thiết lập thông tin địa điểm hoặc phòng họp trực tuyến phù hợp.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* OFFLINE CARD */}
                      <div
                        onClick={() => setForm(p => ({ ...p, eventFormat: 'OFFLINE' }))}
                        className={`p-5 rounded-2xl border-2 cursor-pointer flex items-start gap-4 transition-all duration-200 ${
                          form.eventFormat === 'OFFLINE'
                            ? 'border-indigo-600 bg-indigo-50/50 shadow-md shadow-indigo-100 dark:shadow-none'
                            : 'border-slate-100 bg-white hover:border-slate-200'
                        }`}
                      >
                        <div className={`p-3 rounded-xl shrink-0 ${
                          form.eventFormat === 'OFFLINE' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}>
                          <Building2 className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-sm text-slate-900">Trực tiếp (Offline)</span>
                            {form.eventFormat === 'OFFLINE' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                                Đã chọn
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 font-medium leading-relaxed">
                            Diễn ra tại địa điểm thực tế, hội trường, sân khấu. Khách tham gia check-in tại quầy bằng mã QR.
                          </p>
                        </div>
                      </div>

                      {/* ONLINE CARD */}
                      <div
                        onClick={() => setForm(p => ({ ...p, eventFormat: 'ONLINE' }))}
                        className={`p-5 rounded-2xl border-2 cursor-pointer flex items-start gap-4 transition-all duration-200 ${
                          form.eventFormat === 'ONLINE'
                            ? 'border-indigo-600 bg-indigo-50/50 shadow-md shadow-indigo-100 dark:shadow-none'
                            : 'border-slate-100 bg-white hover:border-slate-200'
                        }`}
                      >
                        <div className={`p-3 rounded-xl shrink-0 ${
                          form.eventFormat === 'ONLINE' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}>
                          <Video className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-sm text-slate-900">Trực tuyến (Online)</span>
                            {form.eventFormat === 'ONLINE' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                                Đã chọn
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 font-medium leading-relaxed">
                            Tổ chức qua Zoom, Google Meet, Teams hoặc Livestream. Khách tham gia trực tuyến qua link phòng họp.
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
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.2 }}
                  className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm space-y-6"
                >
                  <div className="border-b border-slate-100 pb-4">
                    <h3 className="text-lg font-black text-slate-800 font-headline flex items-center gap-2">
                      {form.eventFormat === 'ONLINE' ? (
                        <>
                          <Video className="w-5 h-5 text-indigo-600" />
                          Nền tảng trực tuyến, Thời gian & Quy mô
                        </>
                      ) : (
                        <>
                          <MapPin className="w-5 h-5 text-indigo-600" />
                          Thời gian, Địa điểm & Quy mô
                        </>
                      )}
                    </h3>
                    <p className="text-xs text-slate-400 font-medium">
                      {form.eventFormat === 'ONLINE'
                        ? 'Cấu hình link phòng họp, nền tảng phát sóng và thời gian diễn ra sự kiện trực tuyến.'
                        : 'Xác định địa điểm tổ chức, thời gian diễn ra và số lượng người tham gia.'}
                    </p>
                  </div>

                  {/* CONDITIONAL: OFFLINE LOCATION GRID */}
                  {form.eventFormat === 'OFFLINE' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Venue */}
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                          Tên địa điểm tổ chức *
                        </label>
                        <input
                          type="text"
                          required
                          name="venue"
                          value={form.venue}
                          onChange={handleInputChange}
                          placeholder="Ví dụ: Trung tâm Hội nghị Quốc gia"
                          className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-bold text-slate-800 placeholder-slate-400"
                        />
                      </div>

                      {/* City */}
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                          Thành phố *
                        </label>
                        <input
                          type="text"
                          required
                          name="city"
                          value={form.city}
                          onChange={handleInputChange}
                          placeholder="Ví dụ: Hà Nội"
                          className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-bold text-slate-800 placeholder-slate-400"
                        />
                      </div>

                      {/* Detailed Address */}
                      <div className="space-y-2 md:col-span-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                          Địa chỉ chi tiết *
                        </label>
                        <input
                          type="text"
                          required
                          name="address"
                          value={form.address}
                          onChange={handleInputChange}
                          placeholder="Ví dụ: Số 57 Phạm Hùng, Mễ Trì, Nam Từ Liêm"
                          className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-bold text-slate-800 placeholder-slate-400"
                        />
                      </div>
                    </div>
                  ) : (
                    /* CONDITIONAL: ONLINE MEETING DETAILS */
                    <div className="space-y-6">
                      {/* Platform Selection */}
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                          Nền tảng phát sóng / Họp trực tuyến *
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          {ONLINE_PLATFORMS.map((plat) => {
                            const Icon = plat.icon;
                            const isSelected = form.onlinePlatform === plat.value;
                            return (
                              <button
                                key={plat.value}
                                type="button"
                                onClick={() => setForm(p => ({ ...p, onlinePlatform: plat.value }))}
                                className={`p-4 rounded-2xl border-2 flex flex-col items-center justify-center gap-2.5 transition-all cursor-pointer ${
                                  isSelected
                                    ? 'border-indigo-600 bg-indigo-50/60 shadow-sm'
                                    : 'border-slate-100 bg-white hover:border-slate-200'
                                }`}
                              >
                                <div className={`p-2.5 rounded-xl ${isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                  <Icon className="w-5 h-5" />
                                </div>
                                <span className={`text-xs font-bold ${isSelected ? 'text-indigo-900' : 'text-slate-700'}`}>
                                  {plat.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Meeting URL */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1 flex items-center gap-1.5">
                            <LinkIcon className="w-3.5 h-3.5 text-indigo-500" />
                            Link phòng họp / Họp trực tuyến
                          </label>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
                            Không bắt buộc - Có thể bổ sung sau
                          </span>
                        </div>
                        <input
                          type="url"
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
                          className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-bold text-slate-800 placeholder-slate-400"
                        />
                        <p className="text-[11px] text-slate-400 font-medium ml-1">
                          Bạn có thể để trống và bổ sung link này sau khi tạo sự kiện. Hệ thống sẽ gửi cho người tham dự sau khi đăng ký hoặc mua vé thành công.
                        </p>
                      </div>

                      {/* Meeting ID & Password */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                            ID phòng họp (Meeting ID)
                          </label>
                          <input
                            type="text"
                            name="meetingId"
                            value={form.meetingId}
                            onChange={handleInputChange}
                            placeholder="Ví dụ: 890 1234 5678 (Tùy chọn)"
                            className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-bold text-slate-800 placeholder-slate-400"
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1 flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-slate-400" />
                            Mật khẩu / Passcode phòng họp
                          </label>
                          <input
                            type="text"
                            name="meetingPassword"
                            value={form.meetingPassword}
                            onChange={handleInputChange}
                            placeholder="Ví dụ: 123456 (Tùy chọn)"
                            className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-bold text-slate-800 placeholder-slate-400"
                          />
                        </div>
                      </div>

                      {/* Access Instructions */}
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                          Hướng dẫn tham gia & Quy định phòng họp
                        </label>
                        <textarea
                          rows={3}
                          name="accessInstructions"
                          value={form.accessInstructions}
                          onChange={handleInputChange}
                          placeholder="Ví dụ: Vui lòng vào phòng trước 10 phút để kiểm tra âm thanh, đặt tên hiển thị đúng với thông tin đăng ký..."
                          className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-semibold text-slate-800 placeholder-slate-400 resize-none text-xs"
                        />
                      </div>
                    </div>
                  )}

                  {/* Max Attendees */}
                  <div className="space-y-2 pt-4 border-t border-slate-50">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-indigo-500" />
                      Số lượng người tham gia tối đa *
                    </label>
                    <input
                      type="number"
                      required
                      name="maxAttendees"
                      value={form.maxAttendees}
                      onChange={handleInputChange}
                      placeholder="Ví dụ: 100"
                      min="1"
                      className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-bold text-slate-800 placeholder-slate-400"
                    />
                  </div>

                  {/* Dates Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-50">
                    {/* Start Date */}
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        Thời gian bắt đầu *
                      </label>
                      <input
                        type="datetime-local"
                        required
                        name="startDate"
                        value={form.startDate}
                        onChange={handleInputChange}
                        className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-bold text-slate-800"
                      />
                    </div>

                    {/* End Date */}
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        Thời gian kết thúc *
                      </label>
                      <input
                        type="datetime-local"
                        required
                        name="endDate"
                        value={form.endDate}
                        onChange={handleInputChange}
                        className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-bold text-slate-800"
                      />
                    </div>

                    {/* Registration Deadline */}
                    <div className="space-y-2 md:col-span-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-rose-500" />
                        Hạn chót đăng ký vé (Không bắt buộc)
                      </label>
                      <input
                        type="datetime-local"
                        name="registrationDeadline"
                        value={form.registrationDeadline}
                        onChange={handleInputChange}
                        className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-bold text-slate-800"
                      />
                    </div>
                  </div>
                </Motion.div>
              )}

              {/* STEP 3: EVENT SCHEDULE & AGENDA TIMELINE */}
              {step === 3 && (
                <Motion.div
                  key="step3"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.2 }}
                  className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm space-y-8"
                >
                  <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-lg font-black text-slate-800 font-headline flex items-center gap-2">
                        <Clock className="w-5 h-5 text-indigo-600" />
                        Lịch trình sự kiện (Agenda / Timeline)
                      </h3>
                      <p className="text-xs text-slate-400 font-medium">
                        Thiết lập các mốc thời gian và mục làm việc cụ thể. Khách mời và người tham dự sẽ xem được lịch trình này trên trang chi tiết sự kiện.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleLoadSampleSchedules}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-all shadow-sm cursor-pointer shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Áp dụng lịch trình mẫu</span>
                    </button>
                  </div>

                  {/* Existing Schedules Timeline List */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-black uppercase tracking-widest text-slate-400 ml-1">
                        Danh sách mục làm việc ({schedules.length})
                      </label>
                      {schedules.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSchedules([])}
                          className="text-xs font-semibold text-rose-500 hover:text-rose-700 cursor-pointer"
                        >
                          Xóa tất cả
                        </button>
                      )}
                    </div>

                    {schedules.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50/80 rounded-2xl border-2 border-dashed border-slate-200 text-slate-400 space-y-2">
                        <Clock className="w-8 h-8 text-slate-300 mx-auto" />
                        <p className="text-sm font-bold text-slate-600">Chưa có mốc thời gian nào được thêm</p>
                        <p className="text-xs text-slate-400">
                          Hãy thêm các mốc thời gian và mục làm việc bên dưới hoặc bấm nút <strong>"Áp dụng lịch trình mẫu"</strong> để tạo nhanh.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                        {schedules.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            className="p-4 rounded-2xl bg-white border border-slate-100 shadow-sm hover:shadow-md hover:border-indigo-100 transition-all flex items-start justify-between gap-4"
                          >
                            <div className="flex items-start gap-3.5 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 font-black text-xs">
                                {idx + 1}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold">
                                    <Clock className="w-3 h-3" />
                                    {item.startTime} - {item.endTime}
                                  </span>
                                  {item.location && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 text-slate-500 text-[11px] font-medium border border-slate-100">
                                      <MapPin className="w-3 h-3" />
                                      {item.location}
                                    </span>
                                  )}
                                  {item.speaker && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 text-amber-700 text-[11px] font-bold">
                                      <User className="w-3 h-3" />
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
                              onClick={() => handleRemoveScheduleItem(item.id)}
                              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all cursor-pointer shrink-0"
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
                  <div className="p-6 rounded-2xl bg-indigo-50/40 border border-indigo-100 space-y-4">
                    <h4 className="text-xs font-black uppercase tracking-widest text-indigo-900 flex items-center gap-1.5">
                      <Plus className="w-4 h-4 text-indigo-600" />
                      Thêm mục làm việc mới vào lịch trình
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Start Time */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">
                          Giờ bắt đầu *
                        </label>
                        <input
                          type="time"
                          value={newSchedule.startTime}
                          onChange={(e) => setNewSchedule(prev => ({ ...prev, startTime: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800"
                        />
                      </div>

                      {/* End Time */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">
                          Giờ kết thúc *
                        </label>
                        <input
                          type="time"
                          value={newSchedule.endTime}
                          onChange={(e) => setNewSchedule(prev => ({ ...prev, endTime: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800"
                        />
                      </div>

                      {/* Title / Work item */}
                      <div className="space-y-1.5 sm:col-span-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">
                          Tên mục làm việc / Hoạt động *
                        </label>
                        <input
                          type="text"
                          placeholder="Ví dụ: Lễ Khai mạc & Giới thiệu đại biểu"
                          value={newSchedule.title}
                          onChange={(e) => setNewSchedule(prev => ({ ...prev, title: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800"
                        />
                      </div>

                      {/* Speaker */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">
                          Diễn giả / Người phụ trách (Tùy chọn)
                        </label>
                        <input
                          type="text"
                          placeholder="Ví dụ: TS. Nguyễn Văn A hoặc Ban Tổ Chức"
                          value={newSchedule.speaker}
                          onChange={(e) => setNewSchedule(prev => ({ ...prev, speaker: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800"
                        />
                      </div>

                      {/* Location / Room */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">
                          Địa điểm / Phòng (Tùy chọn)
                        </label>
                        <input
                          type="text"
                          placeholder="Ví dụ: Hội trường chính hoặc Sảnh A"
                          value={newSchedule.location}
                          onChange={(e) => setNewSchedule(prev => ({ ...prev, location: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-bold text-slate-800"
                        />
                      </div>

                      {/* Description */}
                      <div className="space-y-1.5 sm:col-span-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">
                          Nội dung chi tiết mục làm việc (Tùy chọn)
                        </label>
                        <textarea
                          rows={2}
                          placeholder="Mô tả cụ thể về nội dung diễn ra trong khoảng thời gian này..."
                          value={newSchedule.description}
                          onChange={(e) => setNewSchedule(prev => ({ ...prev, description: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-xs font-semibold text-slate-800 resize-none"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        onClick={handleAddScheduleItem}
                        className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-md shadow-indigo-200 transition-all active:scale-95 cursor-pointer"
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
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.2 }}
                  className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm space-y-6"
                >
                  <div className="border-b border-slate-100 pb-4">
                    <h3 className="text-lg font-black text-slate-800 font-headline flex items-center gap-2">
                      <ImageIcon className="w-5 h-5 text-indigo-600" />
                      Hình ảnh & Xác nhận khởi tạo
                    </h3>
                    <p className="text-xs text-slate-400 font-medium">Thêm ảnh đại diện và xem lại tóm tắt sự kiện trước khi lưu.</p>
                  </div>

                  {/* Thumbnail upload */}
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor="event-thumbnail" className="text-sm font-bold text-slate-800">
                        Hình ảnh Thumbnail / Banner
                      </label>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-500">Không bắt buộc</span>
                    </div>
                    <div className="relative rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 transition-colors hover:border-indigo-400 hover:bg-indigo-50 focus-within:ring-4 focus-within:ring-indigo-500/20">
                      <input
                        id="event-thumbnail"
                        type="file"
                        name="thumbnailFile"
                        accept="image/*"
                        disabled={loading}
                        aria-describedby="thumbnail-help"
                        onChange={handleThumbnailChange}
                        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                      />
                      <div className="flex flex-col items-center gap-3 px-6 py-8 text-center">
                        {thumbnailPreviewUrl ? (
                          <img src={thumbnailPreviewUrl} alt="Xem trước ảnh thumbnail" className="max-h-56 w-full rounded-xl object-contain" />
                        ) : (
                          <span className="rounded-2xl bg-white p-4 text-indigo-600 shadow-sm">
                            <ImageIcon className="h-8 w-8" />
                          </span>
                        )}
                        <span className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white">
                          {thumbnailFile ? 'Đổi ảnh khác' : 'Chọn ảnh từ thiết bị'}
                        </span>
                        <p id="thumbnail-help" className="text-xs leading-relaxed text-slate-500">
                          Chọn một tệp hình ảnh, dung lượng tối đa 5 MB.
                        </p>
                      </div>
                    </div>
                    {thumbnailFile && (
                      <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                        <div className="min-w-0" aria-live="polite">
                          <p className="truncate text-sm font-semibold text-slate-700" title={thumbnailFile.name}>{thumbnailFile.name}</p>
                          <p className="mt-1 text-xs text-slate-500">{(thumbnailFile.size / 1024 / 1024).toFixed(2)} MB</p>
                        </div>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => {
                            setThumbnailFile(null);
                            setThumbnailPreviewUrl('');
                            setError('');
                          }}
                          className="shrink-0 rounded-lg px-3 py-2 text-xs font-bold text-rose-600 transition-colors hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-rose-500 disabled:opacity-50 cursor-pointer"
                        >
                          Bỏ ảnh
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Summary Overview Card */}
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                    <h4 className="text-xs font-black uppercase tracking-widest text-slate-500">
                      Tóm tắt sự kiện sắp tạo
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                      <div>
                        <span className="text-slate-400">Tên sự kiện:</span>
                        <p className="font-bold text-slate-800">{form.title || 'Chưa đặt tên'}</p>
                      </div>

                      <div>
                        <span className="text-slate-400">Hình thức tổ chức:</span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {form.eventFormat === 'ONLINE' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-blue-100 text-blue-700">
                              <Video className="w-3 h-3" />
                              Trực tuyến (Online)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-indigo-100 text-indigo-700">
                              <Building2 className="w-3 h-3" />
                              Trực tiếp (Offline)
                            </span>
                          )}
                        </div>
                      </div>

                      <div>
                        <span className="text-slate-400">
                          {form.eventFormat === 'ONLINE' ? 'Nền tảng & Phòng họp:' : 'Địa điểm tổ chức:'}
                        </span>
                        <p className="font-bold text-slate-800 break-words">
                          {form.eventFormat === 'ONLINE'
                            ? `${(ONLINE_PLATFORMS.find(p => p.value === form.onlinePlatform) || ONLINE_PLATFORMS[0]).label} • ${form.meetingUrl?.trim() || 'Link sẽ được bổ sung sau'}`
                            : (form.venue ? `${form.venue}, ${form.city}` : 'Chưa có')}
                        </p>
                      </div>

                      <div>
                        <span className="text-slate-400">Quy mô tối đa:</span>
                        <p className="font-bold text-slate-800">
                          {form.maxAttendees ? `${form.maxAttendees} người tham dự` : 'Chưa giới hạn'}
                        </p>
                      </div>

                      <div>
                        <span className="text-slate-400">Thời gian:</span>
                        <p className="font-bold text-slate-800">
                          {form.startDate ? new Date(form.startDate).toLocaleString('vi-VN') : '—'}
                        </p>
                      </div>

                      <div>
                        <span className="text-slate-400">Lịch trình làm việc:</span>
                        <p className="font-black text-indigo-600">
                          {schedules.length > 0 ? `${schedules.length} mốc hoạt động đã tạo` : 'Chưa thiết lập (có thể thêm sau)'}
                        </p>
                      </div>
                    </div>
                  </div>
                </Motion.div>
              )}
            </AnimatePresence>

            {/* Stepper Navigation Buttons */}
            <div className="flex justify-between items-center bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
              <button
                type="button"
                disabled={step === 1 || loading}
                onClick={handleStepBack}
                className="flex items-center gap-2 px-6 py-3.5 rounded-2xl border border-slate-200 hover:bg-slate-50 font-bold text-sm text-slate-600 disabled:opacity-30 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Trở lại
              </button>

              {step < 4 ? (
                <button
                  key="next-step"
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    handleStepNext();
                  }}
                  className="flex items-center gap-2 px-8 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm transition-all shadow-lg shadow-indigo-200 active:scale-95 cursor-pointer"
                >
                  Tiếp theo
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  key="create-event"
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-2 px-10 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:brightness-110 text-white font-black text-sm transition-all shadow-xl shadow-indigo-200 disabled:opacity-50 disabled:pointer-events-none active:scale-95 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                      Đang xử lý...
                    </>
                  ) : (
                    <>
                      Tạo sự kiện & Lưu lịch trình
                      <CheckCircle className="w-4 h-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default CreateEventPage;
