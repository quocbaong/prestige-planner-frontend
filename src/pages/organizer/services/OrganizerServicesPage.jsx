import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import ConfirmActionModal from '@/components/modals/ConfirmActionModal';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  Store,
  Search,
  Filter,
  Layers,
  Users,
  Image as ImageIcon,
  Tag,
  BriefcaseBusiness,
  Star,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  MapPin,
  Phone,
  Mail,
  DollarSign,
  ArrowRight,
  Eye,
  MessageSquare,
  Bookmark,
  Check,
  X,
  Plus,
  Send,
  Building2,
  ChevronDown,
  Info,
  CalendarCheck,
  ShoppingBag,
  ExternalLink,
  Volume2,
  ClipboardList,
  FileText,
  AlertTriangle
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  marketplaceService,
  SERVICE_CATEGORIES,
  SERVICE_STATUSES
} from '@/services/vendor/marketplaceService';
import { formatBookingDateTime, buildBookingCheckoutPath } from '@/services/vendor/bookingStatus';
import { eventService } from '@/services/events/eventService';
import { formatVendorSlaBadge } from '@/services/core/chatService';
import { useAuth } from '@/stores/useAuth';
import { validateSetupTimeSufficiency } from '@/lib/leadTimeHelper';
import OrganizerBookingCard from './components/OrganizerBookingCard';
import BookingComplianceModal from '@/components/modals/BookingComplianceModal';
import BookingDisputeModal from './components/BookingDisputeModal';
import { SERVICE_IMAGE_PLACEHOLDER } from '@/lib/eventImage';

const CATEGORY_ICONS = {
  all: Layers,
  sound_light: Volume2,
  stage_decor: Layers,
  mc_host: Users,
  media_photo: ImageIcon,
  catering: Tag,
  equipment: BriefcaseBusiness,
};

