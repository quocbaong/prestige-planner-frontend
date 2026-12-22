import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { Heart, Armchair, MessageSquare, Send, X, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { TOPIC_LABELS } from '@/services/core/chatService';
import { useAuth } from '@/stores/useAuth';
import { eventService } from '@/services/events/eventService';
import { registrationService } from '@/services/attendee/registrationService';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import { openAiPopup } from '@/components/ai/aiLauncherVisibility.js';
import { getAiEventEntryState } from '@/components/ai/aiEventEntry.js';
import LandingNavbar from '@/components/common/LandingNavbar';
import LandingFooter from '@/components/common/LandingFooter';
import { bookingAvailability } from '@/lib/booking';
import { eventPath, attendeeEventPath } from '@/lib/eventPath';
import { apiErrorMessage } from '@/lib/errorMessages';
import SeatSelectionModal from './components/SeatSelectionModal';
import { isSeatedEvent } from '@/lib/seatMap/simpleSeatMap';
import { EVENT_IMAGE_PLACEHOLDER } from '@/lib/eventImage';

const categoryMap = {
  MUSIC: { label: 'ÂM NHẠC', icon: 'music_note' },
  TECH: { label: 'CÔNG NGHỆ', icon: 'lan' },
  FOOD: { label: 'ẨM THỰC', icon: 'restaurant' },
  ART: { label: 'NGHỆ THUẬT', icon: 'palette' },
  BUSINESS: { label: 'DOANH NGHIỆP', icon: 'rocket_launch' },
  SPORTS: { label: 'THỂ THAO', icon: 'sports_soccer' },
  EDUCATION: { label: 'GIÁO DỤC', icon: 'school' },
  ENTERTAINMENT: { label: 'GIẢI TRÍ', icon: 'celebration' },
  OTHER: { label: 'KHÁC', icon: 'event' }
};

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
};

const formatTime = (dateStr) => {
  if (!dateStr) return '';
  if (typeof dateStr === 'string' && /^\d{1,2}:\d{2}(:\d{2})?$/.test(dateStr.trim())) {
    return dateStr.trim().slice(0, 5);
  }
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return String(dateStr);
    return date.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return String(dateStr);
  }
};

const formatEventScheduleDisplay = (startStr, endStr) => {
  if (!startStr) {
    return {
      isMultiDay: false,
      dateText: 'Chưa cập nhật ngày',
      timeText: 'Đang cập nhật',
      startTime: '',
      startDate: '',
      endTime: '',
      endDate: ''
    };
  }

  const start = new Date(startStr);
  const end = endStr ? new Date(endStr) : null;
  const isInvalidStart = isNaN(start.getTime());
  const isInvalidEnd = !end || isNaN(end.getTime());

  if (isInvalidStart) {
    return {
      isMultiDay: false,
      dateText: 'Chưa cập nhật ngày',
      timeText: 'Đang cập nhật',
      startTime: '',
      startDate: '',
      endTime: '',
      endDate: ''
    };
  }

  const startDateFormatted = formatDate(startStr);
  const startTimeFormatted = formatTime(startStr);

  if (isInvalidEnd) {
    return {
      isMultiDay: false,
      startDate: startDateFormatted,
      startTime: startTimeFormatted,
      dateText: startDateFormatted,
      timeText: startTimeFormatted ? `Bắt đầu lúc ${startTimeFormatted}` : 'Cả ngày'
    };
  }

  const endDateFormatted = formatDate(endStr);
  const endTimeFormatted = formatTime(endStr);

  const isSameDay = start.getFullYear() === end.getFullYear() &&
                    start.getMonth() === end.getMonth() &&
                    start.getDate() === end.getDate();

  if (isSameDay) {
    const isSameTime = startTimeFormatted === endTimeFormatted;
    return {
      isMultiDay: false,
      startDate: startDateFormatted,
      startTime: startTimeFormatted,
      endDate: endDateFormatted,
      endTime: endTimeFormatted,
      dateText: startDateFormatted,
      timeText: isSameTime 
        ? `Bắt đầu lúc ${startTimeFormatted}` 
        : `Từ ${startTimeFormatted} đến ${endTimeFormatted}`
    };
  }

  // Khác ngày: Sự kiện diễn ra trong nhiều ngày
  return {
    isMultiDay: true,
    startDate: startDateFormatted,
    startTime: startTimeFormatted,
    endDate: endDateFormatted,
    endTime: endTimeFormatted,
    dateText: `${startDateFormatted} - ${endDateFormatted}`,
    timeText: `Từ ${startTimeFormatted} ngày ${startDateFormatted} đến ${endTimeFormatted} ngày ${endDateFormatted}`
  };
};

const formatCurrency = (val) => {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
};

const formatPrice = (price) => {
  if (price === undefined || price === null || Number(price) === 0) return 'Miễn phí';
  return formatCurrency(price);
};

const getTicketAvailabilityReason = (ticket, event, now = Date.now()) => {
  if (event?.status === 'COMPLETED') return 'Sự kiện đã kết thúc';
  if (event?.isSalesActive === false) return 'Tạm ngừng bán';
  if (ticket?.isActive === false) return 'Đã ngừng bán';
  if (ticket?.saleStartDate && now < Date.parse(ticket.saleStartDate)) {
    return `Mở bán từ ${formatDate(ticket.saleStartDate)}`;
  }
  if (ticket?.saleEndDate && now >= Date.parse(ticket.saleEndDate)) return 'Đã hết hạn';

  const remaining = (ticket?.totalQuantity || 0) - (ticket?.soldQuantity || 0);
  if (remaining <= 0 || ticket?.maxPerOrder === 0) return 'Hết vé';
  return '';
};

const getPendingRegistrationStorageKey = (userId, eventId) => (
  userId && eventId
    ? `prestige-planner:pending-registration:${userId}:${encodeURIComponent(eventId)}`
    : null
);

const hasCompleteRegistration = (registration, expectedTicketCount) => {
  const tickets = Array.isArray(registration?.tickets) ? registration.tickets : [];
  const expected = Number(expectedTicketCount);
  return registration?.status === 'CONFIRMED'
    && Number.isInteger(expected)
    && expected > 0
    && tickets.length === expected
    && tickets.every(ticket => (
      ['ACTIVE', 'USED'].includes(ticket.status)
      && typeof ticket.qrCodeToken === 'string'
      && ticket.qrCodeToken.trim().length > 0
      && typeof ticket.qrImageUrl === 'string'
      && ticket.qrImageUrl.trim().length > 0
    ));
};

