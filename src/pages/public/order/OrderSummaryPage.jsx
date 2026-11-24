import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Calendar,
  MapPin,
  Clock,
  ShieldCheck,
  Ticket,
  ArrowRight,
  ArrowLeft,
  Users,
  Mail,
  User,
  Sparkles,
  Lock,
  AlertCircle,
  CheckCircle2,
  Share2,
  Info,
  CreditCard,
  Building2,
  Video,
  Phone,
  Edit3
} from 'lucide-react';
import { registrationService } from '@/services/attendee/registrationService';
import { eventService } from '@/services/events/eventService';
import { useAuth } from '@/stores/useAuth';
import { eventPath } from '@/lib/eventPath';

const formatCurrency = (val) => {
  if (val === undefined || val === null) return '0 ₫';
  return `${new Intl.NumberFormat('vi-VN').format(val)} ₫`;
};

const formatDate = (dateStr) => {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  return d.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
};

const formatTime = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit'
  });
};

const formatEventScheduleDisplay = (startStr, endStr) => {
  if (!startStr) return 'Thời gian đang cập nhật';
  const start = new Date(startStr);
  if (isNaN(start.getTime())) return 'Thời gian đang cập nhật';

  const startDay = start.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const startTime = start.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit'
  });

  if (!endStr) {
    return startTime ? `${startDay} • ${startTime}` : startDay;
  }

  const end = new Date(endStr);
  if (isNaN(end.getTime())) {
    return startTime ? `${startDay} • ${startTime}` : startDay;
  }

  const endDay = end.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const endTime = end.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit'
  });

  if (start.toDateString() === end.toDateString()) {
    return `${startDay} • ${startTime} - ${endTime}`;
  } else {
    return `${startTime} ${startDay} - ${endTime} ${endDay}`;
  }
};