const toLocalDateStr = (d) => {
  if (!d || isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const toLocalTimeStr = (d) => {
  if (!d || isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const formatServiceDate = (dateStr, startTime, endTime, isAllDay) => {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const [y, m, d] = parts;
      const viDate = `${d}/${m}/${y}`;
      if (isAllDay) {
        return `${viDate} (Cả ngày)`;
      }
      if (startTime && endTime) {
        return `${viDate} (${startTime} - ${endTime})`;
      }
      if (startTime) {
        return `${viDate} (Từ ${startTime})`;
      }
      return viDate;
    }
    return dateStr;
  } catch {
    return dateStr;
  }
};

const formatBookingTime = (isoStr) => formatBookingDateTime(isoStr, '');

const OrganizerServicesPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(() =>
    ['marketplace', 'my_bookings', 'saved', 'my_requests'].includes(tabParam)
      ? tabParam
      : 'marketplace'
  ); // 'marketplace' | 'my_bookings' | 'saved' | 'my_requests'
  const eventIdParam = searchParams.get('eventId');
  const eventNameParam = searchParams.get('eventName');

  const [services, setServices] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [organizerEvents, setOrganizerEvents] = useState([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [priceRange, setPriceRange] = useState('ALL'); // 'ALL' | 'UNDER_10M' | '10M_25M' | 'OVER_25M'
  const [sortBy, setSortBy] = useState('rating');
  const [savedServiceIds, setSavedServiceIds] = useState([]);

  // Modals
  const [detailService, setDetailService] = useState(null);
  const [hireModalService, setHireModalService] = useState(null);
  const [chatModalService, setChatModalService] = useState(null);

  // Review Modal State
  const [reviewModalBooking, setReviewModalBooking] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewHoverRating, setReviewHoverRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewTags, setReviewTags] = useState(['Đúng giờ', 'Thiết bị chuyên nghiệp']);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [serviceReviews, setServiceReviews] = useState([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [reviewedBookingIds, setReviewedBookingIds] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('reviewed_booking_ids') || '[]');
      return Array.isArray(stored) ? stored : [];
    } catch {
      return [];
    }
  });

  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);

  // Reverse Marketplace / RFP: Service Requests & Proposals
  const [serviceRequests, setServiceRequests] = useState([]);
  const [isCreateRequestModalOpen, setIsCreateRequestModalOpen] = useState(false);
  const [viewingRequest, setViewingRequest] = useState(null);
  const [requestProposals, setRequestProposals] = useState([]);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [newRequestForm, setNewRequestForm] = useState({
    eventId: eventIdParam || '',
    title: '',
    categoryId: 'sound_light',
    budget: '',
    attendeeCount: '200',
    eventDate: todayStr,
    eventLocation: '',
    description: '',
    deadline: '',
  });

  const availableEvents = organizerEvents;

  // Hire Form State
  const [agreeHandover, setAgreeHandover] = useState(false);
  const [hireForm, setHireForm] = useState({
    eventId: eventIdParam || '',
    executionDate: todayStr,
    startTime: '08:00',
    endTime: '17:00',
    isAllDay: false,
    serviceDate: formatServiceDate(todayStr, '08:00', '17:00', false),
    specialNotes: '',
    contactPhone: user?.phone || '',
    contactEmail: user?.email || ''
  });

  const setupValidation = useMemo(() => {
    if (!hireModalService) {
      return { isValid: true, message: '', leadHours: 2, setupDateTime: null, setupTimeDisplay: '' };
    }
    return validateSetupTimeSufficiency(
      hireForm.executionDate,
      hireForm.isAllDay ? '08:00' : hireForm.startTime,
      hireModalService.leadTime
    );
  }, [hireModalService, hireForm.executionDate, hireForm.startTime, hireForm.isAllDay]);

  const handleDateChange = (date) => {
    const formatted = formatServiceDate(date, hireForm.startTime, hireForm.endTime, hireForm.isAllDay);
    setHireForm((prev) => ({
      ...prev,
      executionDate: date,
      serviceDate: formatted
    }));
  };

  const handleTimeChange = (start, end) => {
    const formatted = formatServiceDate(hireForm.executionDate, start, end, hireForm.isAllDay);
    setHireForm((prev) => ({
      ...prev,
      startTime: start,
      endTime: end,
      serviceDate: formatted
    }));
  };

  const handleAllDayToggle = (checked) => {
    const formatted = formatServiceDate(hireForm.executionDate, hireForm.startTime, hireForm.endTime, checked);
    setHireForm((prev) => ({
      ...prev,
      isAllDay: checked,
      serviceDate: formatted
    }));
  };

  useEffect(() => {
    if (user) {
      setHireForm((prev) => ({
        ...prev,
        contactPhone: prev.contactPhone || user.phone || '',
        contactEmail: prev.contactEmail || user.email || ''
      }));
    }
  }, [user]);

  useEffect(() => {
    if (eventIdParam) {
      setHireForm((prev) => ({
        ...prev,
        eventId: eventIdParam,
      }));
    }
  }, [eventIdParam]);

  // Chat/Consultation Form State
  const [chatMessage, setChatMessage] = useState('');

  const [, setIsLoading] = useState(false);

  // Load services and bookings
  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      // Load ACTIVE services for Organizer marketplace, current bookings, and service requests
      const [allServices, myBookings, allRequests] = await Promise.all([
        marketplaceService.getServices({ status: 'ACTIVE' }),
        marketplaceService.getBookings(user?.id ? { organizerId: user.id } : {}),
        marketplaceService.getServiceRequests()
      ]);

      const localReviews = typeof window !== 'undefined'
        ? JSON.parse(localStorage.getItem('vendor_service_reviews') || '[]')
        : [];

      const rawList = Array.isArray(allServices) ? allServices : [];
      const updatedServices = rawList.map((srv) => {
        const matching = localReviews.filter((r) => r.serviceId === srv.id);
        if (matching.length > 0) {
          const totalRating = matching.reduce((sum, r) => sum + (Number(r.rating) || 5), 0);
          const computedAvg = Number((totalRating / matching.length).toFixed(1));
          return {
            ...srv,
            rating: computedAvg,
            reviewCount: Math.max(srv.reviewCount || 0, matching.length)
          };
        }
        return srv;
      });

      setServices(updatedServices);
      setBookings(Array.isArray(myBookings) ? myBookings : []);
      setServiceRequests(Array.isArray(allRequests) ? allRequests : []);
    } catch (err) {
      console.error('Failed to load marketplace data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  // Load reviews when opening a service detail
  useEffect(() => {
    if (detailService?.id) {
      setIsLoadingReviews(true);
      marketplaceService
        .getServiceReviews(detailService.id)
        .then((res) => setServiceReviews(Array.isArray(res) ? res : []))
        .catch(() => setServiceReviews([]))
        .finally(() => setIsLoadingReviews(false));
    } else {
      setServiceReviews([]);
    }
  }, [detailService?.id]);

  // Load proposals when viewing a request
  useEffect(() => {
    if (viewingRequest?.id) {
      marketplaceService
        .getServiceProposals(viewingRequest.id)
        .then((res) => setRequestProposals(Array.isArray(res) ? res : []))
        .catch(() => setRequestProposals([]));
    } else {
      setRequestProposals([]);
    }
  }, [viewingRequest?.id]);

  useEffect(() => {
    loadData();
    const unsubServices = marketplaceService.subscribe(() => loadData());
    const unsubBookings = marketplaceService.subscribeBookings(() => loadData());
    const unsubRequests = marketplaceService.subscribeRequests(() => loadData());
    const unsubProposals = marketplaceService.subscribeProposals(() => {
      loadData();
      if (viewingRequest?.id) {
        marketplaceService
          .getServiceProposals(viewingRequest.id)
          .then((res) => setRequestProposals(Array.isArray(res) ? res : []));
      }
    });

    // Fetch real organizer events from backend
    eventService
      .getEvents()
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : [];
        if (list.length > 0) {
          const mapped = list.map((evt) => {
            const startObj = evt.startDate ? new Date(evt.startDate) : null;
            const endObj = evt.endDate ? new Date(evt.endDate) : null;
            const localDate = startObj && !isNaN(startObj.getTime()) ? toLocalDateStr(startObj) : '';
            const localStartTime = startObj && !isNaN(startObj.getTime()) ? toLocalTimeStr(startObj) : '';
            const localEndTime = endObj && !isNaN(endObj.getTime()) ? toLocalTimeStr(endObj) : '';
            return {
              id: evt.id,
              name: evt.title || evt.name,
              rawDate: localDate,
              rawStartTime: localStartTime,
              rawEndTime: localEndTime,
              date: startObj && !isNaN(startObj.getTime()) ? startObj.toLocaleDateString('vi-VN') : 'Sắp diễn ra',
              venue: evt.venue || evt.address || 'Địa điểm chưa công bố',
              attendees: `${evt.currentAttendees || 0} / ${evt.maxAttendees || 500} khách`
            };
          });
          setOrganizerEvents(mapped);
          const initialEvt = (eventIdParam && mapped.find((m) => m.id === eventIdParam)) || mapped[0];
          if (initialEvt) {
            const initialDate = initialEvt.rawDate || todayStr;
            const initialStart = initialEvt.rawStartTime || '08:00';
            const initialEnd = initialEvt.rawEndTime || '17:00';
            const initialFormatted = formatServiceDate(initialDate, initialStart, initialEnd, false);
            setHireForm((prev) => ({
              ...prev,
              eventId: initialEvt.id,
              executionDate: initialDate,
              startTime: initialStart,
              endTime: initialEnd,
              isAllDay: false,
              serviceDate: initialFormatted
            }));
          }
        } else {
          setOrganizerEvents([]);
        }
      })
      .catch(() => {
        setOrganizerEvents([]);
      });

    return () => {
      unsubServices();
      unsubBookings();
      unsubRequests();
      unsubProposals();
    };
  }, [loadData, eventIdParam, todayStr, viewingRequest?.id]);

  // Approved services only for marketplace view
  const approvedServices = useMemo(() => {
    return services.filter((s) => s.status === 'ACTIVE');
  }, [services]);

  // Filtered Services
  const filteredServices = useMemo(() => {
    return approvedServices
      .filter((s) => {
        const matchCategory = selectedCategory === 'all' || s.categoryId === selectedCategory;
        const query = searchQuery.trim().toLowerCase();
        const matchQuery =
          !query ||
          s.name?.toLowerCase().includes(query) ||
          s.vendorName?.toLowerCase().includes(query) ||
          s.categoryName?.toLowerCase().includes(query) ||
          s.description?.toLowerCase().includes(query);

        let matchPrice = true;
        if (priceRange === 'UNDER_10M') matchPrice = s.price < 10000000;
        if (priceRange === '10M_25M') matchPrice = s.price >= 10000000 && s.price <= 25000000;
        if (priceRange === 'OVER_25M') matchPrice = s.price > 25000000;

        return matchCategory && matchQuery && matchPrice;
      })
      .sort((a, b) => {
        if (sortBy === 'recommended') return (b.rankScore || 0) - (a.rankScore || 0);
        if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
        if (sortBy === 'bookings') return (b.bookingsCount || 0) - (a.bookingsCount || 0);
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        return 0;
      });
  }, [approvedServices, selectedCategory, searchQuery, priceRange, sortBy]);

  // Saved / Bookmarked services
  const savedServices = useMemo(() => {
    return approvedServices.filter((s) => savedServiceIds.includes(s.id));
  }, [approvedServices, savedServiceIds]);

  // Toggle bookmark
  const toggleSaveService = (id, e) => {
    if (e) e.stopPropagation();
    setSavedServiceIds((prev) => {
      const exists = prev.includes(id);
      if (exists) {
        toast('Đã gỡ dịch vụ khỏi danh sách lưu', { icon: '🗑️' });
        return prev.filter((item) => item !== id);
      } else {
        toast.success('Đã lưu gói dịch vụ vào mục quan tâm!');
        return [...prev, id];
      }
    });
  };

  // Open Hire / Add to Event Modal
  const openHireModal = (service, e) => {
    if (e) e.stopPropagation();
    setHireModalService(service);
    setAgreeHandover(false);
    const selectedEvt = organizerEvents.find((evt) => evt.id === hireForm.eventId) || organizerEvents[0];
    if (selectedEvt) {
      const evtDate = selectedEvt.rawDate || todayStr;
      const evtStart = selectedEvt.rawStartTime || '08:00';
      const evtEnd = selectedEvt.rawEndTime || '17:00';
      const formatted = formatServiceDate(evtDate, evtStart, evtEnd, false);
      setHireForm((prev) => ({
        ...prev,
        eventId: selectedEvt.id,
        executionDate: evtDate,
        startTime: evtStart,
        endTime: evtEnd,
        isAllDay: false,
        serviceDate: formatted
      }));
    } else {
      const formatted = formatServiceDate(hireForm.executionDate || todayStr, hireForm.startTime, hireForm.endTime, hireForm.isAllDay);
      setHireForm((prev) => ({
        ...prev,
        eventId: '',
        executionDate: prev.executionDate || todayStr,
        serviceDate: formatted
      }));
    }
  };

  // Submit Hire Service Form
  const handleHireSubmit = async (e) => {
    e.preventDefault();
    if (!hireModalService) return;

    const selectedEvt = organizerEvents.find((evt) => evt.id === hireForm.eventId);
    if (!selectedEvt) {
      toast.error('Bạn cần tạo sự kiện trước khi thuê dịch vụ');
      return;
    }

    if (!hireForm.isAllDay && hireForm.startTime && hireForm.endTime && hireForm.endTime <= hireForm.startTime) {
      toast.error('Giờ kết thúc dịch vụ phải sau giờ bắt đầu.');
      return;
    }

    if (!setupValidation.isValid) {
      toast.error(setupValidation.message || 'Thời gian sự kiện không đủ để Nhà cung cấp chuẩn bị trước giờ G.');
      return;
    }

    if (!agreeHandover) {
      toast.error('Vui lòng tích xác nhận cam kết bàn giao mặt bằng đúng giờ cho Nhà cung cấp.');
      return;
    }

    const handoverNote = `[BÀN GIAO MẶT BẰNG & SETUP: Có mặt từ ${setupValidation.setupTimeDisplay} (Yêu cầu chuẩn bị ${hireModalService.leadTime || '2 giờ'} trước giờ G)]`;
    const combinedNotes = hireForm.specialNotes?.trim()
      ? `${handoverNote}\n${hireForm.specialNotes.trim()}`
      : handoverNote;

    try {
      const effectiveStart = hireForm.isAllDay ? '08:00' : (hireForm.startTime || '08:00');
      const effectiveEnd = hireForm.isAllDay ? '18:00' : (hireForm.endTime || '17:00');
      const startDt = new Date(`${hireForm.executionDate}T${effectiveStart}:00`);
      const endDt = new Date(`${hireForm.executionDate}T${effectiveEnd}:00`);

      const booking = await marketplaceService.bookService({
        serviceId: hireModalService.id,
        eventId: selectedEvt.id,
        serviceStartAt: !isNaN(startDt.getTime()) ? startDt.toISOString() : undefined,
        serviceEndAt: !isNaN(endDt.getTime()) && endDt > startDt ? endDt.toISOString() : undefined,
        notes: combinedNotes,
        organizerPhone: hireForm.contactPhone || user?.phone || '',
        organizerEmail: hireForm.contactEmail || user?.email || '',
      });

      toast.success(
        `🎉 Đã gửi yêu cầu thuê gói dịch vụ tới ${hireModalService.vendorName}! Mã đơn: ${booking.id}`,
        { duration: 4500 }
      );
      setHireModalService(null);
      setAgreeHandover(false);
      await loadData();
      setActiveTab('my_bookings');
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Có lỗi khi gửi yêu cầu thuê dịch vụ');
    }
  };

  const refreshBookings = useCallback(async () => {
    try {
      const myBookings = await marketplaceService.getBookings(
        user?.id ? { organizerId: user.id } : {}
      );
      setBookings(Array.isArray(myBookings) ? myBookings : []);
    } catch (err) {
      console.error('Failed to refresh organizer bookings:', err);
    }
  }, [user?.id]);

  const hasPendingBooking = useMemo(
    () =>
      bookings.some((b) =>
        ['REQUESTED', 'ACCEPTED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED'].includes(
          b.status
        )
      ),
    [bookings]
  );

  // Reload bookings when switching to "Gói đã thuê & Trao đổi" and when returning to the tab/window.
  useEffect(() => {
    if (activeTab !== 'my_bookings') return undefined;

    refreshBookings();

    const handleFocus = () => {
      refreshBookings();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshBookings();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeTab, refreshBookings]);

  // Light polling while any booking is waiting on vendor/system status updates.
  useEffect(() => {
    if (activeTab !== 'my_bookings' || !hasPendingBooking) return undefined;

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshBookings();
      }
    }, 20000);

    return () => clearInterval(intervalId);
  }, [activeTab, hasPendingBooking, refreshBookings]);

  // Booking action & dispute modal state
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionBookingId, setActionBookingId] = useState(null);
  const [disputeModalBooking, setDisputeModalBooking] = useState(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [complianceModal, setComplianceModal] = useState({ isOpen: false, booking: null, tab: 'survey' });
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);

  useEffect(() => {
    if (activeTab !== 'my_bookings') return undefined;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [activeTab]);

  // Pay booking deposit on the in-app VietQR checkout page
  const handlePayDeposit = (booking) => {
    navigate(buildBookingCheckoutPath(booking.id, 'deposit'));
  };

  // Pay booking shortfall on the in-app VietQR checkout page
  const handlePayShortfall = (booking) => {
    navigate(buildBookingCheckoutPath(booking.id, 'shortfall'));
  };

  const [confirmModal, setConfirmModal] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Accept completed work
  const handleAcceptWork = (booking) => {
    setConfirmModal({
      actionType: 'approve',
      badgeText: 'Xác nhận nghiệm thu',
      title: 'Nghiệm thu dịch vụ',
      message: 'Xác nhận nghiệm thu dịch vụ này? Sau khi nghiệm thu, hệ thống sẽ tiến hành quyết toán cho nhà cung cấp.',
      confirmText: 'Xác nhận nghiệm thu',
      onConfirm: async () => {
        try {
          setConfirmLoading(true);
          setActionBookingId(booking.id);
          await marketplaceService.acceptWork(booking.id);
          toast.success('Đã xác nhận nghiệm thu dịch vụ');
          setConfirmModal(null);
          await loadData();
        } catch (err) {
          toast.error(err?.response?.data?.message || err?.message || 'Không thể xác nhận nghiệm thu');
        } finally {
          setActionBookingId(null);
          setConfirmLoading(false);
        }
      }
    });
  };

  const handleOpenDisputeModal = (booking) => {
    setDisputeModalBooking(booking);
    setDisputeReason('');
  };

  const handleSubmitDispute = async (e) => {
    e.preventDefault();
    if (!disputeModalBooking) return;
    const trimmedReason = disputeReason.trim();
    if (!trimmedReason) {
      toast.error('Vui lòng nhập lý do khiếu nại');
      return;
    }
    try {
      setIsSubmittingDispute(true);
      await marketplaceService.disputeBooking(disputeModalBooking.id, trimmedReason);
      toast.success('Đã gửi yêu cầu khiếu nại tới Ban Quản Trị');
      setDisputeModalBooking(null);
      setDisputeReason('');
      await loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể gửi yêu cầu khiếu nại');
    } finally {
      setIsSubmittingDispute(false);
    }
  };

  // Cancel booking request
  const handleCancelBooking = (booking) => {
    const hasDeposit = Boolean(
      booking.depositPaidAt || booking.status === 'CONFIRMED' || booking.status === 'IN_PROGRESS'
    );
    const confirmMessage = hasDeposit
      ? 'Bạn có chắc muốn hủy đơn dịch vụ này? Lưu ý: Sau khi đã đặt cọc, tiền cọc sẽ thuộc về nhà cung cấp (Vendor) và không được hoàn lại.'
      : 'Bạn có chắc muốn hủy yêu cầu đặt gói dịch vụ này? Lưu ý: Nếu hủy sau khi đã đặt cọc, tiền cọc sẽ thuộc về nhà cung cấp.';
    setConfirmModal({
      actionType: 'suspend',
      badgeText: 'Xác nhận hủy đơn',
      title: 'Hủy đơn dịch vụ',
      message: confirmMessage,
      confirmText: 'Xác nhận hủy',
      onConfirm: async () => {
        try {
          setConfirmLoading(true);
          setActionBookingId(booking.id);
          await marketplaceService.updateBookingStatus(booking.id, 'CANCELLED');
          toast.success('Đã hủy đơn dịch vụ thành công');
          setConfirmModal(null);
          await loadData();
        } catch (err) {
          toast.error(err?.response?.data?.message || err?.message || 'Có lỗi khi hủy đơn dịch vụ');
        } finally {
          setActionBookingId(null);
          setConfirmLoading(false);
        }
      }
    });
  };

  const buildChatNavigationState = (target, initialMsg = undefined) => {
    if (!target) return null;
    const trimmed = typeof initialMsg === 'string' && initialMsg.trim() ? initialMsg.trim() : undefined;
    if (target.bookingId) {
      return {
        booking: { id: target.bookingId },
        ...(trimmed ? { initialMessage: trimmed } : {}),
      };
    }
    if (target.id) {
      return {
        service: target,
        ...(trimmed ? { initialMessage: trimmed } : {}),
      };
    }
    return null;
  };

  // Submit Consultation / Message to Vendor
  const handleSendChatMessage = (e) => {
    e.preventDefault();
    if (!chatMessage.trim() || !chatModalService) return;

    const navState = buildChatNavigationState(chatModalService, chatMessage);
    if (!navState) {
      toast.error('Không tìm thấy mã dịch vụ hoặc đơn đặt để mở cuộc trò chuyện.');
      return;
    }

    setChatMessage('');
    setChatModalService(null);
    navigate('/organizer/chat', { state: navState });
  };

  const formatVND = (num) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num || 0);
  };

  // Reverse Marketplace / RFP: My Requests & Handlers
  const myRequests = useMemo(() => {
    return serviceRequests.filter(r => !user?.id || r.organizerId === user.id);
  }, [serviceRequests, user?.id]);

  const handleOpenCreateRequestModal = (initialCategory = null) => {
    const defaultEvt = organizerEvents.find((evt) => evt.id === eventIdParam) || organizerEvents[0];
    setNewRequestForm({
      eventId: defaultEvt?.id || '',
      title: '',
      categoryId: (initialCategory && initialCategory !== 'all') ? initialCategory : (selectedCategory !== 'all' ? selectedCategory : 'sound_light'),
      budget: '',
      attendeeCount: '200',
      eventDate: defaultEvt?.rawDate || todayStr,
      eventLocation: defaultEvt?.venue || '',
      description: '',
      deadline: '',
    });
    setIsCreateRequestModalOpen(true);
  };

  const handleCreateServiceRequest = async (e) => {
    e.preventDefault();
    const selectedEvt = organizerEvents.find(ev => ev.id === newRequestForm.eventId);
    if (!selectedEvt) {
      toast.error('Bạn cần tạo sự kiện trước khi thuê dịch vụ');
      return;
    }
    if (!newRequestForm.title.trim()) {
      toast.error('Vui lòng nhập tiêu đề nhu cầu dịch vụ cần tìm');
      return;
    }
    const budget = Number(newRequestForm.budget);
    if (!Number.isSafeInteger(budget) || budget < 100000 || budget % 100000 !== 0) {
      toast.error('Ngân sách phải là bội số của 100.000đ và tối thiểu 100.000đ');
      return;
    }
    if (!newRequestForm.description.trim()) {
      toast.error('Vui lòng mô tả yêu cầu chi tiết để nhà cung cấp báo giá chính xác');
      return;
    }

    try {
      setIsSubmittingRequest(true);

      await marketplaceService.createServiceRequest({
        organizerId: user?.id || '',
        organizerName: user?.fullName || '',
        organizerPhone: user?.phone || '',
        organizerEmail: user?.email || '',
        eventId: selectedEvt.id,
        eventName: selectedEvt.name,
        eventDate: selectedEvt.rawDate || '',
        eventLocation: selectedEvt.venue || '',
        title: newRequestForm.title.trim(),
        categoryId: newRequestForm.categoryId,
        budget,
        attendeeCount: Number(newRequestForm.attendeeCount) || 100,
        description: newRequestForm.description.trim(),
        deadline: newRequestForm.deadline || '',
      });

      toast.success('🎉 Đăng bài tìm kiếm dịch vụ thành công! Các nhà cung cấp sẽ xem và gửi báo giá cho bạn.');
      setIsCreateRequestModalOpen(false);
      await loadData();
      setActiveTab('my_requests');
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Có lỗi khi đăng bài tìm kiếm dịch vụ');
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const handleAcceptProposal = (request, proposal) => {
    setConfirmModal({
      actionType: 'approve',
      badgeText: 'Xác nhận báo giá',
      title: 'Chọn báo giá Vendor',
      message: `Bạn có chắc chắn muốn chọn báo giá từ "${proposal.vendorName}" với mức giá ${formatVND(proposal.proposedPrice)}?`,
      description: 'Sau khi đồng ý, bài đăng sẽ dừng nhận báo giá mới và tạo đơn đặt dịch vụ với nhà cung cấp này.',
      confirmText: 'Chọn báo giá',
      onConfirm: async () => {
        try {
          setConfirmLoading(true);
          await marketplaceService.acceptProposal(request, proposal);
          toast.success(`🎉 Đã đồng ý báo giá từ ${proposal.vendorName}! Bài đăng đã dừng nhận báo giá mới.`);
          setConfirmModal(null);
          setViewingRequest(null);
          await loadData();
          setActiveTab('my_bookings');
        } catch (err) {
          toast.error(err?.apiError?.message || err?.response?.data?.message || err?.message || 'Có lỗi khi chấp thuận báo giá');
        } finally {
          setConfirmLoading(false);
        }
      }
    });
  };

  const handleRejectProposal = (request, proposal) => {
    setConfirmModal({
      actionType: 'suspend',
      badgeText: 'Từ chối báo giá',
      title: 'Từ chối báo giá Vendor',
      message: `Bạn có chắc chắn muốn từ chối (không chấp nhận) báo giá từ "${proposal.vendorName}"?`,
      confirmText: 'Từ chối báo giá',
      onConfirm: async () => {
        try {
          setConfirmLoading(true);
          await marketplaceService.rejectProposal(proposal.id);
          toast.success(`Đã từ chối báo giá từ ${proposal.vendorName}.`);
          setConfirmModal(null);
          const updatedProposals = await marketplaceService.getServiceProposals(request.id);
          setRequestProposals(Array.isArray(updatedProposals) ? updatedProposals : []);
          await loadData();
        } catch (err) {
          toast.error(err?.apiError?.message || err?.response?.data?.message || err?.message || 'Có lỗi khi từ chối báo giá');
        } finally {
          setConfirmLoading(false);
        }
      }
    });
  };

  const handleChatWithVendorFromProposal = (proposal, request) => {
    const navState = {
      rfp: { requestId: proposal.requestId || request.id, vendorId: proposal.vendorId },
      initialMessage: `Chào ${proposal.vendorName}, tôi muốn trao đổi chi tiết hơn về báo giá ${formatVND(proposal.proposedPrice)} cho nhu cầu "${request.title}".`
    };
    navigate('/organizer/chat', { state: navState });
  };

  return (
    <div className="p-4 sm:p-6 lg:p-10 max-w-[1600px] mx-auto animate-in fade-in duration-500 bg-[#f8fafc] min-h-[calc(100vh-80px)] space-y-8">
      {/* 1. Hero Banner */}
      <section className="relative overflow-hidden rounded-[32px] border border-slate-200 bg-gradient-to-br from-indigo-900 via-indigo-700 to-blue-600 p-6 text-white shadow-xl shadow-indigo-500/15 sm:p-8">
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl lg:text-4xl">
              Khám phá & Thuê dịch vụ cho Sự kiện
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-blue-100 sm:text-base">
              Tìm kiếm các gói âm thanh, ánh sáng, MC, chụp ảnh, tiệc teabreak và thiết bị sân khấu từ các nhà cung cấp uy tín đã được Ban Quản Trị Sàn thẩm định.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-3 text-center sm:text-left">
              <div className="text-2xl font-black text-amber-300">{approvedServices.length}</div>
              <div className="text-xs text-blue-100 font-medium">Gói dịch vụ sẵn sàng</div>
            </div>
            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-3 text-center sm:text-left">
              <div className="text-2xl font-black text-emerald-300">100%</div>
              <div className="text-xs text-blue-100 font-medium">Bảo chứng sàn</div>
            </div>
          </div>
        </div>

        {/* Decorative circle */}
        <div className="absolute -right-16 -top-16 h-60 w-60 rounded-full bg-blue-400/20 blur-3xl pointer-events-none" />
      </section>

      {/* Event Context Alert if navigated from Event list */}
      {eventNameParam && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-indigo-50/90 border border-indigo-200/80 rounded-2xl text-indigo-900 shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <CalendarCheck className="h-5 w-5 text-indigo-600 shrink-0" />
            <span className="text-sm font-semibold">
              Đang tìm kiếm & thuê gói dịch vụ cho sự kiện: <strong className="font-black text-indigo-700 underline">{eventNameParam}</strong>
            </span>
          </div>
          <button
            onClick={() => setSearchParams({})}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-800 underline self-start sm:self-auto cursor-pointer"
          >
            Xem tất cả sự kiện
          </button>
        </div>
      )}

      {/* 2. Main Navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex items-center gap-3 sm:gap-6 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setActiveTab('marketplace')}
            className={`pb-3 text-sm sm:text-base font-bold transition relative whitespace-nowrap cursor-pointer ${
              activeTab === 'marketplace'
                ? 'text-indigo-600 border-b-2 border-indigo-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Dịch vụ sàn ({approvedServices.length})
          </button>
          <button
            onClick={() => setActiveTab('my_bookings')}
            className={`pb-3 text-sm sm:text-base font-bold transition relative whitespace-nowrap cursor-pointer flex items-center gap-2 ${
              activeTab === 'my_bookings'
                ? 'text-indigo-600 border-b-2 border-indigo-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Đã thuê
            {bookings.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-black">
                {bookings.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('saved')}
            className={`pb-3 text-sm sm:text-base font-bold transition relative whitespace-nowrap cursor-pointer flex items-center gap-2 ${
              activeTab === 'saved'
                ? 'text-indigo-600 border-b-2 border-indigo-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Đã lưu ({savedServices.length})
          </button>
          <button
            onClick={() => setActiveTab('my_requests')}
            className={`pb-3 text-sm sm:text-base font-bold transition relative whitespace-nowrap cursor-pointer flex items-center gap-2 ${
              activeTab === 'my_requests'
                ? 'text-indigo-600 border-b-2 border-indigo-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <ClipboardList className="w-4 h-4 text-amber-500" />
            Tin tìm dịch vụ
            {myRequests.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-xs font-black">
                {myRequests.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleOpenCreateRequestModal()}
          className="mb-2 self-start sm:self-auto flex items-center gap-2 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold shadow-md shadow-indigo-100 transition active:scale-95 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Đăng tin tìm dịch vụ</span>
        </button>
      </div>

      {/* 3. TAB CONTENT: MARKETPLACE */}
      {activeTab === 'marketplace' && (
        <div className="space-y-6">
          {/* Search & Smart Filter Toolbar */}
          <div className="rounded-[28px] border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              {/* Search */}
              <div className="lg:flex-1 min-w-0 relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Tìm kiếm theo tên gói dịch vụ, thiết bị, đối tác..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-indigo-500 focus:outline-none transition"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:items-center gap-3 shrink-0">
                {/* Category Filter */}
                <div className="relative lg:w-[190px]">
                  <Layers className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="w-full pl-10 pr-8 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-indigo-500 focus:outline-none appearance-none transition cursor-pointer"
                  >
                    {SERVICE_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                </div>

                {/* Price Range Filter */}
                <div className="relative lg:w-[215px]">
                  <DollarSign className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <select
                    value={priceRange}
                    onChange={(e) => setPriceRange(e.target.value)}
                    className="w-full pl-10 pr-8 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-indigo-500 focus:outline-none appearance-none transition cursor-pointer"
                  >
                    <option value="ALL">Tất cả mức giá</option>
                    <option value="UNDER_10M">Dưới 10.000.000 ₫</option>
                    <option value="10M_25M">Từ 10.000.000 ₫ - 25.000.000 ₫</option>
                    <option value="OVER_25M">Trên 25.000.000 ₫</option>
                  </select>
                  <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                </div>

                {/* Sort By */}
                <div className="relative lg:w-[215px]">
                  <Filter className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="w-full pl-10 pr-8 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-indigo-500 focus:outline-none appearance-none transition cursor-pointer"
                  >
                    <option value="recommended">Đề xuất uy tín & SLA</option>
                    <option value="rating">Đánh giá sao cao nhất</option>
                    <option value="bookings">Đặt nhiều nhất</option>
                    <option value="price_asc">Giá tăng dần</option>
                    <option value="price_desc">Giá giảm dần</option>
                  </select>
                  <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>

          {/* Service Cards Grid */}
          {filteredServices.length === 0 ? (
            <div className="py-16 px-6 text-center rounded-[32px] border border-slate-200/80 bg-white space-y-4">
              <div className="mx-auto w-16 h-16 rounded-3xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Store className="h-8 w-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-800">Không tìm thấy gói dịch vụ phù hợp?</h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Bạn có yêu cầu riêng biệt hoặc ngân sách đặc thù? Hãy đăng bài mô tả nhu cầu để các Nhà cung cấp uy tín trên sàn chủ động gửi giải pháp và báo giá cho bạn.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenCreateRequestModal(selectedCategory)}
                className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-2xl font-bold text-sm shadow-lg shadow-indigo-200 transition active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Đăng bài tìm kiếm dịch vụ ngay
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredServices.map((service) => {
                const isSaved = savedServiceIds.includes(service.id);

                return (
                  <div
                    key={service.id}
                    className="group rounded-[32px] border border-slate-200/90 bg-white overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col"
                  >
                    {/* Thumbnail & Badges */}
                    <div className="relative h-52 w-full overflow-hidden bg-slate-100">
                      <img
                        src={service.imageUrl || SERVICE_IMAGE_PLACEHOLDER}
                        alt={service.name}
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />

                      {/* Top badging */}
                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/90 backdrop-blur-md text-xs font-bold text-slate-900 shadow-sm">
                          {service.categoryName}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-black shadow-sm">
                            <ShieldCheck className="h-3 w-3" />
                            Đã kiểm duyệt
                          </span>
                          <button
                            onClick={(e) => toggleSaveService(service.id, e)}
                            title={isSaved ? 'Bỏ lưu' : 'Lưu dịch vụ'}
                            className={`p-2 rounded-full backdrop-blur-md transition ${
                              isSaved
                                ? 'bg-rose-500 text-white'
                                : 'bg-white/80 text-slate-700 hover:bg-white'
                            }`}
                          >
                            <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-white' : ''}`} />
                          </button>
                        </div>
                      </div>

                      {/* Rating & Capacity pill at bottom */}
                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-white">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-black/60 backdrop-blur-md font-bold">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {(Number(service.rating) || 5.0).toFixed(1)} ({service.reviewCount || 0}) đánh giá
                        </span>
                        <span className="px-2.5 py-1 rounded-xl bg-black/60 backdrop-blur-md font-medium">
                          {service.capacity}
                        </span>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        {/* Vendor info line & SLA badge */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <img
                              src={service.vendorAvatar}
                              alt={service.vendorName}
                              className="h-6 w-6 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                            <span className="text-xs font-bold text-slate-700 truncate">
                              {service.vendorName}
                            </span>
                            {service.vendorVerified && (
                              <ShieldCheck className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                            )}
                          </div>
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px] font-bold shrink-0"
                            title="Chỉ số SLA phản hồi trong 24 giờ của Nhà cung cấp"
                          >
                            <Clock className="h-3 w-3 text-indigo-600" />
                            {formatVendorSlaBadge(service.vendorResponseRate, service.vendorAvgResponseMinutes)}
                          </span>
                        </div>

                        {/* Service Title */}
                        <h3
                          onClick={() => setDetailService(service)}
                          className="text-base font-black text-slate-900 group-hover:text-indigo-600 transition line-clamp-2 cursor-pointer leading-snug"
                        >
                          {service.name}
                        </h3>

                        <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                          {service.description}
                        </p>

                        {/* Top Inclusions bullets */}
                        {(() => {
                          const validItems = (service.includedItems || []).filter(
                            (i) => i !== 'Bàn giao đúng giờ' && i !== 'Hỗ trợ kỹ thuật trực tiếp'
                          );
                          if (validItems.length === 0) return null;
                          return (
                            <div className="pt-2 space-y-1">
                              {validItems.slice(0, 2).map((item, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-center gap-1.5 text-xs text-slate-600 truncate"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                  <span className="truncate">{item}</span>
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </div>

                      {/* Pricing & Actions */}
                      <div className="pt-4 border-t border-slate-100 space-y-3">
                        <div className="flex items-baseline justify-between">
                          <div>
                            <span className="text-xs text-slate-400">Giá trọn gói:</span>
                            <div className="text-lg font-black text-indigo-600">
                              {formatVND(service.price)}
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="text-[11px] font-semibold text-slate-500">
                              Cọc {service.depositRate}% ({formatVND((service.price * service.depositRate) / 100)})
                            </span>
                            <div className="text-[10px] text-slate-400">/{service.priceUnit}</div>
                          </div>
                        </div>

                        {/* Action buttons */}
                        <div className="grid grid-cols-12 gap-2 pt-1">
                          <button
                            onClick={() => setChatModalService(service)}
                            title="Trao đổi trực tiếp với Vendor"
                            className="col-span-3 inline-flex items-center justify-center p-2.5 rounded-2xl border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-indigo-600 transition"
                          >
                            <MessageSquare className="h-4 w-4" />
                          </button>

                          <button
                            onClick={() => setDetailService(service)}
                            className="col-span-3 inline-flex items-center justify-center p-2.5 rounded-2xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition text-xs font-bold"
                          >
                            Chi tiết
                          </button>

                          <button
                            onClick={(e) => openHireModal(service, e)}
                            className="col-span-6 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl bg-indigo-600 text-white text-xs font-black hover:bg-indigo-700 shadow-md shadow-indigo-600/20 transition active:scale-95"
                          >
                            <Plus className="h-4 w-4" />
                            Thuê gói này
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. TAB CONTENT: MY BOOKINGS / INQUIRIES */}
      {activeTab === 'my_bookings' && (
        <div className="space-y-4">
          {bookings.length === 0 ? (
            <div className="py-16 text-center rounded-[32px] border border-slate-200/80 bg-white">
              <ShoppingBag className="mx-auto h-12 w-12 text-slate-300 mb-2" />
              <h3 className="text-base font-bold text-slate-800">Chưa có dịch vụ nào được thêm vào sự kiện</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Khám phá Chợ Dịch Vụ và bấm "Thuê gói này" để gán dịch vụ vào sự kiện của bạn.
              </p>
              <button
                onClick={() => setActiveTab('marketplace')}
                className="mt-4 px-5 py-2.5 rounded-2xl bg-indigo-600 text-white text-xs font-bold shadow-md hover:bg-indigo-700 transition"
              >
                Khám phá dịch vụ ngay
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {bookings.map((booking) => (
                <OrganizerBookingCard
                  key={booking.id}
                  booking={booking}
                  nowMs={nowMs}
                  isReviewed={reviewedBookingIds.includes(booking.id)}
                  isBusy={actionBookingId === booking.id}
                  formatVND={formatVND}
                  formatBookingTime={formatBookingTime}
                  onPayDeposit={handlePayDeposit}
                  onPayShortfall={handlePayShortfall}
                  onAcceptWork={handleAcceptWork}
                  onOpenDispute={handleOpenDisputeModal}
                  onOpenCompliance={(target, tab) =>
                    setComplianceModal({ isOpen: true, booking: target, tab })
                  }
                  onOpenReview={(target) => {
                    setReviewModalBooking(target);
                    setReviewRating(5);
                    setReviewHoverRating(0);
                    setReviewComment('');
                    setReviewTags(['Đúng giờ', 'Thiết bị chuyên nghiệp']);
                  }}
                  onOpenChat={(target) => {
                    setChatModalService({
                      id: target.serviceId,
                      bookingId: target.id,
                      vendorId: target.vendorId,
                      vendorName: target.vendorName,
                      vendorPhone: target.vendorPhone,
                      vendorEmail: target.vendorEmail,
                      name: target.serviceName,
                    });
                  }}
                  onCancel={handleCancelBooking}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. TAB CONTENT: SAVED SERVICES */}
      {activeTab === 'saved' && (
        <div className="space-y-4">
          {savedServices.length === 0 ? (
            <div className="py-16 text-center rounded-[32px] border border-slate-200/80 bg-white">
              <Bookmark className="mx-auto h-12 w-12 text-slate-300 mb-2" />
              <h3 className="text-base font-bold text-slate-800">Chưa lưu gói dịch vụ nào</h3>
              <p className="text-xs text-slate-500 mt-1">
                Bấm vào biểu tượng bookmark trên thẻ dịch vụ để lưu lại xem sau.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {savedServices.map((service) => (
                <div
                  key={service.id}
                  className="rounded-[32px] border border-slate-200 bg-white overflow-hidden shadow-sm p-4 space-y-3"
                >
                  <img
                    src={service.imageUrl || SERVICE_IMAGE_PLACEHOLDER}
                    alt={service.name}
                    className="h-44 w-full object-cover rounded-2xl"
                  />
                  <h3 className="font-bold text-slate-900 line-clamp-1">{service.name}</h3>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-600">{service.vendorName}</span>
                    <span className="font-black text-indigo-600">{formatVND(service.price)}</span>
                  </div>
                  <button
                    onClick={(e) => openHireModal(service, e)}
                    className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition"
                  >
                    Thuê gói này
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. TAB CONTENT: MY SERVICE REQUESTS (RFP) */}
      {activeTab === 'my_requests' && (
        <div className="space-y-4">
          {myRequests.length === 0 ? (
            <div className="py-16 text-center rounded-[32px] border border-slate-200/80 bg-white space-y-4">
              <div className="mx-auto w-16 h-16 rounded-3xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <FileText className="h-8 w-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-800">Chưa có bài đăng tìm kiếm dịch vụ nào</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Khi không tìm thấy dịch vụ ưng ý trên Chợ, hãy đăng bài mô tả nhu cầu để các Vendor chuyên nghiệp chủ động liên hệ báo giá.
                </p>
              </div>
              <button
                onClick={() => handleOpenCreateRequestModal()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-indigo-600 text-white text-xs font-bold shadow-md hover:bg-indigo-700 transition"
              >
                <Plus className="w-4 h-4" />
                Đăng bài tìm dịch vụ ngay
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {myRequests.map((req) => {
                const catObj = SERVICE_CATEGORIES.find(c => c.id === req.categoryId);
                const isCompleted = req.status === 'COMPLETED' || req.status === 'FULFILLED';
                const isClosed = req.status === 'CLOSED';

                return (
                  <div
                    key={req.id}
                    className={`p-6 rounded-[28px] border bg-white shadow-sm transition hover:border-indigo-200 space-y-4 ${
                      isCompleted ? 'border-emerald-200 bg-emerald-50/20' : isClosed ? 'border-slate-200 opacity-75' : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-400">#{req.id}</span>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {catObj ? catObj.name : req.categoryId}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                            isCompleted ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                            isClosed ? 'bg-slate-100 text-slate-600 border-slate-200' :
                            'bg-amber-50 text-amber-700 border-amber-200'
                          }`}>
                            {isCompleted ? '✓ Đã chốt đối tác (Dừng nhận báo giá)' : isClosed ? 'Đã đóng' : '● Đang nhận báo giá'}
                          </span>
                        </div>
                        <h3 className="text-base sm:text-lg font-bold text-slate-900">{req.title}</h3>
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Ngân sách dự kiến</span>
                        <span className="text-base sm:text-lg font-black text-indigo-600">{formatVND(req.budget)}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 py-3 px-4 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                      <div className="flex items-center gap-2 text-slate-600">
                        <Store className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span className="truncate">Sự kiện: <strong className="text-slate-800">{req.eventName}</strong></span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-600">
                        <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>Ngày tổ chức: <strong className="text-slate-800">{req.eventDate}</strong></span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-600">
                        <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="truncate">Địa điểm: <strong className="text-slate-800">{req.eventLocation}</strong></span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {req.description}
                    </p>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <div className="flex items-center gap-3 text-xs text-slate-400">
                        <span className="flex items-center gap-1 font-semibold text-amber-600">
                          <ShoppingBag className="w-3.5 h-3.5" />
                          {req.proposalsCount || 0} báo giá đã gửi về
                        </span>
                        {req.deadline && (
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            Hạn nhận: {req.deadline}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setViewingRequest(req)}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Xem danh sách báo giá ({req.proposalsCount || 0})
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 6. MODAL: SERVICE DETAIL */}
      {detailService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-3xl rounded-[32px] bg-white p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setDetailService(null)}
              className="absolute right-5 top-5 p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">
                  {detailService.categoryName}
                </span>
                <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Đã duyệt bởi Ban Quản Trị Sàn
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
                {detailService.name}
              </h2>

              <div className="h-60 sm:h-80 w-full rounded-2xl overflow-hidden border border-slate-200">
                <img
                  src={detailService.imageUrl || SERVICE_IMAGE_PLACEHOLDER}
                  alt={detailService.name}
                  className="h-full w-full object-cover"
                />
              </div>

              {/* Vendor Bio & Pricing Card */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <img
                    src={detailService.vendorAvatar}
                    alt={detailService.vendorName}
                    className="h-12 w-12 rounded-full object-cover border border-slate-300"
                  />
                  <div>
                    <div className="flex items-center gap-1.5 font-bold text-slate-900">
                      {detailService.vendorName}
                      <ShieldCheck className="h-4 w-4 text-blue-600" />
                    </div>
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2.5 mt-0.5">
                      <span>Đánh giá: <strong>{detailService.rating} ★</strong></span>
                      <span>&bull;</span>
                      <span>Đã phục vụ: <strong>{detailService.bookingsCount || 0} sự kiện</strong></span>
                      <span>&bull;</span>
                      <span className="inline-flex items-center gap-1 text-indigo-600 font-bold">
                        <Clock className="h-3.5 w-3.5" />
                        {formatVendorSlaBadge(detailService.vendorResponseRate, detailService.vendorAvgResponseMinutes)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <div className="text-xs text-slate-400">Giá niêm yết sàn</div>
                  <div className="text-2xl font-black text-indigo-600">
                    {formatVND(detailService.price)}
                  </div>
                  <div className="text-xs text-slate-500">
                    /{detailService.priceUnit} &bull; Cọc cam kết {detailService.depositRate}%
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Mô tả chi tiết dịch vụ
                </h4>
                <p className="text-sm text-slate-600 leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  {detailService.description}
                </p>
              </div>

              {/* Inclusions */}
              {(() => {
                const validItems = (detailService.includedItems || []).filter(
                  (i) => i !== 'Bàn giao đúng giờ' && i !== 'Hỗ trợ kỹ thuật trực tiếp'
                );
                if (validItems.length === 0) return null;
                return (
                  <div className="space-y-2">
                    <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                      Các hạng mục cam kết bàn giao ({validItems.length})
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {validItems.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-2 text-xs text-slate-700 bg-emerald-50/50 border border-emerald-100 p-2.5 rounded-xl"
                        >
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Cancellation policy */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Chính sách hoàn cọc & hủy lịch
                </h4>
                <p className="text-xs text-slate-600 bg-amber-50/50 border border-amber-200 p-3 rounded-xl">
                  {detailService.cancellationPolicy}
                </p>
              </div>

              {/* Customer Reviews Section */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                    <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                    Đánh giá từ các Nhà tổ chức ({serviceReviews.length})
                  </h4>
                  {serviceReviews.length > 0 && (
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
                      <span>
                        {(serviceReviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) / serviceReviews.length).toFixed(1)}
                      </span>
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      <span className="text-slate-400 font-normal">({serviceReviews.length} lượt đánh giá)</span>
                    </div>
                  )}
                </div>

                {isLoadingReviews ? (
                  <div className="p-4 text-center text-xs text-slate-400">Đang tải đánh giá...</div>
                ) : serviceReviews.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
                    <p className="text-xs text-slate-500 font-medium">
                      Chưa có đánh giá nào cho gói dịch vụ này. Hãy là người đầu tiên trải nghiệm và đánh giá chất lượng!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {serviceReviews.map((rev, idx) => (
                      <div
                        key={rev.id || idx}
                        className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <div className="h-8 w-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-black shadow-sm">
                              {(rev.organizerName || 'O').charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="text-xs font-bold text-slate-900">
                                {rev.organizerName || 'Nhà tổ chức sự kiện'}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {formatBookingTime(rev.createdAt) || 'Vừa xong'}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`h-3.5 w-3.5 ${
                                  s <= (rev.rating || 5)
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-slate-200'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        {rev.tags && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {(Array.isArray(rev.tags) ? rev.tags : rev.tags.split(',')).map((t, tIdx) => {
                              const tagStr = t.trim();
                              if (!tagStr) return null;
                              return (
                                <span
                                  key={tIdx}
                                  className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold"
                                >
                                  ✓ {tagStr}
                                </span>
                              );
                            })}
                          </div>
                        )}

                        {rev.comment && (
                          <p className="text-xs text-slate-600 bg-white p-2.5 rounded-xl border border-slate-100 italic leading-relaxed">
                            "{rev.comment}"
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
                <button
                  onClick={() => setDetailService(null)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-100 transition"
                >
                  Đóng
                </button>
                <button
                  onClick={() => {
                    const s = detailService;
                    setDetailService(null);
                    setChatModalService(s);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-indigo-50 text-indigo-700 text-sm font-bold hover:bg-indigo-100 transition flex items-center gap-1.5"
                >
                  <MessageSquare className="h-4 w-4" />
                  Trao đổi với Vendor
                </button>
                <button
                  onClick={() => {
                    const s = detailService;
                    setDetailService(null);
                    openHireModal(s);
                  }}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-black hover:bg-indigo-700 shadow-lg shadow-indigo-600/20 transition active:scale-95 flex items-center gap-2"
                >
                  <Plus className="h-4 w-4" />
                  Thuê gói dịch vụ này
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. MODAL: HIRE / ADD SERVICE TO ORGANIZER EVENT */}
      {hireModalService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-xl rounded-[32px] bg-white p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => {
                setHireModalService(null);
                setAgreeHandover(false);
              }}
              className="absolute right-5 top-5 p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="space-y-4">
              <div>
                <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">
                  Thủ tục thuê dịch vụ sự kiện
                </span>
                <h3 className="text-xl font-black text-slate-900 mt-1">
                  Đăng ký thuê gói: {hireModalService.name}
                </h3>
                <div className="text-xs text-slate-500 mt-0.5">
                  Nhà cung cấp: <strong>{hireModalService.vendorName}</strong> &bull; Giá: {formatVND(hireModalService.price)}
                </div>
              </div>

              <form onSubmit={handleHireSubmit} className="space-y-4 pt-2">
                {/* Event Selector - Dropdown cuộn các sự kiện hiện có của Nhà tổ chức */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Chọn sự kiện cần cung cấp dịch vụ <span className="text-red-500">*</span>
                    </label>
                    <a
                      href="/organizer/events"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-semibold text-indigo-600 hover:underline flex items-center gap-1"
                    >
                      <Plus className="h-3 w-3" />
                      Tạo sự kiện mới
                    </a>
                  </div>

                  <div className="relative">
                    <select
                      required
                      disabled={availableEvents.length === 0}
                      value={hireForm.eventId || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        const selectedEvt = availableEvents.find((evt) => evt.id === val);
                        const evtDate = selectedEvt?.rawDate || hireForm.executionDate;
                        const evtStart = selectedEvt?.rawStartTime || '08:00';
                        const evtEnd = selectedEvt?.rawEndTime || '17:00';
                        const formatted = formatServiceDate(evtDate, evtStart, evtEnd, false);
                        setHireForm({
                          ...hireForm,
                          eventId: val,
                          executionDate: evtDate,
                          startTime: evtStart,
                          endTime: evtEnd,
                          isAllDay: false,
                          serviceDate: formatted
                        });
                      }}
                      className="w-full p-3 text-sm rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 transition cursor-pointer font-medium text-slate-800 truncate pr-8 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {availableEvents.length === 0 ? (
                        <option value="">Bạn cần tạo sự kiện trước khi thuê dịch vụ</option>
                      ) : (
                        availableEvents.map((evt) => (
                          <option key={evt.id} value={evt.id} className="py-1">
                            {evt.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {availableEvents.length === 0 && (
                    <p className="text-xs font-semibold text-rose-600">
                      Bạn cần tạo sự kiện trước khi thuê dịch vụ
                    </p>
                  )}

                  {/* Selected Event Details Quick Pill */}
                  {(() => {
                    const curEvt = availableEvents.find((evt) => evt.id === hireForm.eventId);
                    return curEvt ? (
                      <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                        <span className="font-semibold text-indigo-700">📍 {curEvt.venue}</span>
                        <span className="text-slate-300">|</span>
                        <span>
                          📅 Sự kiện:{' '}
                          <strong>
                            {curEvt.date}
                            {curEvt.rawStartTime && curEvt.rawEndTime
                              ? ` (${curEvt.rawStartTime} - ${curEvt.rawEndTime})`
                              : curEvt.rawStartTime
                              ? ` (${curEvt.rawStartTime})`
                              : ''}
                          </strong>
                        </span>
                      </div>
                    ) : null;
                  })()}
                </div>

                {/* Service Date & Time Selection */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Ngày & Thời gian yêu cầu thực hiện <span className="text-red-500">*</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs text-indigo-700 font-semibold cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={hireForm.isAllDay}
                        onChange={(e) => handleAllDayToggle(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer h-3.5 w-3.5"
                      />
                      Phục vụ cả ngày
                    </label>
                  </div>

                  {/* 1 Row: Hẹp ô chọn ngày (165px), dồn toàn bộ chiều rộng còn lại cho 2 ô chọn giờ */}
                  <div className="flex flex-col sm:flex-row gap-3 items-start">
                    {/* Chọn Ngày - Thu hẹp bề ngang (165px) vừa vặn */}
                    <div className="w-full sm:w-[165px] shrink-0">
                      <span className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Chọn ngày thực hiện
                      </span>
                      <input
                        type="date"
                        required
                        min={todayStr}
                        value={hireForm.executionDate}
                        onChange={(e) => handleDateChange(e.target.value)}
                        className="w-full p-2.5 text-xs sm:text-sm rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 transition cursor-pointer font-medium"
                      />
                    </div>

                    {/* Chọn Khung giờ - Chiếm toàn bộ không gian còn lại (rộng rãi cho AM/PM) */}
                    <div className="w-full flex-1">
                      <span className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Khung giờ thực hiện
                      </span>
                      {!hireForm.isAllDay ? (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2.5 focus-within:bg-white focus-within:border-indigo-500 transition">
                            <span className="text-xs font-medium text-slate-400 mr-1.5 shrink-0 select-none">
                              Từ
                            </span>
                            <input
                              type="time"
                              required={!hireForm.isAllDay}
                              value={hireForm.startTime}
                              onChange={(e) => handleTimeChange(e.target.value, hireForm.endTime)}
                              className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-800 outline-none cursor-pointer min-w-0 p-0"
                            />
                          </div>

                          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2.5 focus-within:bg-white focus-within:border-indigo-500 transition">
                            <span className="text-xs font-medium text-slate-400 mr-1.5 shrink-0 select-none">
                              Đến
                            </span>
                            <input
                              type="time"
                              required={!hireForm.isAllDay}
                              value={hireForm.endTime}
                              onChange={(e) => handleTimeChange(hireForm.startTime, e.target.value)}
                              className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-800 outline-none cursor-pointer min-w-0 p-0"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center p-2 rounded-2xl bg-indigo-50/70 border border-indigo-100 text-xs font-semibold text-indigo-700 h-[42px]">
                          <Clock className="h-3.5 w-3.5 mr-1.5" />
                          Phục vụ trọn gói cả ngày
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Summary badge */}
                  {(() => {
                    const liveServiceDate = formatServiceDate(
                      hireForm.executionDate,
                      hireForm.startTime,
                      hireForm.endTime,
                      hireForm.isAllDay
                    );
                    if (!liveServiceDate) return null;
                    return (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-950 font-medium">
                        <CalendarCheck className="h-4 w-4 text-indigo-600 shrink-0" />
                        <span>
                          Lịch phục vụ gửi tới Vendor: <strong className="text-indigo-700">{liveServiceDate}</strong>
                        </span>
                      </div>
                    );
                  })()}
                </div>

                {/* Contact phone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Số điện thoại BTC *
                    </label>
                    <input
                      type="text"
                      required
                      value={hireForm.contactPhone}
                      onChange={(e) => setHireForm({ ...hireForm, contactPhone: e.target.value })}
                      className="w-full p-3 text-sm rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Email tiếp nhận báo giá
                    </label>
                    <input
                      type="email"
                      value={hireForm.contactEmail}
                      onChange={(e) => setHireForm({ ...hireForm, contactEmail: e.target.value })}
                      className="w-full p-3 text-sm rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>
                </div>

                {/* Special notes */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Ghi chú yêu cầu đặc biệt cho Vendor
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Mô tả cụ thể yêu cầu setup, kích thước sân khấu, thời gian bàn giao thử âm thanh..."
                    value={hireForm.specialNotes}
                    onChange={(e) => setHireForm({ ...hireForm, specialNotes: e.target.value })}
                    className="w-full p-3 text-sm rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>

                {/* Ràng buộc chuẩn bị trước giờ G & Cam kết bàn giao mặt bằng */}
                <div className="space-y-3 p-4 rounded-[16px] bg-amber-50/60 border border-amber-200/90">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-6 w-6 items-center justify-center rounded-[8px] bg-amber-100 text-amber-600 shrink-0">
                        <Clock className="h-3.5 w-3.5" />
                      </div>
                      <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                        Chuẩn bị trước giờ G & Bàn giao mặt bằng
                      </span>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200/80 shrink-0">
                      Cần: {hireModalService.leadTime || '2 giờ trước sự kiện'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="px-3.5 py-2.5 rounded-[12px] bg-white border border-amber-200/60 shadow-2xs">
                      <span className="text-slate-500 block text-[11px] mb-0.5">Giờ sự kiện bắt đầu</span>
                      <strong className="text-slate-900 font-bold text-[13px]">
                        {hireForm.isAllDay ? '08:00' : (hireForm.startTime || '08:00')}, ngày{' '}
                        {(hireForm.executionDate || todayStr).split('-').reverse().join('/')}
                      </strong>
                    </div>
                    <div className="px-3.5 py-2.5 rounded-[12px] bg-white border border-indigo-200/70 shadow-2xs">
                      <span className="text-slate-500 block text-[11px] mb-0.5">Bàn giao mặt bằng / Setup từ</span>
                      <strong className="text-indigo-600 font-bold text-[13px]">
                        {setupValidation.setupTimeDisplay || 'Đang tính toán...'}
                      </strong>
                    </div>
                  </div>

                  {!setupValidation.isValid && (
                    <div className="p-3 rounded-[12px] bg-rose-50/95 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                      <div className="space-y-0.5 leading-relaxed">
                        <p className="font-bold text-rose-900">Không thể đặt dịch vụ do quá sát giờ:</p>
                        <p>{setupValidation.message}</p>
                      </div>
                    </div>
                  )}

                  <label className={`flex items-start gap-3 p-3.5 rounded-[12px] border transition cursor-pointer select-none ${
                    agreeHandover
                      ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950 shadow-2xs'
                      : 'bg-white border-amber-200/90 text-slate-700 hover:border-amber-300 hover:bg-amber-50/30'
                  }`}>
                    <input
                      type="checkbox"
                      checked={agreeHandover}
                      onChange={(e) => setAgreeHandover(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded-[4px] border-slate-300 accent-indigo-600 cursor-pointer"
                    />
                    <span className="text-xs leading-relaxed">
                      <strong className="text-slate-900">Cam kết bàn giao:</strong> Tôi xác nhận địa điểm tổ chức sẽ được mở cửa và bàn giao mặt bằng hoàn chỉnh từ mốc{' '}
                      <strong className="text-indigo-600 underline decoration-indigo-300 underline-offset-2">
                        {setupValidation.setupTimeDisplay || 'giờ quy định'}
                      </strong>{' '}
                      để Nhà cung cấp (<strong className="text-slate-900">{hireModalService.vendorName}</strong>) có đủ thời gian thi công, chuẩn bị kỹ thuật trước giờ G.
                    </span>
                  </label>
                </div>

                {/* Cost breakdown summary box */}
                <div className="rounded-[14px] bg-indigo-50/70 border border-indigo-100 p-4 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-700">
                    <span>Đơn giá niêm yết:</span>
                    <strong className="text-slate-900">{formatVND(hireModalService.price)}</strong>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Tiền cọc cam kết ({hireModalService.depositRate}%):</span>
                    <strong className="text-indigo-600">
                      {formatVND((hireModalService.price * hireModalService.depositRate) / 100)}
                    </strong>
                  </div>
                  <div className="pt-2 border-t border-indigo-200 text-[11px] text-slate-500 flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Hợp đồng và tiền cọc được Sàn Prestige Planner bảo lãnh an toàn.</span>
                  </div>
                </div>

                {/* Submit button */}
                <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setHireModalService(null);
                      setAgreeHandover(false);
                    }}
                    className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-100 transition"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={
                      availableEvents.length === 0 ||
                      !hireForm.eventId ||
                      !setupValidation.isValid ||
                      !agreeHandover
                    }
                    className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-black hover:bg-indigo-700 shadow-lg shadow-indigo-600/20 transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Xác nhận gửi yêu cầu thuê
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 8. MODAL: DIRECT CONSULTATION / CHAT WITH VENDOR */}
      {chatModalService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-lg rounded-[32px] bg-white p-6 shadow-2xl">
            <button
              onClick={() => setChatModalService(null)}
              className="absolute right-5 top-5 p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-indigo-50 text-indigo-600">
                  <MessageSquare className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Trao đổi với {chatModalService.vendorName}
                  </h3>
                  <div className="text-xs text-slate-500">
                    Về gói: {chatModalService.name}
                  </div>
                </div>
              </div>

              {/* Contact / Escrow Protection Info Card */}
              {chatModalService.vendorPhone || chatModalService.vendorEmail ? (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                  {chatModalService.vendorPhone && (
                    <div className="font-semibold text-slate-700 flex items-center gap-2">
                      <Phone className="h-4 w-4 text-emerald-600" />
                      Hotline / Zalo đối tác: <strong>{chatModalService.vendorPhone}</strong>
                    </div>
                  )}
                  {chatModalService.vendorEmail && (
                    <div className="text-slate-500 flex items-center gap-2">
                      <Mail className="h-4 w-4 text-blue-600" />
                      Email: {chatModalService.vendorEmail}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200/80 text-xs text-slate-700 flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                  <span>
                    Thông tin liên hệ trực tiếp (SĐT / Email) của đối tác được bảo mật và sẽ mở khóa sau khi đơn đặt dịch vụ được xác nhận đặt cọc qua <strong>Quỹ Đảm Bảo (Escrow)</strong>.
                  </span>
                </div>
              )}

              {/* Message Box */}
              <form onSubmit={handleSendChatMessage} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Nội dung tin nhắn / Thắc mắc kịch bản
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Chào đối tác, tôi muốn hỏi thêm về chi phí phụ trội nếu sự kiện kéo dài thêm 2 giờ, hoặc kiểm tra lịch trống vào ngày..."
                    value={chatMessage}
                    onChange={(e) => setChatMessage(e.target.value)}
                    className="w-full p-3 text-sm rounded-none border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      const navState = buildChatNavigationState(chatModalService, chatMessage);
                      if (!navState) {
                        toast.error('Không tìm thấy mã dịch vụ hoặc đơn đặt để mở cuộc trò chuyện.');
                        return;
                      }
                      setChatMessage('');
                      setChatModalService(null);
                      navigate('/organizer/chat', { state: navState });
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                  >
                    <span>Mở trang Chat đầy đủ</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setChatModalService(null)}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-100 transition"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 shadow-md transition"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Gửi tin nhắn trao đổi
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 8. MODAL: ĐÁNH GIÁ DỊCH VỤ VENDOR */}
      {reviewModalBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-lg rounded-[32px] bg-white p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setReviewModalBooking(null)}
              className="absolute right-5 top-5 p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="space-y-5">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-700">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                  Nghiệm thu & Đánh giá dịch vụ
                </div>
                <h2 className="mt-2 text-xl font-black text-slate-900">
                  Đánh giá chất lượng dịch vụ
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Nhận xét của bạn giúp đối tác cải thiện chất lượng và hỗ trợ các Nhà tổ chức khác lựa chọn dịch vụ tốt hơn.
                </p>
              </div>

              {/* Booking Info Box */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-xs text-slate-700">
                <div className="flex items-center justify-between font-bold text-slate-900 text-sm">
                  <span>{reviewModalBooking.serviceName}</span>
                  <span className="font-mono text-xs text-slate-400">{reviewModalBooking.id}</span>
                </div>
                <div><strong>Đối tác Vendor:</strong> {reviewModalBooking.vendorName}</div>
                <div><strong>Sự kiện:</strong> {reviewModalBooking.eventName}</div>
              </div>

              {/* Star Rating Selector */}
              <div className="space-y-2 text-center py-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Mức độ hài lòng của bạn
                </label>
                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const activeStar = reviewHoverRating || reviewRating;
                    const isFilled = star <= activeStar;
                    return (
                      <button
                        key={star}
                        type="button"
                        onMouseEnter={() => setReviewHoverRating(star)}
                        onMouseLeave={() => setReviewHoverRating(0)}
                        onClick={() => setReviewRating(star)}
                        className="p-1 transition-transform hover:scale-125 focus:outline-none cursor-pointer"
                      >
                        <Star
                          className={`h-8 w-8 transition ${
                            isFilled
                              ? 'fill-amber-400 text-amber-400 drop-shadow'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs font-bold text-amber-600">
                  {reviewRating === 5 && 'Xuất sắc & Rất chuyên nghiệp ⭐⭐⭐⭐⭐'}
                  {reviewRating === 4 && 'Dịch vụ tốt, đúng yêu cầu ⭐⭐⭐⭐'}
                  {reviewRating === 3 && 'Hài lòng, tạm ổn ⭐⭐⭐'}
                  {reviewRating === 2 && 'Cần cải thiện chất lượng ⭐⭐'}
                  {reviewRating === 1 && 'Chưa đạt yêu cầu ⭐'}
                </p>
              </div>

              {/* Quick Feedback Tags */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Điểm bạn ấn tượng
                </label>
                <div className="flex flex-wrap gap-2">
                  {['Đúng giờ', 'Thiết bị chuyên nghiệp', 'Nhiệt tình & chu đáo', 'Đúng kịch bản', 'Giá cả hợp lý', 'Hỗ trợ kỹ thuật tốt'].map((tag) => {
                    const isSelected = reviewTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          setReviewTags((prev) =>
                            prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                          );
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer border ${
                          isSelected
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {isSelected ? '✓ ' : '+ '}{tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Comment Box */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Nhận xét chi tiết
                </label>
                <textarea
                  rows={3}
                  placeholder="Chia sẻ trải nghiệm của bạn về sự chuẩn bị, chất lượng trang thiết bị hoặc nhân sự của Vendor..."
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  className="w-full p-3 text-xs sm:text-sm rounded-none border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500 transition"
                />
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReviewModalBooking(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100 transition cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  disabled={isSubmittingReview}
                  onClick={async () => {
                    try {
                      setIsSubmittingReview(true);
                      const reviewPayload = {
                        bookingId: reviewModalBooking.id,
                        serviceId: reviewModalBooking.serviceId,
                        serviceName: reviewModalBooking.serviceName,
                        vendorId: reviewModalBooking.vendorId,
                        vendorName: reviewModalBooking.vendorName,
                        organizerId: user?.id,
                        organizerName: user?.fullName || 'Organizer',
                        rating: reviewRating,
                        tags: reviewTags,
                        comment: reviewComment,
                        createdAt: new Date().toISOString()
                      };

                      await marketplaceService.submitReview(reviewPayload);

                      const nextReviewed = [...reviewedBookingIds, reviewModalBooking.id];
                      setReviewedBookingIds(nextReviewed);

                      // Instantly update services state for immediate visual feedback
                      setServices((prev) =>
                        prev.map((s) => {
                          if (s.id === reviewModalBooking.serviceId) {
                            const newCount = (s.reviewCount || 0) + 1;
                            const newRating = Number((((s.rating || 5) * (s.reviewCount || 0) + reviewRating) / newCount).toFixed(1));
                            return { ...s, reviewCount: newCount, rating: newRating };
                          }
                          return s;
                        })
                      );

                      if (detailService?.id === reviewModalBooking.serviceId) {
                        setServiceReviews((prev) => [reviewPayload, ...prev]);
                      }

                      toast.success(`🎉 Cảm ơn bạn đã gửi đánh giá cho đối tác ${reviewModalBooking.vendorName}!`);
                      setReviewModalBooking(null);
                      await loadData();
                    } catch (err) {
                      toast.error(err?.response?.data?.message || 'Có lỗi khi gửi đánh giá');
                    } finally {
                      setIsSubmittingReview(false);
                    }
                  }}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 shadow-md shadow-amber-500/20 transition cursor-pointer disabled:opacity-50"
                >
                  <Star className="h-4 w-4 fill-white" />
                  Gửi đánh giá
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 9. MODAL: ĐĂNG BÀI TÌM KIẾM DỊCH VỤ (RFP) */}
      {isCreateRequestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-2xl rounded-[32px] bg-white p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setIsCreateRequestModalOpen(false)}
              className="absolute right-5 top-5 p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <form onSubmit={handleCreateServiceRequest} className="space-y-5">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-bold text-indigo-700">
                  <FileText className="h-3.5 w-3.5" />
                  Đăng nhu cầu dịch vụ &bull; Nhận báo giá cạnh tranh
                </div>
                <h2 className="mt-2 text-xl sm:text-2xl font-black text-slate-900">
                  Đăng tin tìm kiếm dịch vụ
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Mô tả chi tiết yêu cầu để các đối tác cung cấp dịch vụ uy tín trên sàn chủ động tư vấn và gửi báo giá phù hợp nhất.
                </p>
              </div>

              {/* Event Link */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Gắn với Sự kiện của bạn <span className="text-rose-500">*</span></label>
                <div className="relative">
                  <select
                    required
                    disabled={organizerEvents.length === 0}
                    value={newRequestForm.eventId}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = organizerEvents.find(ev => ev.id === val);
                      setNewRequestForm(prev => ({
                        ...prev,
                        eventId: val,
                        eventDate: matched?.rawDate || prev.eventDate,
                        eventLocation: matched?.venue || prev.eventLocation,
                      }));
                    }}
                    className="w-full pl-4 pr-10 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold focus:bg-white focus:border-indigo-500 focus:outline-none appearance-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="">-- Chọn sự kiện từ danh sách của bạn --</option>
                    {organizerEvents.map(ev => (
                      <option key={ev.id} value={ev.id}>
                        {ev.name} ({ev.date})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                </div>
                {organizerEvents.length === 0 && (
                  <p className="text-xs font-semibold text-rose-600">
                    Bạn cần tạo sự kiện trước khi thuê dịch vụ
                  </p>
                )}
              </div>

              {/* Request Title */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Tiêu đề nhu cầu tìm kiếm <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: Cần thuê trọn gói âm thanh ánh sáng sân khấu ngoài trời cho 500 khách..."
                  value={newRequestForm.title}
                  onChange={(e) => setNewRequestForm(prev => ({ ...prev, title: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {/* Category & Budget */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Danh mục dịch vụ</label>
                  <div className="relative">
                    <select
                      value={newRequestForm.categoryId}
                      onChange={(e) => setNewRequestForm(prev => ({ ...prev, categoryId: e.target.value }))}
                      className="w-full pl-4 pr-10 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold focus:bg-white focus:border-indigo-500 focus:outline-none appearance-none cursor-pointer"
                    >
                      {SERVICE_CATEGORIES.filter(c => c.id !== 'all').map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Ngân sách dự kiến (VND) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="100000"
                    step="100000"
                    placeholder="VD: 30000000"
                    value={newRequestForm.budget}
                    onChange={(e) => setNewRequestForm(prev => ({ ...prev, budget: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold text-indigo-600 focus:bg-white focus:border-indigo-500 focus:outline-none"
                  />
                  <span className="block text-xs text-slate-500">Từ 100.000đ, mỗi bước 100.000đ.</span>
                  {newRequestForm.budget && (
                    <span className="text-[11px] font-bold text-indigo-600 block px-1">
                      ≈ {formatVND(newRequestForm.budget)}
                    </span>
                  )}
                </div>
              </div>

              {/* Date, Location, Attendees */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Ngày diễn ra</label>
                  <input
                    type="date"
                    value={newRequestForm.eventDate}
                    onChange={(e) => setNewRequestForm(prev => ({ ...prev, eventDate: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Dự kiến khách mời</label>
                  <input
                    type="number"
                    placeholder="VD: 300 khách"
                    value={newRequestForm.attendeeCount}
                    onChange={(e) => setNewRequestForm(prev => ({ ...prev, attendeeCount: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Hạn nhận báo giá</label>
                  <input
                    type="date"
                    value={newRequestForm.deadline}
                    onChange={(e) => setNewRequestForm(prev => ({ ...prev, deadline: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Location */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Địa điểm tổ chức</label>
                <input
                  type="text"
                  placeholder="VD: Sân vận động Thống Nhất, Quận 10, TP. Hồ Chí Minh"
                  value={newRequestForm.eventLocation}
                  onChange={(e) => setNewRequestForm(prev => ({ ...prev, eventLocation: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {/* Detailed Description */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Mô tả chi tiết yêu cầu kỹ thuật & dịch vụ <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Nêu rõ các yêu cầu về loại thiết bị (loa line-array, mixer, micro...), nhân sự hỗ trợ, thời gian setup, kịch bản chương trình..."
                  value={newRequestForm.description}
                  onChange={(e) => setNewRequestForm(prev => ({ ...prev, description: e.target.value }))}
                  className="w-full px-4 py-3 rounded-none border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:border-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsCreateRequestModalOpen(false)}
                  className="px-5 py-2.5 rounded-2xl border border-slate-200 text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-100 transition"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRequest || organizerEvents.length === 0 || !newRequestForm.eventId}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-indigo-200 transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isSubmittingRequest ? 'Đang đăng tin...' : 'Đăng bài tìm kiếm ngay'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 10. MODAL: XEM DANH SÁCH BÁO GIÁ ĐÃ NHẬN */}
      {viewingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-3xl rounded-[32px] bg-white p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto space-y-6">
            <button
              type="button"
              onClick={() => setViewingRequest(null)}
              className="absolute right-5 top-5 p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Request Summary Card */}
            <div className="p-5 rounded-2xl bg-indigo-50/70 border border-indigo-100 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-indigo-400">#{viewingRequest.id}</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-white text-indigo-700 border border-indigo-200">
                  {SERVICE_CATEGORIES.find(c => c.id === viewingRequest.categoryId)?.name || viewingRequest.categoryId}
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  Sự kiện: <strong className="text-slate-800">{viewingRequest.eventName}</strong>
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 leading-snug">
                {viewingRequest.title}
              </h2>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                <span>Ngân sách dự kiến: <strong className="text-indigo-600 text-sm font-black">{formatVND(viewingRequest.budget)}</strong></span>
                <span>Ngày: <strong>{viewingRequest.eventDate}</strong></span>
                <span>Địa điểm: <strong>{viewingRequest.eventLocation}</strong></span>
              </div>
            </div>

            {/* List of Proposals */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Báo giá đề xuất từ các Nhà cung cấp ({requestProposals.length})
                </h3>
                <span className="text-xs text-slate-400">
                  So sánh phương án và chọn đối tác phù hợp nhất
                </span>
              </div>

              {requestProposals.length === 0 ? (
                <div className="p-10 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 space-y-2">
                  <ShoppingBag className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="text-sm font-bold text-slate-700">Chưa có báo giá nào được gửi về</p>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Các Nhà cung cấp đang xem xét nhu cầu của bạn. Bạn sẽ nhận được thông báo ngay khi có báo giá đầu tiên!
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {requestProposals.map((prop) => {
                    const isAccepted = prop.status === 'ACCEPTED';
                    const isRejected = prop.status === 'REJECTED';
                    const isRequestClosed = ['COMPLETED', 'FULFILLED', 'CLOSED'].includes(viewingRequest.status);
                    const canDecide = !isRequestClosed && (!prop.status || prop.status === 'PENDING');

                    return (
                      <div
                        key={prop.id}
                        className={`p-5 rounded-2xl border bg-white shadow-sm transition space-y-4 ${
                          isAccepted
                            ? 'border-emerald-300 ring-2 ring-emerald-500/20 bg-emerald-50/20'
                            : isRejected
                            ? 'border-slate-200 bg-slate-50/60 opacity-75'
                            : 'border-slate-200 hover:border-indigo-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={prop.vendorAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                              alt={prop.vendorName}
                              className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-bold text-slate-900 text-sm sm:text-base">{prop.vendorName}</h4>
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-xs font-black border border-amber-200">
                                  <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                  {prop.vendorRating || 5.0}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">
                                Liên hệ: {prop.vendorPhone || 'Bảo mật qua sàn'} &bull; Gửi lúc: {new Date(prop.createdAt).toLocaleDateString('vi-VN')}
                              </p>
                            </div>
                          </div>

                          <div className="text-left sm:text-right shrink-0">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Giá chào thầu</span>
                            <span className="text-lg font-black text-indigo-600">{formatVND(prop.proposedPrice)}</span>
                            <span className="text-[11px] text-slate-400 block">Cọc sàn 30%: {formatVND(prop.depositAmount)}</span>
                          </div>
                        </div>

                        {/* Proposal Scope */}
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700 leading-relaxed">
                          <strong className="block text-slate-900 font-bold mb-1">Phương án & Giải pháp đề xuất:</strong>
                          <p className="whitespace-pre-line">{prop.scopeOfWork}</p>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => handleChatWithVendorFromProposal(prop, viewingRequest)}
                            className="px-4 py-2 rounded-xl border border-indigo-200 bg-indigo-50/50 hover:bg-indigo-100/70 text-indigo-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Nhắn tin thương lượng
                          </button>

                          {canDecide ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRejectProposal(viewingRequest, prop)}
                                className="px-4 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-600 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                Không chấp nhận
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAcceptProposal(viewingRequest, prop)}
                                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm shadow-emerald-200 active:scale-95 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Chấp thuận báo giá & Đặt dịch vụ
                              </button>
                            </>
                          ) : isAccepted ? (
                            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold">
                              <Check className="w-3.5 h-3.5" />
                              Đã chọn báo giá này (Đã dừng nhận báo giá)
                            </span>
                          ) : isRejected ? (
                            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold">
                              <X className="w-3.5 h-3.5" />
                              Không chấp nhận
                            </span>
                          ) : null}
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
      <BookingDisputeModal
        booking={disputeModalBooking}
        reason={disputeReason}
        onReasonChange={setDisputeReason}
        isSubmitting={isSubmittingDispute}
        onClose={() => {
          if (!isSubmittingDispute) {
            setDisputeModalBooking(null);
            setDisputeReason('');
          }
        }}
        onSubmit={handleSubmitDispute}
      />

      <BookingComplianceModal
        isOpen={complianceModal.isOpen}
        initialTab={complianceModal.tab}
        booking={complianceModal.booking}
        role="ORGANIZER"
        currentUserName={user?.fullName || user?.name || ''}
        onClose={() => setComplianceModal({ isOpen: false, booking: null, tab: 'survey' })}
        onUpdated={refreshBookings}
      />

      <ConfirmActionModal
        isOpen={Boolean(confirmModal)}
        onClose={() => !confirmLoading && setConfirmModal(null)}
        onConfirm={confirmModal?.onConfirm}
        actionType={confirmModal?.actionType || 'warning'}
        badgeText={confirmModal?.badgeText}
        title={confirmModal?.title}
        message={confirmModal?.message}
        description={confirmModal?.description}
        confirmText={confirmModal?.confirmText}
        isLoading={confirmLoading}
      />
    </div>
  );
};

export default OrganizerServicesPage;