const EventDetailPage = () => {
  const { id, slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const isAttendeeSpace = location.pathname.startsWith('/attendee');
  const isOrganizerSpace = location.pathname.startsWith('/organizer');
  const isAppSpace = isAttendeeSpace || isOrganizerSpace;
  const fetchEventBySpace = (eventId) =>
    isOrganizerSpace
      ? eventService.getEvent(eventId).catch(() => eventService.getPublicEventDetail(eventId))
      : eventService.getPublicEventDetail(eventId);
  const statePendingRegistrationId = location.state?.pendingRegistrationId;
  const pendingRegistrationStorageKey = getPendingRegistrationStorageKey(user?.id, id);
  const [storedPendingRegistrationId, setStoredPendingRegistrationId] = useState(null);
  const pendingRegistrationId = statePendingRegistrationId || storedPendingRegistrationId;

  const [event, setEvent] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const isOnline = Boolean(
    event?.eventFormat === 'ONLINE' ||
    (event?.tags && (event.tags.includes('ONLINE') || event.tags.includes('VIRTUAL'))) ||
    (event?.venue && event.venue.toLowerCase().includes('trực tuyến')) ||
    (event?.city && event.city.toLowerCase() === 'online') ||
    (event?.address && event.address.toLowerCase().includes('trực tuyến'))
  );

  const [isFavorite, setIsFavorite] = useState(false);

  useEffect(() => {
    if (!event) return;
    const favs = JSON.parse(localStorage.getItem('favorites') || '[]');
    setIsFavorite(favs.some(f => f.id === event.id));
  }, [event]);

  const toggleFavorite = () => {
    if (!event) return;
    const favs = JSON.parse(localStorage.getItem('favorites') || '[]');
    let newFavs;
    if (isFavorite) {
      newFavs = favs.filter(f => f.id !== event.id);
      setIsFavorite(false);
    } else {
      newFavs = [...favs, {
        id: event.id,
        title: event.title,
        slug: event.slug,
        shortDesc: event.shortDesc || event.description,
        description: event.description,
        startDate: event.startDate,
        venue: event.venue,
        city: event.city,
        category: event.category,
        bannerUrl: event.bannerUrl,
        thumbnailUrl: event.thumbnailUrl
      }];
      setIsFavorite(true);
    }
    localStorage.setItem('favorites', JSON.stringify(newFavs));
    window.dispatchEvent(new Event('storage'));
  };

  // Registration selection state
  const [selectedTicketTypeId, setSelectedTicketTypeId] = useState('');
  const [ticketQuantity, setTicketQuantity] = useState(() => location.state?.booking?.quantity || 1);
  const [notes] = useState('');
  const [isSeatModalOpen, setIsSeatModalOpen] = useState(false);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [hasOnlineConfirmed, setHasOnlineConfirmed] = useState(false);
  const [isOnlineTicketModalOpen, setIsOnlineTicketModalOpen] = useState(false);
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [contactTopic, setContactTopic] = useState('TICKET_INFO');
  const [contactMessage, setContactMessage] = useState('');

  const handleOpenOrganizerChat = () => {
    if (!user) {
      goToLogin();
      return;
    }
    if (user.role === 'ORGANIZER') {
      navigate('/organizer/chat');
      return;
    }
    if (user.role !== 'ATTENDEE') {
      toast.error('Chỉ tài khoản Người tham gia mới có thể mở hỗ trợ sự kiện.');
      return;
    }
    setIsContactModalOpen(true);
  };

  const handleSendOrganizerInquiry = (e) => {
    e?.preventDefault();
    if (!event?.id) return;
    const trimmed = contactMessage.trim();
    setIsContactModalOpen(false);
    setContactMessage('');
    navigate('/attendee/chat', {
      state: {
        event: { id: event.id, title: event.title },
        topic: contactTopic || 'TICKET_INFO',
        ...(trimmed ? { initialMessage: trimmed } : {}),
      },
    });
  };

  const handleConfirmSeats = (seats, primaryTier) => {
    const validSeats = Array.isArray(seats) ? seats : [];
    setSelectedSeats(validSeats);
    if (validSeats.length > 0) {
      setTicketQuantity(validSeats.length);
      if (primaryTier?.id) {
        setSelectedTicketTypeId(primaryTier.id);
      }
      setIdempotencyKey(crypto.randomUUID());
    }
    setRegError('');
  };

  // Registration Flow Status: 'selection' | 'registering' | 'payment_pending' | 'confirming' | 'success'
  const [flowState, setFlowState] = useState('selection');
  const [activeRegistration, setActiveRegistration] = useState(null);
  const [regError, setRegError] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [isCancelling, setIsCancelling] = useState(false);

  useEffect(() => {
    if (!pendingRegistrationStorageKey) return;

    const registrationId = statePendingRegistrationId
      || localStorage.getItem(pendingRegistrationStorageKey);

    if (registrationId) {
      setStoredPendingRegistrationId(registrationId);
      if (statePendingRegistrationId) {
        localStorage.setItem(pendingRegistrationStorageKey, String(statePendingRegistrationId));
      }
    } else {
      setStoredPendingRegistrationId(null);
    }
  }, [pendingRegistrationStorageKey, statePendingRegistrationId]);

  const clearPendingRegistration = () => {
    if (pendingRegistrationStorageKey) {
      localStorage.removeItem(pendingRegistrationStorageKey);
    }
    setStoredPendingRegistrationId(null);
    if (location.state?.pendingRegistrationId) {
      const nextState = { ...location.state };
      delete nextState.pendingRegistrationId;
      navigate(location.pathname, { replace: true, state: nextState });
    }
  };

  useEffect(() => {
    let interval = null;
    const stopPollingIfEnded = (data) => {
      if (interval && (data?.status === 'COMPLETED' || data?.status === 'CANCELLED')) {
        clearInterval(interval);
        interval = null;
      }
    };
    const fetchEventData = async () => {
      try {
        setLoading(true);
        const eventRes = await fetchEventBySpace(id);
        const eventData = eventRes.data;
        setEvent(eventData);
        stopPollingIfEnded(eventData);
        eventService.recordRecentlyViewed(eventData);

        if (eventData.ticketTypes && eventData.ticketTypes.length > 0) {
          const restored = location.state?.booking?.ticketTypeId;
          const restoredTicket = eventData.ticketTypes.find(ticket => ticket.id === restored);
          const firstAvailableTicket = eventData.ticketTypes.find(
            ticket => !getTicketAvailabilityReason(ticket, eventData)
          );
          const initialTicket = restoredTicket && !getTicketAvailabilityReason(restoredTicket, eventData)
            ? restoredTicket
            : firstAvailableTicket || restoredTicket || eventData.ticketTypes[0];
          setSelectedTicketTypeId(initialTicket.id);
        }

        // Fetch schedules
        try {
          const scheduleRes = await eventService.getPublicEventSchedules(eventData.id);
          const list = Array.isArray(scheduleRes.data) ? scheduleRes.data : [];
          setSchedules(list);
        } catch (scheduleErr) {
          console.warn('Không thể tải lịch trình sự kiện:', scheduleErr);
          setSchedules([]);
        }

        if (user?.id && user?.role === 'ATTENDEE') {
          try {
            const registrationsRes = await registrationService.getMyRegistrations();
            const eventRegistrations = (registrationsRes.data || []).filter(
              registration => String(registration.eventId) === String(eventData.id)
                && registration.status === 'PENDING'
            );
            const pendingRegistration = eventRegistrations.find(
              registration => String(registration.id) === String(pendingRegistrationId)
            ) || eventRegistrations[0];

            if (pendingRegistration) {
              setActiveRegistration(pendingRegistration);
              if (pendingRegistrationStorageKey) {
                localStorage.setItem(pendingRegistrationStorageKey, String(pendingRegistration.id));
              }
              setFlowState('payment_pending');
            } else if (pendingRegistrationId && pendingRegistrationStorageKey) {
              // The order may have been confirmed or cancelled in another tab.
              localStorage.removeItem(pendingRegistrationStorageKey);
              setStoredPendingRegistrationId(null);
            }
          } catch (regErr) {
            console.warn('Không thể tải thông tin đăng ký cá nhân:', regErr);
          }
        }
      } catch (err) {
        console.error('Error loading event detail:', err);
        setError('Không tìm thấy thông tin sự kiện này.');
      } finally {
        setLoading(false);
      }
    };
    fetchEventData();

    // Polling interval to fetch ticket availability in real-time. An ended or cancelled Event sells
    // nothing, so polling stops once its status says so (live 2026-11-26: it ran every 5 s forever).
    interval = setInterval(async () => {
      try {
        const eventRes = await fetchEventBySpace(id);
        setEvent(eventRes.data);
        stopPollingIfEnded(eventRes.data);
      } catch (err) {
        console.error('Failed to silently refresh event tickets:', err);
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [
    id,
    location.state?.booking?.ticketTypeId,
    pendingRegistrationId,
    pendingRegistrationStorageKey,
    user?.id
  ]);

  // The slug in the address is decoration - the id alone opens the event - so the address is
  // rewritten to the slug the event carries today, once that is known. That is what makes a link
  // shared before a rename land on the current URL rather than the old one. The guard is the
  // comparison itself: after the replace the param matches, so this fires exactly once, no loop.
  useEffect(() => {
    if (!event?.slug || slug === event.slug) return;
    navigate(
      isOrganizerSpace
        ? `/organizer/events/${event.id}/${event.slug}`
        : isAttendeeSpace
        ? attendeeEventPath(event)
        : eventPath(event),
      {
        replace: true,
        state: location.state
      }
    );
  }, [event, isAttendeeSpace, isOrganizerSpace, navigate, slug, location.state]);

  useEffect(() => {
    if (!user?.id || user?.role !== 'ATTENDEE' || !pendingRegistrationId || !event?.id || flowState !== 'payment_pending') {
      return undefined;
    }

    let disposed = false;
    const clearPendingLink = () => {
      if (pendingRegistrationStorageKey) {
        localStorage.removeItem(pendingRegistrationStorageKey);
      }
      setStoredPendingRegistrationId(null);
      if (location.state?.pendingRegistrationId) {
        const nextState = { ...location.state };
        delete nextState.pendingRegistrationId;
        navigate(location.pathname, { replace: true, state: nextState });
      }
    };
    const refreshEvent = async () => {
      try {
        const eventRes = await fetchEventBySpace(id);
        if (!disposed) setEvent(eventRes.data);
      } catch (err) {
        if (!disposed) console.error('Failed to refresh event data:', err);
      }
    };
    const refreshPendingRegistration = async () => {
      try {
        const registrationsRes = await registrationService.getMyRegistrations();
        if (disposed) return;

        const registration = (registrationsRes.data || []).find(
          item => String(item.id) === String(pendingRegistrationId)
            && String(item.eventId) === String(event.id)
        );
        if (!registration) return;

        const expectedTicketCount = activeRegistration?.tickets?.length || ticketQuantity;
        if (hasCompleteRegistration(registration, expectedTicketCount)) {
          setActiveRegistration(registration);
          clearPendingLink();
          setFlowState('success');
          refreshEvent();
          return;
        }

        if (registration.status === 'PENDING') {
          setActiveRegistration(registration);
          return;
        }

        if (registration.status === 'CANCELLED' || registration.status === 'REFUNDED') {
          clearPendingLink();
          setActiveRegistration(null);
          setRegError('Đăng ký đã được hủy hoặc hoàn tiền.');
          setFlowState('selection');
          return;
        }

        // Keep polling a confirmed-but-incomplete response until all ticket
        // artifacts are visible, but never show the success state early.
        setActiveRegistration(registration);
        setRegError('Vé hoặc mã QR chưa sẵn sàng. Đang tiếp tục đồng bộ...');
      } catch (err) {
        if (!disposed) console.error('Failed to refresh pending registration:', err);
      }
    };

    const interval = setInterval(refreshPendingRegistration, 5000);
    return () => {
      disposed = true;
      clearInterval(interval);
    };
  }, [
    activeRegistration?.tickets?.length,
    event?.id,
    flowState,
    location.pathname,
    location.state,
    navigate,
    pendingRegistrationId,
    pendingRegistrationStorageKey,
    id,
    ticketQuantity,
    user?.id
  ]);

  const refreshEventData = async () => {
    try {
      const eventRes = await fetchEventBySpace(id);
      setEvent(eventRes.data);
    } catch (err) {
      console.error('Failed to refresh event data:', err);
    }
  };

  const getMinPrice = () => {
    if (!event) return 'Miễn phí';
    let minPrice = event.minPrice !== undefined && event.minPrice !== null ? Number(event.minPrice) : null;
    let maxPrice = event.maxPrice !== undefined && event.maxPrice !== null ? Number(event.maxPrice) : null;

    if (Array.isArray(event.ticketTypes) && event.ticketTypes.length > 0) {
      const prices = event.ticketTypes.map(tt => Number(tt.price) || 0);
      minPrice = Math.min(...prices);
      maxPrice = Math.max(...prices);
    } else if (event.price !== undefined && event.price !== null) {
      minPrice = Number(event.price) || 0;
      maxPrice = minPrice;
    }

    if (minPrice === null || isNaN(minPrice)) return 'Miễn phí';
    if (minPrice === 0 && (maxPrice === 0 || maxPrice === null || isNaN(maxPrice))) return 'Miễn phí';
    if (minPrice === 0 && maxPrice > 0) return 'Từ 0 ₫';
    if (minPrice === maxPrice) return formatCurrency(minPrice);
    return `Từ ${formatCurrency(minPrice)}`;
  };

  const hasSeatMap = isSeatedEvent(event);

  const getTotalAmount = () => {
    if (!event || !event.ticketTypes) return 0;
    if (hasSeatMap) {
      if (selectedSeats.length === 0) return 0;
      return selectedSeats.reduce((sum, s) => {
        const tierPrice = s.tier?.price !== undefined ? Number(s.tier.price) : null;
        const fallback = event.ticketTypes.find(tt => tt.id === (s.tier?.id || selectedTicketTypeId))?.price || 0;
        return sum + (tierPrice !== null ? tierPrice : Number(fallback));
      }, 0);
    }
    if (!selectedTicketTypeId) return 0;
    const selectedTicket = event.ticketTypes.find(tt => tt.id === selectedTicketTypeId);
    if (!selectedTicket) return 0;
    return Number(selectedTicket.price || 0) * ticketQuantity;
  };

  const effectiveQuantity = hasSeatMap && selectedSeats.length === 0 ? 1 : ticketQuantity;
  const availability = bookingAvailability(event, selectedTicketTypeId, effectiveQuantity);
  const goToLogin = () => navigate('/login', { state: {
    from: location.pathname,
    booking: {
      ticketTypeId: selectedTicketTypeId,
      quantity: hasSeatMap ? selectedSeats.length : ticketQuantity,
      selectedSeats
    },
  } });

  const capabilities = useAiCapabilities();
  const aiEntryState = getAiEventEntryState({
    user,
    role: user?.role,
    aiChatEnabled: user ? capabilities.states?.aiChat?.enabled === true : true,
    buildEnabled: isAiBuildEnabled(import.meta.env),
  });

  const handleAskAiAboutEvent = () => {
    if (aiEntryState === 'login') {
      navigate('/login', {
        state: { from: `${location.pathname}${location.search || ''}` },
      });
      return;
    }
    if (aiEntryState === 'open' && event?.id) {
      openAiPopup({ eventId: event.id });
    }
  };

  const handleRegister = async () => {
    if (!user) {
      goToLogin();
      return;
    }

    // Require seat selection ONLY when event has a surveyed seat map
    if (hasSeatMap && selectedSeats.length === 0) {
      setRegError('Sự kiện này yêu cầu chọn vị trí ghế trên sơ đồ trước khi đặt vé.');
      setIsSeatModalOpen(true);
      return;
    }

    const effectiveQty = hasSeatMap ? selectedSeats.length : ticketQuantity;
    const currentAvailability = bookingAvailability(event, selectedTicketTypeId, effectiveQty);
    if (!currentAvailability.canRegister) {
      setRegError(currentAvailability.reason);
      return;
    }

    if (!selectedTicketTypeId || effectiveQty <= 0) {
      setRegError(hasSeatMap ? 'Vui lòng chọn ghế trước khi đặt vé.' : 'Vui lòng chọn loại vé và số lượng.');
      return;
    }

    try {
      setFlowState('registering');
      setRegError('');

      let ticketsPayload;
      if (hasSeatMap && selectedSeats.length > 0) {
        const grouped = {};
        selectedSeats.forEach((s) => {
          const tid = s.tier?.id || selectedTicketTypeId;
          if (!grouped[tid]) grouped[tid] = [];
          grouped[tid].push(s.seatKey || s.id);
        });
        ticketsPayload = Object.entries(grouped).map(([ticketTypeId, seatKeys]) => ({
          ticketTypeId,
          quantity: seatKeys.length,
          seatKeys,
        }));
      } else {
        ticketsPayload = [
          {
            ticketTypeId: selectedTicketTypeId,
            quantity: ticketQuantity
          }
        ];
      }

      const payload = {
        tickets: ticketsPayload,
        notes: notes?.trim() || undefined
      };
      const response = await registrationService.register(event.id, payload, idempotencyKey);
      const regDetail = response.data;
      setActiveRegistration(regDetail);

      // Save IDs for /payment-result tracking
      sessionStorage.setItem('pendingRegistrationId', String(regDetail.id));
      sessionStorage.setItem('pendingEventId', String(regDetail.eventId || event.id));

      // 1. Paid registration -> persist pending state and navigate to Checkout Page
      if (Number(regDetail.finalAmount) > 0) {
        if (pendingRegistrationStorageKey) {
          localStorage.setItem(pendingRegistrationStorageKey, String(regDetail.id));
        }
        setStoredPendingRegistrationId(String(regDetail.id));
        setFlowState('payment_pending');
        navigate(`/order/summary/${regDetail.id}`, {
          state: { 
            pendingRegistrationId: String(regDetail.id),
            isOnline: isOnline,
            eventData: event
          }
        });
        return;
      }

      // 2. Free event or already confirmed
      if (Number(regDetail.finalAmount) === 0 || regDetail.status === 'CONFIRMED') {
        if (hasCompleteRegistration(regDetail, effectiveQty)) {
          clearPendingRegistration();
          setFlowState('success');
          setIdempotencyKey(crypto.randomUUID());
          refreshEventData();
          return;
        }
        try {
          const confRes = await registrationService.confirmRegistration(event.id, regDetail.id);
          setActiveRegistration(confRes.data);
          clearPendingRegistration();
          setFlowState('success');
          setIdempotencyKey(crypto.randomUUID());
          refreshEventData();
          return;
        } catch (confErr) {
          console.warn('Auto confirm free registration retry required', confErr);
        }
      }

      if (pendingRegistrationStorageKey) {
        localStorage.setItem(pendingRegistrationStorageKey, String(regDetail.id));
      }
      setStoredPendingRegistrationId(String(regDetail.id));
      setFlowState('payment_pending');
    } catch (err) {
      console.error('Registration failed:', err);
      const errData = err?.response?.data;
      if (err?.response?.status === 409 && errData?.code === 'SEAT_ALREADY_TAKEN') {
        const conflictKeys = new Set(Array.isArray(errData.seatKeys) ? errData.seatKeys : []);
        const conflictLabels = Array.isArray(errData.seatLabels) && errData.seatLabels.length > 0
          ? errData.seatLabels
          : Array.from(conflictKeys);
        if (conflictKeys.size > 0) {
          setSelectedSeats((prev) => prev.filter((s) => !conflictKeys.has(s.seatKey || s.id)));
        }
        setIdempotencyKey(crypto.randomUUID());
        setRegError(
          conflictLabels.length > 0
            ? `Ghế ${conflictLabels.join(', ')} vừa có người khác chọn. Các ghế này đã được bỏ chọn, vui lòng chọn ghế khác.`
            : 'Một số ghế bạn chọn vừa có người đặt trước. Vui lòng chọn ghế khác.'
        );
        setFlowState('selection');
        return;
      }
      setRegError(apiErrorMessage(err, 'Có lỗi xảy ra khi đăng ký vé.'));
      setFlowState('selection');
    }
  };

  const handlePayNow = () => {
    if (!activeRegistration) return;
    if (pendingRegistrationStorageKey) {
      localStorage.setItem(pendingRegistrationStorageKey, String(activeRegistration.id));
    }
    navigate(`/order/summary/${activeRegistration.id}`, {
      state: { 
        pendingRegistrationId: String(activeRegistration.id),
        isOnline: isOnline,
        eventData: event
      }
    });
  };

  const handleConfirmFreeRegistration = async () => {
    if (!activeRegistration) return;
    try {
      setFlowState('confirming');
      const response = await registrationService.confirmRegistration(event.id, activeRegistration.id);
      const expectedTicketCount = activeRegistration.tickets?.length || ticketQuantity;
      setActiveRegistration(response.data);
      if (hasCompleteRegistration(response.data, expectedTicketCount)) {
        clearPendingRegistration();
        setFlowState('success');
        refreshEventData();
      } else {
        setRegError('Đăng ký chưa hoàn tất: vé hoặc mã QR chưa sẵn sàng. Vui lòng thử lại.');
        setFlowState('payment_pending');
      }
    } catch (err) {
      console.error('Payment confirmation failed:', err);
      setRegError(apiErrorMessage(err, 'Không thể xác nhận đăng ký miễn phí.'));
      setFlowState('payment_pending');
    }
  };

  const handleCancelRegistration = async () => {
    if (!activeRegistration) {
      setFlowState('selection');
      return;
    }

    try {
      setIsCancelling(true);
      setRegError('');
      await registrationService.cancelRegistration(event.id, activeRegistration.id);
      clearPendingRegistration();
      setFlowState('selection');
      setActiveRegistration(null);
      setIdempotencyKey(crypto.randomUUID());
      refreshEventData();
    } catch (err) {
      console.error('Registration cancellation failed:', err);
      setRegError(apiErrorMessage(err, 'Không thể hủy đăng ký. Vui lòng thử lại.'));
    } finally {
      setIsCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className={isAppSpace ? "flex items-center justify-center py-32 w-full" : "min-h-screen bg-[#fafafc] font-sans flex flex-col"}>
        {!isAppSpace && <LandingNavbar />}
        <div className={isAppSpace ? "" : "flex-1 flex items-center justify-center pt-32"}>
          <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin"></div>
        </div>
        {!isAppSpace && <LandingFooter />}
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className={isAppSpace ? "p-8 flex flex-col items-center justify-center gap-4" : "min-h-screen bg-[#fafafc] font-sans flex flex-col"}>
        {!isAppSpace && <LandingNavbar />}
        <div className={isAppSpace ? "flex flex-col items-center gap-4" : "flex-1 flex flex-col items-center justify-center pt-32 gap-4"}>
          <span className="material-symbols-outlined text-6xl text-slate-300">error</span>
          <p className="text-slate-600 font-bold text-lg">{error || 'Không tìm thấy sự kiện'}</p>
          <button
            onClick={() => navigate(isOrganizerSpace ? '/organizer/events' : isAttendeeSpace ? '/attendee/explore' : '/events')}
            className="bg-indigo-600 text-white px-6 py-2.5 rounded-full font-bold"
          >
            Quay lại sự kiện
          </button>
        </div>
        {!isAppSpace && <LandingFooter />}
      </div>
    );
  }

  const catInfo = categoryMap[event.category] || categoryMap.OTHER;

  return (
    <div className={isAppSpace ? "p-8 max-w-[1600px] mx-auto bg-[#fafafc] rounded-[40px] shadow-sm border border-indigo-50/50 my-6" : "min-h-screen bg-[#fafafc] font-sans selection:bg-[#5c46e5]/20 flex flex-col"}>
      {!isAppSpace && <LandingNavbar />}

      <main className={isAppSpace ? "" : "pt-24 lg:pt-[100px] flex-1"}>
        {/* Back Button */}
        <div className={isAppSpace ? "mb-6" : "max-w-[1400px] mx-auto px-6 mb-6"}>
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-slate-500 hover:text-indigo-600 font-black text-sm transition-colors group"
          >
            <span className="material-symbols-outlined transition-transform group-hover:-translate-x-1">arrow_back</span>
            Quay lại
          </button>
        </div>

        {/* Hero Section */}
        <div className={isAppSpace ? "mb-12" : "max-w-[1400px] mx-auto px-6 mb-12"}>
          <div className="relative rounded-[40px] overflow-hidden h-[400px] lg:h-[500px] shadow-2xl">
            <img
              src={eventService.getEventImageUrl(event) || EVENT_IMAGE_PLACEHOLDER}
              alt={event.title}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex flex-col justify-end p-8 lg:p-16">
              <Motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
                className="max-w-4xl"
              >
                <span className="bg-[#5c46e5] text-white text-[11px] lg:text-[13px] font-bold px-4 py-1.5 rounded-full w-fit mb-6 tracking-widest uppercase inline-block">
                  {catInfo.label}
                </span>
                <h1 className="text-4xl lg:text-5xl font-black text-white mb-4 leading-tight">
                  {event.title}
                </h1>
              </Motion.div>
            </div>
          </div>
        </div>

        {/* Info Cards */}
        <div className="max-w-[1400px] mx-auto px-6 mb-16">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-7 rounded-[28px] shadow-sm hover:shadow-md border border-slate-100 transition-all duration-300 flex items-start gap-4">
              <div className="w-13 h-13 p-3.5 bg-indigo-50 text-[#5c46e5] rounded-2xl flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-3xl">calendar_today</span>
              </div>
              {(() => {
                const schedule = formatEventScheduleDisplay(event.startDate, event.endDate);
                return (
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-2">Thời gian</p>

                    {schedule.isMultiDay ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center justify-center text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/60 rounded px-1.5 py-0.5 shrink-0">
                            Từ
                          </span>
                          <span className="text-slate-900 text-sm font-bold leading-tight">
                            {schedule.startTime} ngày {schedule.startDate}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center justify-center text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200/60 rounded px-1.5 py-0.5 shrink-0">
                            Đến
                          </span>
                          <span className="text-slate-900 text-sm font-bold leading-tight">
                            {schedule.endTime} ngày {schedule.endDate}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <h3 className="font-bold text-slate-900 text-lg leading-tight mb-1">
                          {schedule.dateText}
                        </h3>
                        <p className="text-slate-500 text-sm font-medium flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-slate-400 text-base">schedule</span>
                          <span>{schedule.timeText}</span>
                        </p>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="bg-white p-7 rounded-[28px] shadow-sm hover:shadow-md border border-slate-100 transition-all duration-300 flex items-start gap-4">
              <div className="w-13 h-13 p-3.5 bg-indigo-50 text-[#5c46e5] rounded-2xl flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-3xl">
                  {isOnline ? 'videocam' : 'location_on'}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-2">
                  {isOnline ? 'Hình thức' : 'Địa điểm'}
                </p>
                <h3 className="font-bold text-slate-900 text-lg leading-tight mb-1 truncate" title={isOnline ? 'Trực tuyến (Online)' : event.venue}>
                  {isOnline ? 'Trực tuyến (Online)' : event.venue}
                </h3>
                <p className="text-slate-500 text-sm line-clamp-2" title={isOnline ? (event.venue || 'Webinar / Họp trực tuyến') : `${event.address}, ${event.city}`}>
                  {isOnline ? (event.venue || 'Webinar / Họp trực tuyến') : `${event.address}, ${event.city}`}
                </p>
              </div>
            </div>

            <div className="bg-white p-7 rounded-[28px] shadow-sm hover:shadow-md border border-slate-100 transition-all duration-300 flex items-start gap-4">
              <div className="w-13 h-13 p-3.5 bg-orange-50 text-orange-500 rounded-2xl flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-3xl">confirmation_number</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-2">Giá vé</p>
                <h3 className="font-bold text-slate-900 text-lg leading-tight mb-1">
                  {getMinPrice()}
                </h3>
                <p className="text-slate-500 text-sm">Xem chi tiết ở phần đăng ký</p>
              </div>
            </div>
          </div>
        </div>

        {/* Content Layout */}
        <div className="max-w-[1400px] mx-auto px-6 mb-20">
          <div className="flex flex-col lg:flex-row gap-12">
            {/* Left Content */}
            <div className="flex-1 space-y-16">
              {/* Introduction */}
              <section>
                <h2 className="text-2xl font-black text-slate-900 mb-6 font-headline">Giới thiệu sự kiện</h2>
                <div className="space-y-4 text-slate-600 leading-relaxed text-[17px] whitespace-pre-line">
                  {event.description || "Chưa có giới thiệu chi tiết cho sự kiện này."}
                </div>
              </section>

              {/* Schedule */}
              <section id="event-schedule-section">
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center gap-3">
                    <h2 className="text-2xl font-black text-slate-900 font-headline">Lịch trình sự kiện</h2>
                    {schedules.length > 0 && (
                      <span className="px-3 py-1 bg-indigo-50 text-indigo-700 text-xs font-black rounded-full border border-indigo-100">
                        {schedules.length} mốc hoạt động
                      </span>
                    )}
                  </div>
                </div>

                {schedules.length > 0 ? (
                  <div className="space-y-4">
                    {schedules.map((item, idx) => (
                      <div key={item.id || idx} className="flex gap-4 sm:gap-6 group">
                        <div className="flex flex-col items-center">
                          <div className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-md bg-gradient-to-br from-indigo-600 to-blue-600 group-hover:scale-105 transition-transform">
                            <span className="material-symbols-outlined text-[22px]">{item.icon || 'schedule'}</span>
                          </div>
                          {idx !== schedules.length - 1 && (
                            <div className="w-[2px] flex-1 bg-slate-200 my-2"></div>
                          )}
                        </div>
                        <div className="flex-1 pb-6 bg-white p-6 rounded-3xl shadow-sm border border-slate-100 hover:border-indigo-200 hover:shadow-md transition-all">
                          <div className="flex flex-wrap items-center gap-2 mb-2">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 text-indigo-700 text-xs font-black rounded-xl border border-indigo-100/60">
                              <span className="material-symbols-outlined text-[14px]">schedule</span>
                              {formatTime(item.startTime)} - {formatTime(item.endTime)}
                            </span>
                            {item.location && (
                              <span className="inline-flex items-center gap-1 text-slate-600 text-xs font-bold bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-100">
                                <span className="material-symbols-outlined text-[14px] text-slate-400">location_on</span>
                                {item.location}
                              </span>
                            )}
                          </div>
                          <h4 className="font-black text-slate-900 text-lg mb-2 leading-snug">{item.title}</h4>
                          {item.description && (
                            <p className="text-slate-600 text-[15px] mb-3 leading-relaxed whitespace-pre-line">{item.description}</p>
                          )}
                          {item.speaker && (
                            <div className="inline-flex items-center gap-1.5 text-indigo-700 bg-indigo-50/50 px-3 py-1 rounded-xl text-xs font-bold border border-indigo-100/40">
                              <span className="material-symbols-outlined text-[16px]">person</span>
                              Diễn giả / Phụ trách: <strong className="font-black">{item.speaker}</strong>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 bg-slate-50 border-2 border-dashed border-slate-200 rounded-[32px] text-slate-400">
                    <span className="material-symbols-outlined text-4xl mb-2 text-slate-300">calendar_today</span>
                    <p className="text-sm font-bold text-slate-600">Chưa có lịch trình chi tiết</p>
                    <p className="text-xs text-slate-400 mt-1">Ban tổ chức đang cập nhật các mốc thời gian và nội dung làm việc của sự kiện.</p>
                  </div>
                )}
              </section>
            </div>

            {/* Right Sidebar */}
            <aside className="lg:w-[420px] w-full relative">
              <div
                className="lg:sticky lg:top-[120px] space-y-8 z-20"
                style={{ alignSelf: 'flex-start', height: 'fit-content' }}
              >
                {/* Interactive Registration Card */}
                <div className="bg-white p-8 rounded-[40px] shadow-xl border border-slate-100">
                  <AnimatePresence mode="wait">
                    {flowState === 'selection' && (
                      <Motion.div
                        key="selection"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                      >
                        {(() => {
                          const isSelectionConfirmed = hasSeatMap ? selectedSeats.length > 0 : hasOnlineConfirmed;
                          const selectedTicket = event.ticketTypes?.find(tt => tt.id === selectedTicketTypeId) || event.ticketTypes?.[0];

                          if (!isSelectionConfirmed) {
                            return (
                              /* TRẠNG THÁI 1: CHỈ HIỂN THỊ GIÁ VÉ & NÚT MUA VÉ */
                              <div className="space-y-6">
                                <div>
                                  <div className="flex items-center justify-between mb-1.5">
                                    <span className="text-xs font-black text-slate-400 uppercase tracking-wider">
                                      {isOnline ? 'Sự kiện trực tuyến' : 'Sự kiện trực tiếp'}
                                    </span>
                                    {event.isSalesActive === false && (
                                      <span className="text-[11px] font-bold text-amber-600 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                                        {event.status === 'COMPLETED' ? 'Sự kiện đã kết thúc' : 'Tạm ngưng bán vé'}
                                      </span>
                                    )}
                                  </div>
                                  <h3 className="text-3xl font-black text-slate-900 leading-tight">
                                    {getMinPrice()}
                                  </h3>
                                  <p className="text-slate-500 text-xs mt-2 flex items-center gap-1.5">
                                    <span className="material-symbols-outlined text-slate-400 text-base">
                                      {isOnline ? 'videocam' : 'location_on'}
                                    </span>
                                    <span>
                                      {isOnline
                                        ? 'Tham gia trực tuyến qua link phòng họp'
                                        : (event.venue || 'Địa điểm tổ chức')}
                                    </span>
                                  </p>
                                </div>

                                {/* Bảng tóm tắt các hạng vé khả dụng */}
                                {event.ticketTypes && event.ticketTypes.length > 0 && (
                                  <div className="p-4 rounded-3xl bg-slate-50 border border-slate-100 space-y-3">
                                    <div className="flex items-center justify-between text-xs font-bold text-slate-500 pb-1.5 border-b border-slate-200/60">
                                      <span>Bảng giá vé</span>
                                      <span className="text-[#5c46e5] font-black">{event.ticketTypes.length} loại vé</span>
                                    </div>
                                    <div className="space-y-2">
                                      {event.ticketTypes.map(tt => {
                                        const reason = getTicketAvailabilityReason(tt, event);
                                        return (
                                          <div key={tt.id} className="flex items-center justify-between text-xs">
                                            <div className="flex items-center gap-2">
                                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                                              <span className={`font-bold ${reason ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                                                {tt.name}
                                              </span>
                                            </div>
                                            <div className="text-right">
                                              <span className={`font-black ${reason ? 'text-slate-400' : 'text-slate-900'}`}>
                                                {formatPrice(tt.price)}
                                              </span>
                                              {reason && (
                                                <span className="block text-[10px] text-amber-600 font-semibold">{reason}</span>
                                              )}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                                {regError && (
                                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold">
                                    {regError}
                                  </div>
                                )}

                                {/* Nút Mua vé */}
                                <div className="flex gap-3 pt-2">
                                  {event.isSalesActive === false ? (
                                    <button
                                      disabled
                                      className="flex-1 bg-amber-50 text-amber-700 border border-amber-200 py-4 rounded-2xl font-black text-sm flex items-center justify-center gap-2 cursor-not-allowed"
                                    >
                                      <span className="material-symbols-outlined text-lg">pause_circle</span>
                                      {event.status === 'COMPLETED' ? 'Sự kiện đã kết thúc' : 'Tạm ngưng bán vé'}
                                    </button>
                                  ) : user ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRegError('');
                                        if (hasSeatMap) {
                                          setIsSeatModalOpen(true);
                                        } else {
                                          setIsOnlineTicketModalOpen(true);
                                        }
                                      }}
                                      disabled={event.ticketTypes?.length > 0 && event.ticketTypes.every(tt => Boolean(getTicketAvailabilityReason(tt, event)))}
                                      className="flex-1 bg-[#5c46e5] hover:bg-[#4d38da] text-white py-4 rounded-2xl font-black text-sm transition shadow-lg shadow-indigo-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2.5 cursor-pointer"
                                    >
                                      <span className="material-symbols-outlined text-xl">confirmation_number</span>
                                      <span>Mua vé</span>
                                    </button>
                                  ) : (
                                    <button
                                      onClick={goToLogin}
                                      className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-black text-sm hover:bg-slate-800 transition shadow-lg active:scale-[0.98]"
                                    >
                                      Đăng nhập để mua vé
                                    </button>
                                  )}

                                  <button
                                    onClick={toggleFavorite}
                                    className={`w-14 h-14 rounded-2xl border flex items-center justify-center shrink-0 transition-all active:scale-90 ${
                                      isFavorite
                                        ? 'bg-rose-50 border-rose-200 text-rose-500 shadow-sm shadow-rose-100/50'
                                        : 'bg-white border-slate-200 text-slate-400 hover:bg-slate-50'
                                    }`}
                                    title={isFavorite ? "Bỏ yêu thích" : "Yêu thích sự kiện"}
                                  >
                                    <Heart className={`w-5 h-5 ${isFavorite ? 'fill-current' : ''}`} />
                                  </button>
                                </div>
                              </div>
                            );
                          }

                          /* TRẠNG THÁI 2: ĐÃ XÁC NHẬN CHỌN VÉ/CHỖ NGỒI - HIỂN THỊ THÔNG TIN RỒI MỚI THANH TOÁN */
                          return (
                            <div className="space-y-5">
                              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                <div className="flex items-center gap-2">
                                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                    <span className="material-symbols-outlined text-lg font-bold">check_circle</span>
                                  </div>
                                  <div>
                                    <h4 className="font-black text-slate-900 text-sm">Thông tin vé đã chọn</h4>
                                    <p className="text-[11px] text-slate-400">Kiểm tra thông tin trước khi thanh toán</p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedSeats([]);
                                    setTicketQuantity(1);
                                    setHasOnlineConfirmed(false);
                                    setRegError('');
                                  }}
                                  className="text-xs text-rose-500 hover:text-rose-600 font-bold hover:underline cursor-pointer"
                                >
                                  Hủy chọn
                                </button>
                              </div>

                              {/* Chi tiết thông tin vé đã chọn */}
                              <div className="bg-slate-50 rounded-3xl p-5 border border-slate-100 space-y-3.5">
                                {/* Loại vé & Số lượng */}
                                <div className="flex items-start justify-between">
                                  <div>
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-0.5">
                                      Loại vé
                                    </span>
                                    <h5 className="font-black text-slate-900 text-base">
                                      {selectedTicket?.name || 'Vé tham dự'}
                                    </h5>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-0.5">
                                      Số lượng
                                    </span>
                                    <span className="inline-block px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-xs font-black text-slate-900">
                                      {hasSeatMap ? `${selectedSeats.length} vé` : `${ticketQuantity} vé`}
                                    </span>
                                  </div>
                                </div>

                                {/* Chỗ ngồi (Sự kiện có sơ đồ ghế) */}
                                {hasSeatMap && selectedSeats.length > 0 && (
                                  <div className="pt-3 border-t border-slate-200/60">
                                    <div className="flex items-center justify-between mb-2">
                                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                                        <Armchair className="w-3.5 h-3.5 text-[#5c46e5]" />
                                        Ghế đang chọn ({selectedSeats.length}):
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setIsSeatModalOpen(true)}
                                        className="text-[11px] text-[#5c46e5] font-bold hover:underline flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <span className="material-symbols-outlined text-xs">edit</span>
                                        Đổi chỗ ngồi
                                      </button>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {selectedSeats.map(s => (
                                        <span
                                          key={s.seatKey || s.id}
                                          className="px-2.5 py-1 rounded-xl bg-indigo-600 text-white font-mono text-xs font-bold shadow-xs"
                                        >
                                          {s.label || s.seatKey || s.id}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Đổi vé cho sự kiện chọn số lượng */}
                                {!hasSeatMap && (
                                  <div className="pt-2 text-right border-t border-slate-200/60">
                                    <button
                                      type="button"
                                      onClick={() => setIsOnlineTicketModalOpen(true)}
                                      className="text-xs text-[#5c46e5] font-bold hover:underline flex items-center gap-1 justify-end ml-auto cursor-pointer"
                                    >
                                      <span className="material-symbols-outlined text-xs">edit</span>
                                      Đổi loại vé / số lượng
                                    </button>
                                  </div>
                                )}
                              </div>

                              {regError && (
                                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold">
                                  {regError}
                                </div>
                              )}

                              {/* Tổng tiền */}
                              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                                <div>
                                  <span className="text-slate-400 text-xs font-bold block mb-0.5">Tổng thanh toán:</span>
                                  <span className="text-3xl font-black text-slate-900 leading-none">
                                    {formatPrice(getTotalAmount())}
                                  </span>
                                </div>
                                <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-3 py-1.5 rounded-xl">
                                  Đã xác nhận chọn vé
                                </span>
                              </div>

                              {/* Nút Tiến hành thanh toán */}
                              <div className="flex gap-3 pt-2">
                                <button
                                  type="button"
                                  onClick={handleRegister}
                                  disabled={flowState === 'registering'}
                                  className="flex-1 bg-gradient-to-r from-[#5c46e5] to-[#4d38da] hover:from-[#4d38da] hover:to-[#3e2abf] text-white py-4 rounded-2xl font-black text-sm transition shadow-lg shadow-indigo-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-lg">payment</span>
                                  <span>{getTotalAmount() > 0 ? 'Tiến hành thanh toán' : 'Đăng ký ngay'}</span>
                                </button>

                                <button
                                  onClick={toggleFavorite}
                                  className={`w-14 h-14 rounded-2xl border flex items-center justify-center shrink-0 transition-all active:scale-90 ${
                                    isFavorite
                                      ? 'bg-rose-50 border-rose-200 text-rose-500 shadow-sm shadow-rose-100/50'
                                      : 'bg-white border-slate-200 text-slate-400 hover:bg-slate-50'
                                  }`}
                                  title={isFavorite ? "Bỏ yêu thích" : "Yêu thích sự kiện"}
                                >
                                  <Heart className={`w-5 h-5 ${isFavorite ? 'fill-current' : ''}`} />
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                      </Motion.div>
                    )}

                    {flowState === 'registering' && (
                      <Motion.div
                        key="registering"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="py-12 flex flex-col items-center justify-center text-center gap-4"
                      >
                        <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin"></div>
                        <div>
                          <h4 className="font-bold text-slate-800">Đang khởi tạo đơn hàng</h4>
                          <p className="text-slate-400 text-xs mt-1">Vui lòng chờ trong giây lát...</p>
                        </div>
                      </Motion.div>
                    )}

                    {flowState === 'payment_pending' && activeRegistration && (
                      <Motion.div
                        key="payment"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="space-y-6"
                      >
                        <div className="text-center pb-4 border-b border-slate-100">
                          <span className="inline-flex p-3 bg-indigo-50 rounded-2xl text-indigo-500 mb-3">
                            <span className="material-symbols-outlined text-3xl">payment</span>
                          </span>
                          <h3 className="text-xl font-black text-slate-900">Xác nhận thanh toán</h3>
                          <p className="text-slate-400 text-xs mt-1">
                            {Number(activeRegistration.finalAmount) === 0
                              ? 'Xác nhận để nhận vé điện tử miễn phí'
                              : 'Vui lòng hoàn tất thanh toán an toàn qua cổng PayOS'}
                          </p>
                        </div>

                        <div className="space-y-4 bg-slate-50 p-6 rounded-3xl border border-slate-100 text-sm font-bold text-slate-600">
                          <div className="flex justify-between">
                            <span>Sự kiện:</span>
                            <span className="text-slate-900 text-right font-black max-w-[200px] truncate">{activeRegistration.eventTitle}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Mã đăng ký:</span>
                            <span className="text-indigo-600 font-black">{activeRegistration.orderNumber || `#${activeRegistration.id.toString().substring(0, 8).toUpperCase()}`}</span>
                          </div>
                          <div className="flex justify-between pt-3 border-t border-slate-200/50">
                            <span>Thành tiền:</span>
                            <span className="text-slate-900 font-extrabold text-base">{formatPrice(activeRegistration.finalAmount)}</span>
                          </div>
                        </div>

                        {regError && <div className="text-red-500 text-xs font-bold">{regError}</div>}

                        <div className="flex flex-col gap-3">
                          {Number(activeRegistration.finalAmount) === 0 ? (
                            <button
                              onClick={handleConfirmFreeRegistration}
                              className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-black text-lg hover:bg-indigo-700 transition shadow-lg shadow-indigo-100 flex items-center justify-center gap-2"
                            >
                              <span className="material-symbols-outlined text-xl">check_circle</span>
                              Xác nhận nhận vé
                            </button>
                          ) : (
                            <button
                              onClick={handlePayNow}
                              className="w-full bg-emerald-600 text-white py-4 rounded-2xl font-black text-lg hover:bg-emerald-700 transition shadow-lg shadow-emerald-100 flex items-center justify-center gap-2"
                            >
                              <span className="material-symbols-outlined text-xl">payments</span>
                              Thanh toán qua PayOS ({formatPrice(activeRegistration.finalAmount)})
                            </button>
                          )}
                          <button
                            onClick={handleCancelRegistration}
                            disabled={isCancelling}
                            className="w-full bg-slate-100 text-slate-600 py-3 rounded-2xl font-black text-sm hover:bg-slate-200 transition"
                          >
                            {isCancelling ? 'Đang hủy đăng ký...' : 'Hủy đơn hàng'}
                          </button>
                        </div>
                      </Motion.div>
                    )}

                    {flowState === 'confirming' && (
                      <Motion.div
                        key="confirming"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="py-12 flex flex-col items-center justify-center text-center gap-4"
                      >
                        <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin"></div>
                        <div>
                          <h4 className="font-bold text-slate-800">Đang xác thực giao dịch</h4>
                          <p className="text-slate-400 text-xs mt-1">Hệ thống đang lập hóa đơn và vé điện tử...</p>
                        </div>
                      </Motion.div>
                    )}

                    {flowState === 'success' && activeRegistration && (
                      <Motion.div
                        key="success"
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="text-center space-y-6"
                      >
                        <div className="flex flex-col items-center">
                          <span className="inline-flex p-3 bg-emerald-50 text-emerald-500 rounded-full mb-4 animate-bounce">
                            <span className="material-symbols-outlined text-4xl">check_circle</span>
                          </span>
                          <h3 className="text-2xl font-black text-slate-900">Đăng ký thành công!</h3>
                          <p className="text-slate-400 text-xs mt-1">Vé điện tử của bạn đã được xuất.</p>
                        </div>

                        {activeRegistration.tickets && activeRegistration.tickets.map((t, idx) => (
                          <div key={t.id || idx} className="border-t border-dashed border-slate-200 pt-6 mt-6">
                            <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100 flex flex-col items-center">
                              <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">Mã vé</p>
                              <p className="text-indigo-600 font-extrabold text-lg mt-0.5">#{t.ticketCode}</p>
                              <span className="mt-3 px-3 py-1 bg-indigo-50 text-indigo-600 text-xs font-black rounded-lg uppercase">
                                {t.ticketTypeName}
                              </span>
                            </div>
                          </div>
                        ))}

                        <button
                          onClick={() => navigate('/attendee/tickets', { state: { selectedRegId: activeRegistration.id } })}
                          className="w-full bg-[#5c46e5] text-white py-4 rounded-2xl font-black text-base hover:bg-[#4d38da] transition mt-6"
                        >
                          Xem QR vào cổng
                        </button>
                      </Motion.div>
                    )}
                  </AnimatePresence>

                  {/* Contact Event Organizer & Ask AI Buttons */}
                  <div className="mt-5 pt-4 border-t border-slate-100 space-y-2.5">
                    {aiEntryState !== 'hidden' && (
                      <button
                        type="button"
                        onClick={handleAskAiAboutEvent}
                        className="w-full py-3.5 px-4 rounded-2xl bg-indigo-50/70 hover:bg-indigo-100/80 border border-indigo-200/80 hover:border-indigo-300 text-indigo-700 text-xs font-black flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                        <span>Hỏi AI về sự kiện</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleOpenOrganizerChat}
                      className="w-full py-3.5 px-4 rounded-2xl bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-slate-700 hover:text-indigo-700 text-xs font-black flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4 text-indigo-600" />
                      <span>Liên hệ Ban tổ chức</span>
                    </button>
                  </div>
                </div>

                {/* Location Card */}
                <div className="bg-white rounded-[40px] overflow-hidden shadow-md border border-slate-100">
                  <div className="h-48 bg-slate-200 relative">
                    <img
                      src="https://images.unsplash.com/photo-1526778548025-fa2f459cd5c1?auto=format&fit=crop&q=80&w=400"
                      alt="Map"
                      className="w-full h-full object-cover opacity-80"
                    />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${event.venue} ${event.address} ${event.city}`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="bg-white/90 backdrop-blur px-6 py-2 rounded-full text-slate-900 font-bold text-sm shadow-xl flex items-center gap-2 hover:bg-white transition"
                      >
                        <span className="material-symbols-outlined text-[18px]">map</span>
                        Mở trong Google Maps
                      </a>
                    </div>
                  </div>
                  <div className="p-6">
                    <h4 className="font-black text-slate-900 mb-2">{event.venue}</h4>
                    <p className="text-slate-500 text-sm leading-relaxed">{event.address}, {event.city}</p>
                  </div>
                </div>


              </div>
            </aside>
          </div>
        </div>
      </main>

      {!isAppSpace && <LandingFooter />}

      {/* Seat Selection Modal (Only for Offline events with a surveyed Seat Map) */}
      {hasSeatMap && (
        <SeatSelectionModal
          isOpen={isSeatModalOpen}
          onClose={() => setIsSeatModalOpen(false)}
          event={event}
          selectedTicketTypeId={selectedTicketTypeId}
          currentSelectedSeats={selectedSeats}
          onConfirmSeats={handleConfirmSeats}
          maxSeatsAllowed={availability.limit || 10}
          maxPerOrder={availability.limit || 10}
        />
      )}

      {/* Quantity Selection Modal (Online events & Offline GA events without seat map) */}
      {!hasSeatMap && isOnlineTicketModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-[32px] w-full max-w-md p-6 sm:p-8 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[#5c46e5] text-2xl">confirmation_number</span>
                <h3 className="text-lg font-black text-slate-900">Chọn vé tham dự</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOnlineTicketModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <div className="space-y-5">
              {/* Chọn loại vé */}
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-wider">Chọn loại vé</label>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {event.ticketTypes?.map(tt => {
                    const reason = getTicketAvailabilityReason(tt, event);
                    const isSelected = (selectedTicketTypeId || event.ticketTypes[0]?.id) === tt.id;
                    return (
                      <div
                        key={tt.id}
                        onClick={() => {
                          if (!reason) setSelectedTicketTypeId(tt.id);
                        }}
                        className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? 'border-[#5c46e5] bg-indigo-50/50 ring-2 ring-[#5c46e5]/10'
                            : reason
                              ? 'border-slate-100 bg-slate-50 opacity-60 cursor-not-allowed'
                              : 'border-slate-200 hover:border-indigo-200 bg-white'
                        }`}
                      >
                        <div>
                          <p className="font-bold text-slate-800 text-sm">{tt.name}</p>
                          {reason && <p className="text-[11px] text-amber-600 font-semibold">{reason}</p>}
                        </div>
                        <span className="font-black text-[#5c46e5] text-sm">{formatPrice(tt.price)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Số lượng */}
              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-xs font-bold text-slate-600 uppercase">Số lượng vé</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setTicketQuantity(prev => Math.max(1, prev - 1))}
                    className="w-8 h-8 rounded-full bg-white border border-slate-200 font-bold text-slate-700 flex items-center justify-center hover:bg-slate-100 active:scale-95 cursor-pointer"
                  >
                    -
                  </button>
                  <span className="font-black text-slate-900 text-base w-6 text-center">{ticketQuantity}</span>
                  <button
                    type="button"
                    onClick={() => setTicketQuantity(prev => Math.min(availability.limit || 10, prev + 1))}
                    className="w-8 h-8 rounded-full bg-white border border-slate-200 font-bold text-slate-700 flex items-center justify-center hover:bg-slate-100 active:scale-95 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Tổng cộng */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-sm font-bold text-slate-600">Tổng cộng:</span>
                <span className="text-2xl font-black text-slate-900">{formatPrice(getTotalAmount())}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!selectedTicketTypeId && event.ticketTypes?.[0]?.id) {
                    setSelectedTicketTypeId(event.ticketTypes[0].id);
                  }
                  setHasOnlineConfirmed(true);
                  setIsOnlineTicketModalOpen(false);
                }}
                className="w-full py-4 rounded-2xl bg-[#5c46e5] hover:bg-[#4d38da] text-white font-black text-sm transition shadow-lg shadow-indigo-200 cursor-pointer"
              >
                Xác nhận chọn vé
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Contact Event Organizer Modal */}
      {isContactModalOpen && event && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-lg rounded-[32px] bg-white p-6 sm:p-7 shadow-2xl space-y-4">
            <button
              type="button"
              onClick={() => setIsContactModalOpen(false)}
              className="absolute right-5 top-5 p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-indigo-50 text-indigo-600">
                <MessageSquare className="w-6 h-6" />
              </div>
              <div className="min-w-0 pr-6">
                <h3 className="text-base font-black text-slate-900">Liên hệ Ban tổ chức</h3>
                <p className="text-xs text-slate-500 truncate">{event.title}</p>
              </div>
            </div>

            <form onSubmit={handleSendOrganizerInquiry} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Chủ đề cần hỗ trợ
                </label>
                <select
                  value={contactTopic}
                  onChange={(e) => setContactTopic(e.target.value)}
                  className="w-full p-3 text-sm font-semibold rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 transition cursor-pointer"
                >
                  {Object.entries(TOPIC_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Nội dung câu hỏi cho Ban tổ chức
                </label>
                <textarea
                  rows={4}
                  placeholder="Nhập câu hỏi về hạng vé, lịch trình, quy định check-in hoặc đặt vé đoàn..."
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  className="w-full p-3 text-sm rounded-none border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 transition"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Nếu chưa mua vé, bạn có thể gửi tối đa 3 câu hỏi trước khi Ban tổ chức phản hồi.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                <button
                  type="button"
                  onClick={() => handleSendOrganizerInquiry()}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                >
                  Mở hộp thư sự kiện
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsContactModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100 transition cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-black hover:bg-indigo-700 shadow-md transition cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Gửi & Mở Chat</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default EventDetailPage;