const OrderSummaryPage = () => {
  const { registrationId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [registration, setRegistration] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Companion tickets allocation state
  // companions: array of { index: number, isAssigned: boolean, name: string, email: string, seat: string }
  const [companions, setCompanions] = useState([]);
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [validationErrors, setValidationErrors] = useState({});

  const [isOnline, setIsOnline] = useState(Boolean(location.state?.isOnline));
  const [event, setEvent] = useState(location.state?.eventData || null);

  useEffect(() => {
    if (!registrationId) {
      setError('Không tìm thấy mã đơn đăng ký.');
      setLoading(false);
      return;
    }

    const fetchDetail = async () => {
      try {
        setLoading(true);
        setError('');
        const res = await registrationService.getMyRegistrationDetail(registrationId);
        const data = res.data;
        if (!data) {
          setError('Không tìm thấy thông tin đơn đăng ký này.');
          return;
        }
        setRegistration(data);
        setBuyerName(user?.fullName || data.userName || 'Người đặt vé');
        setBuyerEmail(user?.email || data.userEmail || '');
        setBuyerPhone(user?.phone || data.userPhone || '');

        let eventData = data.event || location.state?.eventData || {};
        if ((!eventData?.id || !eventData?.startDate) && data.eventId) {
          try {
            const evRes = await eventService.getPublicEventDetail(data.eventId);
            if (evRes?.data) {
              const fetched = evRes.data.data || evRes.data;
              eventData = { ...eventData, ...fetched };
            }
          } catch (e) {
            console.warn('Could not fetch public event detail:', e);
          }
        }
        setEvent(eventData);

        const isOnlineEvent = Boolean(
          location.state?.isOnline !== undefined
            ? location.state.isOnline
            : (
                data?.eventFormat === 'ONLINE' ||
                eventData?.eventFormat === 'ONLINE' ||
                (eventData?.tags && (eventData.tags.includes('ONLINE') || eventData.tags.includes('VIRTUAL'))) ||
                (data?.eventVenue && (data.eventVenue.toLowerCase().includes('trực tuyến') || data.eventVenue.toLowerCase().includes('online'))) ||
                (eventData?.venue && (eventData.venue.toLowerCase().includes('trực tuyến') || eventData.venue.toLowerCase().includes('online'))) ||
                (eventData?.city && eventData.city.toLowerCase() === 'online') ||
                (eventData?.address && eventData.address.toLowerCase().includes('trực tuyến'))
              )
        );

        setIsOnline(isOnlineEvent);

        // Parse seats and tickets quantity
        const quantity = data.quantity || (Array.isArray(data.tickets) ? data.tickets.length : 1);
        
        // Check existing assignments in localStorage
        const storedAssignmentsKey = `ticket_assignments_${registrationId}`;
        const existingAssignments = JSON.parse(localStorage.getItem(storedAssignmentsKey) || '[]');

        // Initialize ticket slots
        const parsedSeats = [];
        if (data.notes && data.notes.includes('Ghế:')) {
          const match = data.notes.match(/Ghế:\s*([^|]+)/);
          if (match && match[1]) {
            parsedSeats.push(...match[1].split(',').map(s => s.trim()).filter(Boolean));
          }
        }

        const initialCompanions = [];
        for (let i = 0; i < quantity; i++) {
          const existing = existingAssignments.find(a => a.ticketIndex === i);
          const defaultBuyerName = user?.fullName || user?.name || data.attendeeName || '';
          const defaultBuyerEmail = user?.email || data.userEmail || data.attendeeEmail || '';

          initialCompanions.push({
            ticketIndex: i,
            seat: parsedSeats[i] || (data.tickets && data.tickets[i]?.seatNumber) || '',
            name: existing?.name !== undefined && existing?.name !== '' ? existing.name : (i === 0 ? defaultBuyerName : ''),
            email: existing?.email !== undefined && existing?.email !== '' ? existing.email : (i === 0 ? defaultBuyerEmail : ''),
            // Online: Always mandatory. Offline: Optional (defaults to false unless previously selected)
            isAssigned: isOnlineEvent ? true : (existing ? Boolean(existing.isAssigned) : false)
          });
        }
        setCompanions(initialCompanions);
      } catch (err) {
        console.error('Failed to load registration summary:', err);
        setError('Không thể tải thông tin tóm tắt đơn hàng. Vui lòng thử lại sau.');
      } finally {
        setLoading(false);
      }
    };

    fetchDetail();
  }, [registrationId, user]);

  const handleToggleAssign = (index) => {
    setCompanions(prev => prev.map((item, idx) => {
      if (idx === index) {
        return { ...item, isAssigned: !item.isAssigned };
      }
      return item;
    }));
  };

  const handleCompanionChange = (index, field, value) => {
    setCompanions(prev => prev.map((item, idx) => {
      if (idx === index) {
        return { ...item, [field]: value };
      }
      return item;
    }));
    // Clear validation error on type
    if (validationErrors[`${index}_${field}`]) {
      setValidationErrors(prev => {
        const next = { ...prev };
        delete next[`${index}_${field}`];
        return next;
      });
    }
  };

  const handleProceedToPayment = () => {
    const errors = {};

    // 1. Validate Buyer contact email (for billing & order receipt)
    if (!buyerEmail || !buyerEmail.trim()) {
      errors['buyer_email'] = 'Vui lòng nhập email người đặt vé để nhận hóa đơn.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail.trim())) {
      errors['buyer_email'] = 'Email người đặt vé không hợp lệ.';
    }

    // 2. Validate Companion tickets based on Online vs Offline
    companions.forEach((comp, idx) => {
      if (isOnline) {
        // ONLINE: Mandatory for all tickets!
        if (!comp.email || !comp.email.trim()) {
          errors[`${idx}_email`] = `Vé #${idx + 1}: Bắt buộc nhập email để nhận link tham gia Online.`;
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(comp.email.trim())) {
          errors[`${idx}_email`] = `Email nhận vé #${idx + 1} không hợp lệ.`;
        }
      } else {
        // OFFLINE: Only validate if isAssigned (Gửi vé qua email riêng) is checked
        if (comp.isAssigned) {
          if (!comp.email || !comp.email.trim()) {
            errors[`${idx}_email`] = `Vui lòng nhập email nhận vé cho Vé #${idx + 1}.`;
          } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(comp.email.trim())) {
            errors[`${idx}_email`] = `Email nhận vé #${idx + 1} không hợp lệ.`;
          }
        }
      }
    });

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      return;
    }

    // Save assignments to localStorage for use in tickets & guest view
    const storedAssignmentsKey = `ticket_assignments_${registrationId}`;
    localStorage.setItem(storedAssignmentsKey, JSON.stringify(companions));

    // Also persist for AttendeeTicketsPage lookup
    sessionStorage.setItem('pendingRegistrationId', String(registrationId));

    // Navigate to VietQR payment page
    navigate(`/checkout/${registrationId}`, {
      state: {
        pendingRegistrationId: String(registrationId),
        companions: companions,
        isOnline: isOnline,
        buyerEmail: buyerEmail,
        buyerName: buyerName,
        buyerPhone: buyerPhone,
        eventData: event || registration?.event || location.state?.eventData
      }
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 border-4 border-indigo-600/20 border-t-indigo-600 rounded-full animate-spin"></div>
          <p className="text-sm font-bold text-slate-500">Đang chuẩn bị tóm tắt đơn hàng...</p>
        </div>
      </div>
    );
  }

  if (error || !registration) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-xl max-w-md w-full text-center">
          <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-slate-900 mb-2">Không tìm thấy đơn hàng</h2>
          <p className="text-sm text-slate-500 mb-6">{error || 'Đơn hàng không tồn tại hoặc đã hết hạn.'}</p>
          <button
            onClick={() => navigate('/events')}
            className="w-full py-3.5 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 transition"
          >
            Khám phá sự kiện khác
          </button>
        </div>
      </div>
    );
  }

  const effectiveEvent = event || registration.event || location.state?.eventData || {};
  const eventTitle = effectiveEvent.title || registration.eventTitle || 'Sự kiện Prestige Planner';
  const eventCover = effectiveEvent.coverImageUrl || effectiveEvent.bannerUrl || effectiveEvent.thumbnailUrl || registration.eventBannerUrl;
  const eventVenue = effectiveEvent.venue || registration.eventVenue || '';
  const eventAddress = effectiveEvent.address || '';
  const eventCity = effectiveEvent.city || '';
  const startDateTime = effectiveEvent.startDate || effectiveEvent.startTime || registration.eventStartDate;
  const endDateTime = effectiveEvent.endDate || effectiveEvent.endTime || registration.eventEndDate;

  const quantity = registration.quantity || (Array.isArray(registration.tickets) ? registration.tickets.length : 1);
  const ticketTypeName = registration.ticketTypeName || (registration.tickets && registration.tickets[0]?.ticketTypeName) || 'Vé tham dự sự kiện';
  const finalAmount = Number(registration.finalAmount || registration.totalAmount || 0);
  const unitPrice = quantity > 0 ? Math.round(finalAmount / quantity) : finalAmount;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans pb-16">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-100 shadow-2xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(-1)}
              className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 transition"
              title="Quay lại"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-indigo-600">Bước 2 / 4</span>
                <span className="text-slate-300">•</span>
                <span className="text-xs font-bold text-slate-400">Xác nhận & Phân bổ vé</span>
              </div>
              <h1 className="text-base font-black text-slate-900">Tóm tắt đơn hàng</h1>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-3 text-xs font-bold text-slate-500">
            <span className="flex items-center gap-1.5 text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-100">
              <ShieldCheck className="w-4 h-4" />
              Bảo chứng thanh toán an toàn
            </span>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8">
        {/* Stepper Indicator */}
        <div className="mb-8 bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-2xs">
          <div className="flex items-center justify-between max-w-4xl mx-auto">
            {/* Step 1 */}
            <div className="flex items-center gap-2 text-emerald-600 font-bold text-xs sm:text-sm">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-black text-xs">
                ✓
              </div>
              <span>1. Chọn vé</span>
            </div>
            <div className="h-0.5 flex-1 bg-indigo-500 mx-2 sm:mx-3 rounded-full"></div>

            {/* Step 2 */}
            <div className="flex items-center gap-2 text-indigo-600 font-black text-xs sm:text-sm">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center font-black text-xs shadow-md shadow-indigo-300">
                2
              </div>
              <span>2. Tóm tắt & Phân bổ</span>
            </div>
            <div className="h-0.5 flex-1 bg-slate-200 mx-2 sm:mx-3 rounded-full"></div>

            {/* Step 3 */}
            <div className="flex items-center gap-2 text-slate-400 font-bold text-xs sm:text-sm">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center font-black text-xs">
                3
              </div>
              <span>3. Thanh toán QR</span>
            </div>
            <div className="h-0.5 flex-1 bg-slate-200 mx-2 sm:mx-3 rounded-full"></div>

            {/* Step 4 */}
            <div className="flex items-center gap-2 text-slate-400 font-bold text-xs sm:text-sm">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center font-black text-xs">
                4
              </div>
              <span>4. Nhận vé điện tử</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column (8 cols): Order Details & Companion Allocation */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-6">
            
            {/* 1. Event Overview Card */}
            <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm hover:shadow-md transition">
              <div className="flex flex-col sm:flex-row gap-5">
                {eventCover ? (
                  <img
                    src={eventCover}
                    alt={eventTitle}
                    className="w-full sm:w-40 h-32 object-cover rounded-2xl border border-slate-100 shrink-0"
                  />
                ) : (
                  <div className="w-full sm:w-40 h-32 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center text-white shrink-0">
                    <Ticket className="w-10 h-10 opacity-70" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-100">
                      {isOnline ? 'Online Webinar' : 'Sự kiện trực tiếp'}
                    </span>
                    <span className="text-xs font-semibold text-slate-400">
                      Mã đơn: #{registration.id?.slice(0, 8) || 'PRESTIGE'}
                    </span>
                  </div>

                  <h2 className="text-xl font-black text-slate-900 tracking-tight mb-3 line-clamp-2">
                    {eventTitle}
                  </h2>

                  <div className="space-y-1.5 text-xs text-slate-600 font-medium">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>{formatEventScheduleDisplay(startDateTime, endDateTime)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {isOnline ? (
                        <>
                          <Video className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span>{eventVenue || 'Tham gia trực tuyến qua link phòng họp'}</span>
                        </>
                      ) : (
                        <>
                          <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span className="truncate">
                            {[
                              eventVenue,
                              [eventAddress, eventCity].filter(Boolean).join(', ')
                            ].filter(Boolean).join(' — ') || 'Địa điểm đang cập nhật'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Selected Ticket Items Card */}
            <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-2">
                <Ticket className="w-4 h-4 text-indigo-600" />
                Chi tiết vé đã chọn
              </h3>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-black text-slate-900">{ticketTypeName}</span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-[10px] font-black uppercase">
                      x {quantity} vé
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Đơn giá: <span className="font-bold text-slate-700">{formatCurrency(unitPrice)}</span> / vé
                  </p>

                  {/* Seat badges if assigned */}
                  {companions.some(c => c.seat) && (
                    <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                      <span className="text-[10px] font-bold text-slate-400">Vị trí ghế:</span>
                      {companions.map((c, idx) => c.seat ? (
                        <span key={idx} className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-mono text-[11px] font-bold shadow-2xs">
                          {c.seat}
                        </span>
                      ) : null)}
                    </div>
                  )}
                </div>

                <div className="text-right">
                  <span className="text-xs text-slate-400 block font-semibold">Tạm tính vé</span>
                  <span className="text-xl font-black text-indigo-700 tracking-tight">
                    {formatCurrency(finalAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Companion Allocation Section */}
            <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                    {isOnline ? <Video className="w-4 h-4" /> : <Users className="w-4 h-4" />}
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                      {isOnline ? 'Thông tin người tham dự Online' : 'Phân bổ người nhận vé'}
                    </h3>
                    <p className="text-xs text-slate-400 font-medium">
                      {isOnline
                        ? 'Bắt buộc nhập email để ban tổ chức gửi link phòng họp cho từng người'
                        : 'Tùy chọn gửi vé riêng cho bạn bè hoặc quét chung tại cổng'}
                    </p>
                  </div>
                </div>

                {/* Fixed Event Format Badge */}
                {isOnline ? (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-700 text-xs font-black shadow-2xs self-start sm:self-auto">
                    <Video className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Sự kiện Trực tuyến (Online)</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold shadow-2xs self-start sm:self-auto">
                    <Building2 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Sự kiện Trực tiếp (Offline)</span>
                  </div>
                )}
              </div>

              {/* Informational Banner */}
              {isOnline ? (
                <div className="p-3.5 rounded-2xl bg-indigo-50/80 border border-indigo-100 text-xs text-indigo-950 flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Quy định vé sự kiện Online:</span>{' '}
                    <span>
                      Hệ thống <strong>bắt buộc nhập email</strong> của tất cả người tham gia để cấp quyền truy cập và gửi link phòng họp riêng (Zoom/Google Meet).
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs text-slate-500 flex items-center gap-2">
                  <Info className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Nếu đi chung nhóm, bạn không cần điền email của bạn bè (quét mã QR tập trung trên máy bạn tại cổng).
                  </span>
                </div>
              )}

              {/* List of Tickets to Assign */}
              <div className="space-y-3 pt-1">
                {companions.map((comp, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-2xl border transition ${
                      isOnline || comp.isAssigned
                        ? 'bg-indigo-50/20 border-indigo-200'
                        : 'bg-white border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="w-6 h-6 rounded-lg bg-slate-900 text-white font-mono text-xs font-black flex items-center justify-center">
                          #{idx + 1}
                        </span>
                        <span className="font-black text-sm text-slate-900">
                          Vé #{idx + 1} {comp.seat && `— Ghế ${comp.seat}`}
                        </span>
                        {isOnline && (
                          idx === 0 ? (
                            <span className="text-[10px] text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 rounded-md font-bold">
                              Mặc định: Người mua (Có thể sửa nếu mua giùm)
                            </span>
                          ) : (
                            <span className="text-[10px] text-sky-800 bg-sky-50 border border-sky-200/80 px-2 py-0.5 rounded-md font-bold">
                              Bạn bè / Người tham dự
                            </span>
                          )
                        )}
                      </div>

                      {/* Offline: Checkbox to send separate ticket */}
                      {!isOnline ? (
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={comp.isAssigned}
                            onChange={() => handleToggleAssign(idx)}
                            className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                          />
                          <span className="text-xs font-bold text-slate-700">
                            Gửi vé qua email riêng
                          </span>
                        </label>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                          <Video className="w-3 h-3" />
                          Vé Online
                        </span>
                      )}
                    </div>

                    {/* Inputs when Online (always) OR Offline (when checked) */}
                    {isOnline || comp.isAssigned ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                            Họ tên người tham dự (Tùy chọn)
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={comp.name}
                              onChange={(e) => handleCompanionChange(idx, 'name', e.target.value)}
                              placeholder={`Người sử dụng vé #${idx + 1}`}
                              className="w-full pl-9 pr-3 py-2 bg-white rounded-lg border border-slate-200 text-xs font-semibold focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                            {isOnline ? 'Email nhận link phòng họp' : 'Email nhận mã QR vé'}{' '}
                            <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="email"
                              value={comp.email}
                              onChange={(e) => handleCompanionChange(idx, 'email', e.target.value)}
                              placeholder="receiver@example.com"
                              className={`w-full pl-9 pr-3 py-2 bg-white rounded-lg border text-xs font-semibold outline-none ${
                                validationErrors[`${idx}_email`]
                                  ? 'border-rose-400 focus:ring-2 focus:ring-rose-400/10'
                                  : 'border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10'
                              }`}
                            />
                          </div>
                          {validationErrors[`${idx}_email`] && (
                            <p className="text-[11px] font-bold text-rose-500 mt-1">
                              {validationErrors[`${idx}_email`]}
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 font-medium italic pt-0.5">
                        Đi cùng người mua (Mã QR hiển thị trên máy người mua để quét tại cổng).
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Buyer Contact Information */}
            <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-2">
                <Mail className="w-4 h-4 text-indigo-600" />
                Thông tin người đặt vé & Nhận hóa đơn
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">
                    Họ và tên người đặt
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 focus:bg-white rounded-lg border border-slate-200 text-xs font-bold text-slate-900 outline-none focus:border-indigo-500 transition"
                      placeholder="Nguyễn Văn A"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">
                    Email nhận hóa đơn <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={buyerEmail}
                      onChange={(e) => {
                        setBuyerEmail(e.target.value);
                        if (validationErrors['buyer_email']) {
                          setValidationErrors(prev => {
                            const n = { ...prev };
                            delete n['buyer_email'];
                            return n;
                          });
                        }
                      }}
                      className={`w-full pl-9 pr-3 py-2.5 bg-slate-50 focus:bg-white rounded-2xl border text-xs font-bold text-slate-900 outline-none transition ${
                        validationErrors['buyer_email'] ? 'border-rose-400' : 'border-slate-200 focus:border-indigo-500'
                      }`}
                      placeholder="name@example.com"
                    />
                  </div>
                  {validationErrors['buyer_email'] && (
                    <p className="text-[10px] font-bold text-rose-500 mt-1">{validationErrors['buyer_email']}</p>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">
                    Số điện thoại liên hệ
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 focus:bg-white rounded-lg border border-slate-200 text-xs font-bold text-slate-900 outline-none focus:border-indigo-500 transition"
                      placeholder="0912 345 678"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (4 cols): Sticky Price Summary & CTA */}
          <div className="lg:col-span-5 xl:col-span-4">
            <div className="sticky top-24 space-y-5">
              
              {/* Payment Summary Box */}
              <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-lg shadow-indigo-100/30">
                <h3 className="text-base font-black text-slate-900 tracking-tight mb-4">
                  Tóm tắt thanh toán
                </h3>

                <div className="space-y-2.5 text-xs font-semibold text-slate-600 pb-4 border-b border-slate-100">
                  <div className="flex justify-between items-center">
                    <span>Giá vé ({quantity} vé)</span>
                    <span className="text-slate-900 font-bold">{formatCurrency(finalAmount)}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-500">
                    <span>Phí dịch vụ</span>
                    <span className="text-emerald-600 font-bold">0 ₫ (Miễn phí)</span>
                  </div>
                </div>

                <div className="py-4 flex justify-between items-baseline">
                  <div>
                    <span className="text-xs font-black uppercase tracking-wider text-slate-400 block">Tổng cộng</span>
                    <span className="text-[10px] font-bold text-slate-400">Đã bao gồm thuế & phí</span>
                  </div>
                  <span className="text-2xl font-black text-indigo-700 font-mono tracking-tight">
                    {formatCurrency(finalAmount)}
                  </span>
                </div>

                {/* Preferred Payment Method */}
                <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-100 text-xs flex items-center gap-3 mb-5">
                  <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center text-indigo-600 shadow-2xs shrink-0 font-bold">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-indigo-950">Chuyển khoản VietQR Napas 24/7</p>
                    <p className="text-[11px] text-indigo-700/80 truncate">Quét mã chuyển khoản tự động xác nhận</p>
                  </div>
                </div>

                {/* Primary Action Button */}
                <button
                  type="button"
                  onClick={handleProceedToPayment}
                  className="w-full py-4 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm tracking-wide shadow-lg shadow-indigo-300 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Tiến hành thanh toán</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-[11px] text-center text-slate-400 font-medium mt-3">
                  Nhấn "Tiến hành thanh toán" để lấy mã chuyển khoản VietQR chính xác.
                </p>
              </div>

            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default OrderSummaryPage;

