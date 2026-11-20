import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Calendar,
  Store,
  MessageSquare,
  Users,
  CalendarCheck,
  Milestone,
  BarChart3,
  Wallet,
  HelpCircle,
  BriefcaseBusiness,
  ShoppingBag,
  Search,
  Smile,
  Send,
  Tag,
  Check,
  CheckCheck,
  CheckCircle2,
  X,
  ArrowLeft,
  Clock,
  PanelRight,
  RotateCw,
  Pin,
  ShieldAlert,
  ShieldCheck,
  Bell,
  BellOff,
  AlertCircle,
  Lock,
  Ticket,
  QrCode,
  Star,
  Heart,
  Paperclip,
  FileText,
  Download,
  Flag,
  Ban,
  Zap,
  Moon,
  Plus,
  Pencil,
  Trash2,
  Sparkles,
  User,
  SlidersHorizontal,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/stores/useAuth';
import logoIcon from '@/assets/logo-icon.png';
import OrganizerHeader from '@/components/layouts/organizer/OrganizerHeader';
import VendorHeader from '@/components/layouts/vendor/VendorHeader';
import AttendeeHeader from '@/components/layouts/attendee/AttendeeHeader';
import { AiChatTabEntry } from '@/components/ai/AiChatTabEntry.jsx';
import { AiConversationPanel } from '@/components/ai/AiConversationPanel.jsx';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import {
  chatService,
  createClientMessageId,
  mapConversation,
  mapMessage,
  mergeMessagesBySeq,
  formatChatTime,
  formatLastSeen,
  formatVendorSlaBadge,
  computeEffectiveConversationSla,
  HANDLING_STATUS_LABELS,
  TOPIC_LABELS,
  MAX_ATTACHMENT_SIZE_BYTES,
  ALLOWED_ATTACHMENT_ACCEPT,
  formatFileSize,
} from '@/services/core/chatService';
import { chatSocket } from '@/services/core/chatSocket';
import { retryChatOperation, unreadCountAfterRead } from '@/services/core/chatRecovery';
import {
  normalizeQuickRepliesPayload,
  normalizeSeededQuickReplies,
  normalizeSingleQuickReply,
  normalizeAutoAwaySettings,
  autoAwaySettingsToForm,
  isAutoAwayCurrentlyActive,
} from '@/services/core/chatProductivity';
import {
  isAiConversation,
  filterHumanConversations,
  applyConversationUpdatedToList,
  applyMessageNewUnknownConversation,
  mergeHumanConversationState,
  skipFetchForAiConversation,
} from './chatPageListGuards.js';

const QUICK_EMOJIS = ['😊', '👍', '❤️', '🔥', '🎉', '🚀', '⭐', '🤝', '📋', '👌'];

const REPORT_REASON_PRESETS = [
  'Chia sẻ SĐT / Zalo / Chuyển khoản ngoài sàn trái quy định',
  'Ngôn từ quấy rối hoặc thiếu tôn trọng',
  'Dấu hiệu lừa đảo hoặc thông tin sai sự thật',
  'Spam tin nhắn quảng cáo liên tục',
];

const ERROR_CODE_MESSAGES = {
  CONVERSATION_ARCHIVED: 'Hội thoại này đã được lưu trữ (chỉ đọc), không thể gửi tin nhắn mới.',
  CONVERSATION_CLOSED: 'Hội thoại đã đóng quá thời hạn mở lại.',
  EVENT_AWAITING_ATTENDEE_MESSAGE: 'Ban Tổ Chức chỉ có thể phản hồi sau khi Khách tham gia gửi câu hỏi.',
  ATTENDEE_MESSAGE_REQUIRED: 'Ban Tổ Chức chỉ có thể phản hồi sau khi Khách tham gia gửi câu hỏi.',
  PRE_SALE_MESSAGE_LIMIT: 'Bạn đã gửi tối đa 3 câu hỏi liên tiếp. Vui lòng chờ Ban Tổ Chức phản hồi.',
  PRE_SALE_DAILY_LIMIT: 'Bạn đã đạt giới hạn mở 5 cuộc hội thoại sự kiện mới trong ngày hôm nay.',
  EVENT_UNAVAILABLE_FOR_CHAT: 'Sự kiện hiện chưa mở hoặc không khả dụng để trò chuyện.',
  RATE_LIMITED: 'Bạn thao tác quá nhanh, vui lòng đợi vài giây rồi thử lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác trong cuộc trò chuyện này.',
  USER_BLOCKED: 'Không thể gửi tin nhắn vì một trong hai bên đã chặn liên lạc.',
  FILE_TOO_LARGE: 'Tệp đính kèm vượt quá dung lượng tối đa 10 MB.',
  UNSUPPORTED_FILE_TYPE: 'Định dạng tệp không được hỗ trợ (chỉ hỗ trợ Ảnh, PDF, Word, Excel, TXT).',
  ATTACHMENT_NOT_UPLOADED: 'Tệp chưa được tải lên kho lưu trữ thành công. Vui lòng thử lại.',
  INVALID_ATTACHMENT_SIZE: 'Tệp tải lên bị rỗng (0 byte) hoặc không hợp lệ.',
  ATTACHMENT_SIZE_MISMATCH: 'Kích thước tệp tải lên không khớp với thông tin đã đăng ký.',
  ATTACHMENT_MIME_MISMATCH: 'Định dạng thực tế của tệp tải lên không khớp với định dạng đã đăng ký.',
  ALREADY_REPORTED: 'Bạn đã gửi báo cáo cho tin nhắn này trước đó.',
  INVALID_SHORTCUT: 'Phím tắt phải từ 2–32 ký tự và chỉ gồm chữ thường, số, gạch ngang (-) hoặc gạch dưới (_).',
  SHORTCUT_ALREADY_EXISTS: 'Phím tắt này đã tồn tại trong danh sách mẫu trả lời nhanh của bạn.',
  QUICK_REPLY_LIMIT_REACHED: 'Bạn đã đạt giới hạn tối đa 50 mẫu trả lời nhanh.',
  QUICK_REPLY_NOT_FOUND: 'Không tìm thấy mẫu trả lời nhanh này.',
  CONTACT_INFO_NOT_ALLOWED:
    'Tin nhắn tự động không được chứa SĐT, Email, Zalo hoặc liên kết ngoài sàn theo chính sách bảo vệ giao dịch.',
  INVALID_SCHEDULE_WINDOW: 'Giờ bắt đầu và giờ kết thúc lịch nghỉ không được trùng nhau.',
  INVALID_TIME_FORMAT: 'Định dạng giờ không hợp lệ (chuẩn HH:MM 24 giờ).',
  INVALID_TIMEZONE: 'Múi giờ không hợp lệ.',
};

const getReadableChatError = (err, fallback = 'Không thể thực hiện thao tác. Vui lòng thử lại.') => {
  const code = err?.apiError?.code || err?.response?.data?.code;
  if (code && ERROR_CODE_MESSAGES[code]) return ERROR_CODE_MESSAGES[code];
  return err?.apiError?.message || err?.response?.data?.message || fallback;
};

const ChatPage = ({ role: propRole }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const currentRole = useMemo(() => {
    if (propRole) return propRole.toUpperCase();
    if (location.pathname.startsWith('/vendor')) return 'VENDOR';
    if (location.pathname.startsWith('/organizer')) return 'ORGANIZER';
    if (location.pathname.startsWith('/attendee')) return 'ATTENDEE';
    return user?.role || 'ORGANIZER';
  }, [propRole, location.pathname, user?.role]);

  // 'Prestige Planner AI' entry: ATTENDEE/ORGANIZER only, and only when both the build flag and the aiChat
  // capability are on (absent, not locked, otherwise). AI conversations never enter the human list or quotas.
  const aiCapabilities = useAiCapabilities();
  const showAiEntry =
    (currentRole === 'ATTENDEE' || currentRole === 'ORGANIZER') &&
    isAiBuildEnabled(import.meta.env) &&
    aiCapabilities.states?.aiChat?.enabled === true;
  const aiDeepLink = new URLSearchParams(location.search).get('ai') === '1' || location.state?.openAi === true;
  const [aiChoice, setAiChoice] = useState({ key: location.key, open: aiDeepLink });
  const aiOpen = showAiEntry && (aiChoice.key === location.key ? aiChoice.open : aiDeepLink);

  const navMenuItems = useMemo(() => {
    if (currentRole === 'VENDOR') {
      return [
        { id: 'dashboard', label: 'Tổng quan', path: '/vendor/dashboard', icon: LayoutDashboard },
        { id: 'services', label: 'Dịch vụ', path: '/vendor/services', icon: BriefcaseBusiness },
        { id: 'orders', label: 'Đơn hàng', path: '/vendor/orders', icon: ShoppingBag },
        { id: 'chat', label: 'Tin nhắn', path: '/vendor/chat', icon: MessageSquare },
        { id: 'reports', label: 'Báo cáo', path: '/vendor/reports', icon: BarChart3 },
        { id: 'help', label: 'Hỗ trợ', path: '/vendor/help', icon: HelpCircle },
      ];
    }
    if (currentRole === 'ATTENDEE') {
      return [
        { id: 'dashboard', label: 'Tổng quan', path: '/attendee/dashboard', icon: LayoutDashboard },
        { id: 'events', label: 'Sự kiện của tôi', path: '/attendee/events', icon: Calendar },
        { id: 'explore', label: 'Khám phá', path: '/attendee/explore', icon: Store },
        { id: 'tickets', label: 'Vé của tôi', path: '/attendee/tickets', icon: Ticket },
        { id: 'chat', label: 'Tin nhắn', path: '/attendee/chat', icon: MessageSquare },
        { id: 'qr', label: 'Check-in QR', path: '/attendee/qr', icon: QrCode },
        { id: 'reviews', label: 'Đánh giá', path: '/attendee/reviews', icon: Star },
        { id: 'favorites', label: 'Yêu thích', path: '/attendee/favorites', icon: Heart },
        { id: 'help', label: 'Hỗ trợ', path: '/attendee/help', icon: HelpCircle },
      ];
    }
    return [
      { id: 'dashboard', label: 'Tổng quan', path: '/organizer/dashboard', icon: LayoutDashboard },
      { id: 'events', label: 'Sự kiện', path: '/organizer/events', icon: Calendar },
      { id: 'services', label: 'Chợ dịch vụ', path: '/organizer/services', icon: Store },
      { id: 'chat', label: 'Tin nhắn', path: '/organizer/chat', icon: MessageSquare },
      { id: 'attendees', label: 'Khách mời', path: '/organizer/attendees', icon: Users },
      { id: 'timeline', label: 'Dòng thời gian', path: '/organizer/schedule', icon: Milestone },
      { id: 'schedule', label: 'Lịch trình', path: '/organizer/timeline', icon: CalendarCheck },
      { id: 'reports', label: 'Báo cáo', path: '/organizer/reports', icon: BarChart3 },
      { id: 'finance', label: 'Tài chính', path: '/organizer/finance', icon: Wallet },
      { id: 'help', label: 'Hỗ trợ', path: '/organizer/help', icon: HelpCircle },
    ];
  }, [currentRole]);

  // Conversations state
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState(null);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMoreConversations, setHasMoreConversations] = useState(false);
  const [isLoadingMoreConversations, setIsLoadingMoreConversations] = useState(false);

  // Messages loading state
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isLoadingOlderMessages, setIsLoadingOlderMessages] = useState(false);
  const [maskedWarningBanner, setMaskedWarningBanner] = useState(false);

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [recentFilter, setRecentFilter] = useState('all'); // 'all' | 'unread' | 'pinned' | 'open' | 'pre_sale' | 'ticket_holder'
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  const [unreadConversationCount, setUnreadConversationCount] = useState(0);
  const [roleTargetTab, setRoleTargetTab] = useState('all'); // 'all' | 'attendee' | 'vendor'
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [onlyPinned, setOnlyPinned] = useState(false);
  const [subFilterChip, setSubFilterChip] = useState(null); // null | 'open' | 'pre_sale' | 'ticket_holder' | 'inquiry' | 'booked'
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const toolsMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target)) {
        setShowToolsMenu(false);
      }
    };
    if (showToolsMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showToolsMenu]);

  const isAttendeeConv = useCallback((c) => {
    return c?.partnerRoleCode === 'ATTENDEE' || c?.contextType === 'EVENT';
  }, []);

  const isVendorConv = useCallback((c) => {
    return c?.partnerRoleCode === 'VENDOR' || c?.contextType === 'SERVICE' || c?.contextType === 'BOOKING';
  }, []);

  const attendeeUnreadCount = useMemo(() => {
    return conversations.filter((c) => isAttendeeConv(c) && c.unreadCount > 0).length;
  }, [conversations, isAttendeeConv]);

  const vendorUnreadCount = useMemo(() => {
    return conversations.filter((c) => isVendorConv(c) && c.unreadCount > 0).length;
  }, [conversations, isVendorConv]);

  const totalUnreadInSegment = useMemo(() => {
    if (roleTargetTab === 'attendee') return attendeeUnreadCount;
    if (roleTargetTab === 'vendor') return vendorUnreadCount;
    return unreadConversationCount;
  }, [roleTargetTab, attendeeUnreadCount, vendorUnreadCount, unreadConversationCount]);

  const handleSelectRoleTarget = useCallback((tab) => {
    setRoleTargetTab(tab);
    setSubFilterChip(null);
  }, []);

  // Composer & UI state
  const [inputMessage, setInputMessage] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isDetailSidebarOpen, setIsDetailSidebarOpen] = useState(false);
  const [typingByConv, setTypingByConv] = useState({});
  const [isUpdatingHandlingStatus, setIsUpdatingHandlingStatus] = useState(false);
  const [vendorSlaByVendorId, setVendorSlaByVendorId] = useState({});
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [reportModalMessage, setReportModalMessage] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [isUpdatingBlock, setIsUpdatingBlock] = useState(false);

  // Quick Replies & Auto-away productivity state (for VENDOR & ORGANIZER)
  const isProductiveRole = currentRole === 'VENDOR' || currentRole === 'ORGANIZER';
  const [quickReplies, setQuickReplies] = useState([]);
  const [suggestedDefaults, setSuggestedDefaults] = useState([]);
  const [isLoadingQuickReplies, setIsLoadingQuickReplies] = useState(false);
  const [showQuickReplyPopover, setShowQuickReplyPopover] = useState(false);
  const [dismissedSlashPrefix, setDismissedSlashPrefix] = useState(null);
  const [quickReplyHighlightIdx, setQuickReplyHighlightIdx] = useState(0);
  const [isQuickReplyModalOpen, setIsQuickReplyModalOpen] = useState(false);
  const [editingQuickReply, setEditingQuickReply] = useState(null);
  const [qrForm, setQrForm] = useState({ shortcut: '', title: '', body: '' });
  const [isSavingQuickReply, setIsSavingQuickReply] = useState(false);
  const [isSeedingQuickReplies, setIsSeedingQuickReplies] = useState(false);

  const [autoAwaySettings, setAutoAwaySettings] = useState(null);
  const [isAutoAwayModalOpen, setIsAutoAwayModalOpen] = useState(false);
  const [awayForm, setAwayForm] = useState({
    enabled: false,
    scheduleEnabled: false,
    startTime: '22:00',
    endTime: '07:30',
    timezone: 'Asia/Ho_Chi_Minh',
    messageBody: '',
  });
  const [isSavingAutoAway, setIsSavingAutoAway] = useState(false);

  const fileInputRef = useRef(null);
  const composerInputRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const handledContextRef = useRef(false);
  const pendingConversationIdRef = useRef(null);
  const skipAutoScrollRef = useRef(false);
  const listRequestRef = useRef(0);
  const conversationsRef = useRef([]);
  // AI_CHAT ids seen on this page: their message:new frames never fetch a human conversation detail.
  const knownAiConversationIdsRef = useRef(new Set());
  const activeConvIdRef = useRef(null);
  const recentFilterRef = useRef(recentFilter);
  const messageLoadRequestRef = useRef(new Map());
  const syncingConvsRef = useRef(new Set());
  const pendingSyncFromSeqRef = useRef(new Map());
  const markingReadSeqRef = useRef(new Map());
  const typingTimeoutMapRef = useRef(new Map());
  const lastTypingEmitRef = useRef({ convId: null, time: 0, isTyping: false });
  const stopTypingTimeoutRef = useRef(null);
  const recoveryControllerRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    recoveryControllerRef.current = controller;
    return () => controller.abort();
  }, [user?.id]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    recentFilterRef.current = recentFilter;
  }, [recentFilter]);

  const refreshTotalUnreadCount = useCallback(async () => {
    if (!user?.id) return;
    try {
      const summary = await chatService.getUnreadSummary();
      setTotalUnreadCount(summary.unreadCount);
      setUnreadConversationCount(summary.unreadConversationCount);
    } catch {
      // Ignore if chat service is temporarily unreachable
    }
  }, [user?.id]);

  useEffect(() => {
    const initialTimer = setTimeout(refreshTotalUnreadCount, 0);
    window.addEventListener('chat:unread-updated', refreshTotalUnreadCount);
    return () => {
      clearTimeout(initialTimer);
      window.removeEventListener('chat:unread-updated', refreshTotalUnreadCount);
    };
  }, [refreshTotalUnreadCount]);

  // Load Quick Replies & Auto-away settings for VENDOR & ORGANIZER
  const loadProductivityData = useCallback(async () => {
    if (!isProductiveRole || !user?.id) return;
    setIsLoadingQuickReplies(true);
    try {
      const [qrRes, awayRes] = await Promise.all([
        chatService.getQuickReplies().catch(() => ({ quickReplies: [], suggestedDefaults: [] })),
        chatService.getAutoAwaySettings().catch(() => null),
      ]);
      const normalizedQr = normalizeQuickRepliesPayload(qrRes);
      setQuickReplies(normalizedQr.quickReplies);
      setSuggestedDefaults(normalizedQr.suggestedDefaults);

      const normalizedAway = normalizeAutoAwaySettings(awayRes);
      if (normalizedAway) {
        setAutoAwaySettings(normalizedAway);
        setAwayForm(autoAwaySettingsToForm(normalizedAway));
      }
    } finally {
      setIsLoadingQuickReplies(false);
    }
  }, [isProductiveRole, user?.id]);

  useEffect(() => {
    loadProductivityData();
  }, [loadProductivityData]);

  const slashToken = useMemo(() => {
    if (!isProductiveRole) return null;
    if (!inputMessage.startsWith('/')) return null;
    const firstLine = inputMessage.split('\n')[0];
    if (firstLine.includes(' ')) return null;
    return firstLine.slice(1).trim().toLowerCase();
  }, [isProductiveRole, inputMessage]);

  const isQuickReplyPopoverVisible = useMemo(() => {
    if (!isProductiveRole) return false;
    if (showQuickReplyPopover) return true;
    if (slashToken !== null && dismissedSlashPrefix !== inputMessage) {
      return true;
    }
    return false;
  }, [isProductiveRole, showQuickReplyPopover, slashToken, dismissedSlashPrefix, inputMessage]);

  const filteredQuickReplies = useMemo(() => {
    if (!isProductiveRole) return [];
    const q = (slashToken ?? '').toLowerCase();
    if (!q) return quickReplies;
    return quickReplies.filter(
      (item) =>
        (item.shortcut || '').toLowerCase().includes(q) ||
        (item.title || '').toLowerCase().includes(q) ||
        (item.body || '').toLowerCase().includes(q)
    );
  }, [isProductiveRole, quickReplies, slashToken]);

  const handleSelectQuickReply = (reply) => {
    if (!reply?.body) return;
    handleComposerChange(reply.body);
    setShowQuickReplyPopover(false);
    setDismissedSlashPrefix(null);
    setQuickReplyHighlightIdx(0);
    setTimeout(() => {
      composerInputRef.current?.focus();
    }, 0);
  };

  const handleSeedDefaultQuickReplies = async () => {
    if (isSeedingQuickReplies) return;
    setIsSeedingQuickReplies(true);
    const prevCount = quickReplies.length;
    try {
      const res = await chatService.seedDefaultQuickReplies();
      const nextList = normalizeSeededQuickReplies(res);
      setQuickReplies(nextList);
      const addedCount = Math.max(0, nextList.length - prevCount);
      if (addedCount > 0) {
        toast.success(`Đã nạp ${addedCount} mẫu trả lời gợi ý.`);
      } else if (nextList.length > 0) {
        toast('Các mẫu trả lời gợi ý đã có sẵn trong danh sách.');
      }
    } catch (err) {
      toast.error(getReadableChatError(err, 'Không thể nạp bộ mẫu gợi ý.'));
    } finally {
      setIsSeedingQuickReplies(false);
    }
  };

  const handleOpenCreateQuickReply = () => {
    setEditingQuickReply(null);
    setQrForm({ shortcut: '', title: '', body: '' });
    setIsQuickReplyModalOpen(true);
  };

  const handleOpenEditQuickReply = (item) => {
    setEditingQuickReply(item);
    setQrForm({
      shortcut: item.shortcut || '',
      title: item.title || '',
      body: item.body || '',
    });
  };

  const handleSaveQuickReply = async (e) => {
    e.preventDefault();
    if (isSavingQuickReply) return;
    const cleanShortcut = qrForm.shortcut.trim().replace(/^\/+/, '').toLowerCase();
    const cleanTitle = qrForm.title.trim();
    const cleanBody = qrForm.body.trim();
    if (!cleanShortcut || !cleanTitle || !cleanBody) {
      toast.error('Vui lòng nhập đầy đủ phím tắt, tiêu đề và nội dung mẫu.');
      return;
    }

    setIsSavingQuickReply(true);
    try {
      if (editingQuickReply?.id) {
        const res = await chatService.updateQuickReply(editingQuickReply.id, {
          shortcut: cleanShortcut,
          title: cleanTitle,
          body: cleanBody,
          sortOrder: editingQuickReply.sort_order ?? 0,
        });
        const updatedItem = normalizeSingleQuickReply(res);
        if (updatedItem) {
          setQuickReplies((prev) =>
            prev.map((it) => (it.id === editingQuickReply.id ? updatedItem : it))
          );
        }
        toast.success('Đã cập nhật mẫu trả lời nhanh.');
      } else {
        const res = await chatService.createQuickReply({
          shortcut: cleanShortcut,
          title: cleanTitle,
          body: cleanBody,
          sortOrder: quickReplies.length,
        });
        const createdItem = normalizeSingleQuickReply(res);
        if (createdItem) {
          setQuickReplies((prev) => [...prev, createdItem]);
        }
        toast.success('Đã thêm mẫu trả lời nhanh mới.');
      }
      setEditingQuickReply(null);
      setQrForm({ shortcut: '', title: '', body: '' });
    } catch (err) {
      toast.error(getReadableChatError(err, 'Lưu mẫu trả lời nhanh thất bại.'));
    } finally {
      setIsSavingQuickReply(false);
    }
  };

  const handleDeleteQuickReply = async (replyId) => {
    if (!replyId) return;
    try {
      await chatService.deleteQuickReply(replyId);
      setQuickReplies((prev) => prev.filter((it) => it.id !== replyId));
      if (editingQuickReply?.id === replyId) {
        setEditingQuickReply(null);
        setQrForm({ shortcut: '', title: '', body: '' });
      }
      toast.success('Đã xóa mẫu trả lời nhanh.');
    } catch (err) {
      toast.error(getReadableChatError(err, 'Không thể xóa mẫu trả lời nhanh.'));
    }
  };

  const handleOpenAutoAwayModal = () => {
    if (autoAwaySettings) {
      setAwayForm(autoAwaySettingsToForm(autoAwaySettings));
    }
    setIsAutoAwayModalOpen(true);
  };

  const handleSaveAutoAway = async (e) => {
    e.preventDefault();
    if (isSavingAutoAway) return;
    setIsSavingAutoAway(true);
    try {
      const res = await chatService.updateAutoAwaySettings({
        enabled: Boolean(awayForm.enabled),
        scheduleEnabled: Boolean(awayForm.scheduleEnabled),
        startTime: awayForm.startTime,
        endTime: awayForm.endTime,
        timezone: awayForm.timezone || 'Asia/Ho_Chi_Minh',
        messageBody: awayForm.messageBody,
      });
      const savedSettings = normalizeAutoAwaySettings(res);
      if (savedSettings) {
        setAutoAwaySettings(savedSettings);
        setAwayForm(autoAwaySettingsToForm(savedSettings));
      }
      setIsAutoAwayModalOpen(false);
      toast.success('Đã lưu cấu hình tin nhắn tự động khi vắng mặt.');
    } catch (err) {
      toast.error(getReadableChatError(err, 'Không thể lưu cấu hình tin nhắn vắng mặt.'));
    } finally {
      setIsSavingAutoAway(false);
    }
  };

  const getContiguousDisplayedSeq = useCallback((conv) => {
    if (!conv?.messagesLoaded) return 0;
    let highestContiguous = 0;
    for (const m of conv.messages || []) {
      if (!Number.isFinite(m?.seq)) continue;
      if (highestContiguous === 0) {
        if (!conv.hasMoreOlder && m.seq > 1) {
          return 0;
        }
        highestContiguous = m.seq;
      } else if (m.seq === highestContiguous + 1) {
        highestContiguous = m.seq;
      } else if (m.seq > highestContiguous + 1) {
        break;
      }
    }
    return highestContiguous;
  }, []);

  const computeUnreadCountAfterRead = unreadCountAfterRead;

  const mapConversationWithPresence = useCallback(
    (rawConv, existing = null) => {
      if (!rawConv || rawConv.type === 'AI_CHAT') return null;
      const mapped = mapConversation(rawConv, user?.id, currentRole, existing);
      if (!mapped || mapped.type === 'AI_CHAT') return null;
      const cachedPresence = chatSocket.getPresence(mapped.partnerId);
      if (cachedPresence) {
        return {
          ...mapped,
          partnerOnline: Boolean(cachedPresence.online),
          partnerLastSeenAt: cachedPresence.lastSeenAt || mapped.partnerLastSeenAt || null,
        };
      }
      return mapped;
    },
    [user?.id, currentRole]
  );

  const setConversationTyping = useCallback((convId, isTyping) => {
    if (!convId) return;
    const existingTimer = typingTimeoutMapRef.current.get(convId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      typingTimeoutMapRef.current.delete(convId);
    }

    setTypingByConv((prev) => {
      if (Boolean(prev[convId]) === Boolean(isTyping)) return prev;
      return { ...prev, [convId]: Boolean(isTyping) };
    });

    if (isTyping) {
      const timer = setTimeout(() => {
        typingTimeoutMapRef.current.delete(convId);
        setTypingByConv((prev) => (prev[convId] ? { ...prev, [convId]: false } : prev));
      }, 5000);
      typingTimeoutMapRef.current.set(convId, timer);
    }
  }, []);

  const stopOutgoingTyping = useCallback((convId) => {
    if (stopTypingTimeoutRef.current) {
      clearTimeout(stopTypingTimeoutRef.current);
      stopTypingTimeoutRef.current = null;
    }
    const targetId = convId || lastTypingEmitRef.current.convId;
    if (targetId && lastTypingEmitRef.current.isTyping && lastTypingEmitRef.current.convId === targetId) {
      chatSocket.emitTyping(targetId, false);
    }
    lastTypingEmitRef.current = { convId: null, time: 0, isTyping: false };
  }, []);

  useEffect(() => {
    const timeoutMap = typingTimeoutMapRef.current;
    return () => {
      for (const timer of timeoutMap.values()) {
        clearTimeout(timer);
      }
      timeoutMap.clear();
      if (stopTypingTimeoutRef.current) {
        clearTimeout(stopTypingTimeoutRef.current);
      }
    };
  }, []);

  // Upsert a single backend conversation row into state
  const upsertConversationState = useCallback(
    (rawConv) => {
      if (!rawConv?.id || isAiConversation(rawConv)) return;
      setConversations((prev) => mergeHumanConversationState(prev, rawConv, mapConversationWithPresence));
    },
    [mapConversationWithPresence]
  );

  // Load conversations from Backend REST API
  const loadConversations = useCallback(async () => {
    if (!user?.id) return;
    const requestId = ++listRequestRef.current;
    setIsLoadingList(true);
    setIsLoadingMoreConversations(false);
    setListError(null);

    try {
      let targetConversationId = location.state?.conversationId || pendingConversationIdRef.current;

      // Handle context opening (from OrganizerServicesPage, VendorOrdersPage, or Event page)
      if (!handledContextRef.current && location.state) {
        const { service, order, booking, event, initialMessage, topic } = location.state;
        const bookingTarget = order || booking;

        if (service?.id || bookingTarget?.id || event?.id) {
          handledContextRef.current = true;
          try {
            const contextType = service?.id ? 'SERVICE' : bookingTarget?.id ? 'BOOKING' : 'EVENT';
            const contextId = String(service?.id || bookingTarget?.id || event?.id);
            const trimmedInitial = typeof initialMessage === 'string' ? initialMessage.trim() : '';

            const createdRes = await chatService.createOrOpenConversation({
              contextType,
              contextId,
              topic: contextType === 'EVENT' ? (topic || 'OTHER') : undefined,
              initialMessage: trimmedInitial
                ? {
                    clientMessageId: createClientMessageId(),
                    kind: 'TEXT',
                    body: trimmedInitial,
                  }
                : undefined,
            });

            targetConversationId = createdRes.id;
            pendingConversationIdRef.current = createdRes.id;
            if (createdRes.warningCode === 'CONTACT_INFO_MASKED') {
              setMaskedWarningBanner(true);
              toast(
                'Để bảo vệ giao dịch qua Quỹ Đảm Bảo (Escrow), thông tin liên hệ trong tin nhắn đã được ẩn trước khi Đặt cọc.',
                { icon: '🛡️', duration: 5000 }
              );
            }
          } catch (contextErr) {
            toast.error(getReadableChatError(contextErr, 'Không thể mở cuộc trò chuyện từ ngữ cảnh này.'));
          } finally {
            // Clear location.state so F5 reload does not re-send initialMessage
            navigate(location.pathname, { replace: true, state: null });
          }
        }
      }

      const data = await chatService.listConversations({ filter: recentFilter, limit: 50 });
      if (requestId !== listRequestRef.current) return;
      const rawList = Array.isArray(data?.conversations) ? data.conversations : [];
      const humanRawList = filterHumanConversations(rawList);

      setNextCursor(data?.nextCursor || null);
      setHasMoreConversations(Boolean(data?.hasMore));

      setConversations((prev) => {
        const prevById = new Map(prev.map((c) => [c.id, c]));
        return humanRawList
          .map((raw) => mapConversationWithPresence(raw, prevById.get(raw.id) || null))
          .filter(Boolean);
      });

      setActiveConvId((prevId) => {
        if (targetConversationId && humanRawList.some((c) => c.id === targetConversationId)) {
          return targetConversationId;
        }
        if (prevId && humanRawList.some((c) => c.id === prevId)) {
          return prevId;
        }
        return targetConversationId || humanRawList[0]?.id || null;
      });
      setNowTick(Date.now());

      // If targetConversationId was not in the first page, fetch its detail directly
      if (targetConversationId && !humanRawList.some((c) => c.id === targetConversationId)) {
        try {
          const detail = await chatService.getConversation(targetConversationId);
          if (requestId === listRequestRef.current && detail?.conversation) {
            if (!isAiConversation(detail.conversation)) {
              upsertConversationState({
                ...detail.conversation,
                participants: detail.participants || [],
              });
            }
          }
        } catch {
          // Ignore if detail fetch fails
        }
      }
      if (requestId === listRequestRef.current) pendingConversationIdRef.current = null;
      refreshTotalUnreadCount();
    } catch (err) {
      if (requestId !== listRequestRef.current) return;
      console.error('Failed to load conversations:', err);
      setListError(getReadableChatError(err, 'Không thể tải danh sách hội thoại từ máy chủ.'));
    } finally {
      if (requestId === listRequestRef.current) setIsLoadingList(false);
    }
  }, [
    user?.id,
    recentFilter,
    location.state,
    location.pathname,
    navigate,
    mapConversationWithPresence,
    upsertConversationState,
    refreshTotalUnreadCount,
  ]);

  useEffect(() => {
    loadConversations();
    return () => { listRequestRef.current += 1; };
  }, [loadConversations]);

  // Load more conversations via cursor
  const handleLoadMoreConversations = async () => {
    if (!hasMoreConversations || !nextCursor || isLoadingMoreConversations || isLoadingList || !user?.id) return;
    const requestId = listRequestRef.current;
    setIsLoadingMoreConversations(true);
    try {
      const data = await chatService.listConversations({
        filter: recentFilter,
        limit: 50,
        cursor: nextCursor,
      });
      if (requestId !== listRequestRef.current) return;
      const rawList = Array.isArray(data?.conversations) ? data.conversations : [];
      const humanRawList = filterHumanConversations(rawList);
      setNextCursor(data?.nextCursor || null);
      setHasMoreConversations(Boolean(data?.hasMore));

      setConversations((prev) => {
        const byId = new Map(prev.map((c) => [c.id, c]));
        for (const raw of humanRawList) {
          const mapped = mapConversationWithPresence(raw, byId.get(raw.id) || null);
          if (mapped && !isAiConversation(mapped)) {
            byId.set(raw.id, mapped);
          }
        }
        return Array.from(byId.values());
      });
    } catch (err) {
      if (requestId === listRequestRef.current) toast.error(getReadableChatError(err, 'Không thể tải thêm danh sách hội thoại.'));
    } finally {
      if (requestId === listRequestRef.current) setIsLoadingMoreConversations(false);
    }
  };

  const activeConversation = useMemo(() => {
    if (!conversations || conversations.length === 0) return null;
    return conversations.find((c) => c.id === activeConvId) || conversations[0] || null;
  }, [conversations, activeConvId]);

  useEffect(() => {
    activeConvIdRef.current = aiOpen ? null : activeConversation?.id || activeConvId || null;
  }, [activeConversation?.id, activeConvId, aiOpen]);

  // Catch-up sync via GET /conversations/{id}/messages?sinceSeq=...
  const syncConversationSinceSeq = useCallback(
    async (convId, overrideFromSeq = null) => {
      if (!convId || !user?.id) return;
      if (syncingConvsRef.current.has(convId)) {
        const existingPending = pendingSyncFromSeqRef.current.get(convId);
        if (overrideFromSeq !== null) {
          const nextPending =
            existingPending !== undefined && existingPending !== null
              ? Math.min(Number(existingPending), Number(overrideFromSeq))
              : Number(overrideFromSeq);
          pendingSyncFromSeqRef.current.set(convId, nextPending);
        } else if (existingPending === undefined) {
          pendingSyncFromSeqRef.current.set(convId, null);
        }
        return;
      }

      const currentConv = conversationsRef.current.find((c) => c.id === convId);
      if (overrideFromSeq === null && !currentConv?.messagesLoaded) {
        return;
      }

      let cursorSeq =
        overrideFromSeq !== null
          ? Number(overrideFromSeq)
          : getContiguousDisplayedSeq(currentConv);

      syncingConvsRef.current.add(convId);
      const signal = recoveryControllerRef.current?.signal;
      try {
        const collected = [];
        while (true) {
          const res = await retryChatOperation(
            () => chatService.listMessages(convId, { limit: 100, sinceSeq: cursorSeq }),
            { signal }
          );
          const rawBatch = Array.isArray(res?.messages) ? res.messages : [];
          const mappedBatch = rawBatch.map((m) => mapMessage(m, user.id)).filter(Boolean);
          collected.push(...mappedBatch);
          const nextSince =
            res?.nextSinceSeq !== null && res?.nextSinceSeq !== undefined
              ? Number(res.nextSinceSeq)
              : null;
          if (res?.hasMore && Number.isFinite(nextSince) && nextSince > cursorSeq) {
            cursorSeq = nextSince;
          } else {
            break;
          }
        }

        const detail = await chatService.getConversation(convId).catch(() => null);
        if (signal?.aborted) return;
        const counterpartFromDetail = Array.isArray(detail?.participants)
          ? detail.participants.find((p) => String(p.user_id) !== String(user.id))
          : null;
        const detailPartnerReadSeq =
          counterpartFromDetail?.last_read_seq !== undefined
            ? Number(counterpartFromDetail.last_read_seq || 0)
            : 0;

        if (collected.length > 0 || detail?.conversation) {
          const maxSyncedSeq = collected.reduce(
            (max, m) => (Number.isFinite(m.seq) && m.seq > max ? m.seq : max),
            0
          );
          const latestMsg = collected[collected.length - 1] || null;

          setConversations((prev) =>
            prev.map((conv) => {
              if (conv.id !== convId) return conv;
              const baseConv = detail?.conversation
                ? mapConversationWithPresence(
                    { ...detail.conversation, participants: detail.participants || conv.participants },
                    conv
                  )
                : conv;
              const mergedMessages =
                collected.length > 0
                  ? mergeMessagesBySeq(baseConv.messages || [], collected)
                  : baseConv.messages || [];
              const nextLastSeq = Math.max(conv.lastMessageSeq || 0, baseConv.lastMessageSeq || 0, maxSyncedSeq);
              const nextReadSeq = Math.max(conv.lastReadSeq || 0, baseConv.lastReadSeq || 0);
              const nextUnread = unreadCountAfterRead({
                ...conv, messages: mergedMessages, lastMessageSeq: nextLastSeq,
              }, nextReadSeq);
              const latestSnippet = latestMsg
                ? latestMsg.text ||
                  (latestMsg.attachment ? `[Tệp đính kèm: ${latestMsg.attachment.fileName}]` : '')
                : '';
              const isNewerPreview =
                latestMsg && Number.isFinite(latestMsg.seq) && latestMsg.seq >= (baseConv.lastMessageSeq || 0);

              return {
                ...baseConv,
                messages: mergedMessages,
                lastMessageSeq: nextLastSeq,
                lastReadSeq: nextReadSeq,
                unreadCount: nextUnread,
                partnerReadSeq: Math.max(baseConv.partnerReadSeq || 0, detailPartnerReadSeq),
                lastMessageSnippet: isNewerPreview
                  ? latestSnippet || baseConv.lastMessageSnippet
                  : baseConv.lastMessageSnippet,
                lastMessageTime: isNewerPreview ? formatChatTime(latestMsg.createdAt) : baseConv.lastMessageTime,
                lastMessageAt: isNewerPreview ? latestMsg.createdAt : baseConv.lastMessageAt,
              };
            })
          );
        }
      } catch {
        // Ignore transient catch-up error
      } finally {
        syncingConvsRef.current.delete(convId);
        if (!signal?.aborted && pendingSyncFromSeqRef.current.has(convId)) {
          const nextFromSeq = pendingSyncFromSeqRef.current.get(convId);
          pendingSyncFromSeqRef.current.delete(convId);
          syncConversationSinceSeq(convId, nextFromSeq);
        }
      }
    },
    [user?.id, getContiguousDisplayedSeq, mapConversationWithPresence]
  );

  // Load initial message history when active conversation changes
  const loadConversationMessages = useCallback(
    async (convId) => {
      if (!convId || !user?.id) return;
      const nextReqId = (messageLoadRequestRef.current.get(convId) || 0) + 1;
      messageLoadRequestRef.current.set(convId, nextReqId);
      setIsLoadingMessages(true);
      try {
        const [res, detail] = await Promise.all([
          chatService.listMessages(convId, { limit: 50 }),
          chatService.getConversation(convId).catch(() => null),
        ]);
        if (messageLoadRequestRef.current.get(convId) !== nextReqId) return;

        // Backend returns newest-first when sinceSeq is absent; reverse to chronological ascending order
        const rawMessages = Array.isArray(res?.messages) ? [...res.messages].reverse() : [];
        const mappedMessages = rawMessages.map((m) => mapMessage(m, user.id)).filter(Boolean);

        const latestSnapshotSeq = mappedMessages.reduce(
          (max, m) => (Number.isFinite(m.seq) && m.seq > max ? m.seq : max),
          0
        );

        const counterpartFromDetail = Array.isArray(detail?.participants)
          ? detail.participants.find((p) => String(p.user_id) !== String(user.id))
          : null;
        const detailPartnerReadSeq =
          counterpartFromDetail?.last_read_seq !== undefined
            ? Number(counterpartFromDetail.last_read_seq || 0)
            : 0;
        const detailLastSeq = Number(detail?.conversation?.last_message_seq || 0);

        setConversations((prev) =>
          prev.map((conv) => {
            if (conv.id !== convId) return conv;
            // Preserve all messages already in state (including realtime message:new that arrived while loading)
            const merged = mergeMessagesBySeq(conv.messages || [], mappedMessages);
            const maxMergedSeq = merged.reduce(
              (max, m) => (Number.isFinite(m.seq) && m.seq > max ? m.seq : max),
              0
            );
            const knownLastSeq = Math.max(
              conv.lastMessageSeq || 0,
              detailLastSeq,
              latestSnapshotSeq,
              maxMergedSeq
            );
            return {
              ...conv,
              messages: merged,
              messagesLoaded: true,
              hasMoreOlder: Boolean(res?.hasMore),
              nextBeforeSeq: res?.nextBeforeSeq ?? null,
              lastMessageSeq: knownLastSeq,
              partnerReadSeq: Math.max(conv.partnerReadSeq || 0, detailPartnerReadSeq),
              blockStatus: detail?.blockStatus || conv.blockStatus || { blockedByMe: false, blockedByPartner: false },
            };
          })
        );
      } catch (err) {
        if (messageLoadRequestRef.current.get(convId) === nextReqId) {
          toast.error(getReadableChatError(err, 'Không thể tải lịch sử tin nhắn.'));
        }
      } finally {
        if (messageLoadRequestRef.current.get(convId) === nextReqId) {
          setIsLoadingMessages(false);
        }
      }
    },
    [user?.id]
  );

  // Realtime Socket.IO subscription
  useEffect(() => {
    if (!user?.id) return undefined;
    const releaseSocket = chatSocket.acquire(user.id);

    const unsubMessageNew = chatSocket.on('message:new', (payload) => {
      const rawMsg = payload?.message || payload;
      const mapped = mapMessage(rawMsg, user.id);
      if (!mapped?.conversationId) return;

      const convId = mapped.conversationId;
      if (mapped.sender !== 'me') {
        setConversationTyping(convId, false);
      }

      const existingConv = conversationsRef.current.find((c) => c.id === convId);
      if (!existingConv) {
        if (skipFetchForAiConversation(knownAiConversationIdsRef.current, rawMsg)) return;
        chatService
          .getConversation(convId)
          .then((detail) => {
            if (!detail?.conversation) return;
            if (isAiConversation(detail.conversation)) {
              knownAiConversationIdsRef.current.add(convId);
              return;
            }
            const mappedConv = mapConversationWithPresence({
              ...detail.conversation,
              participants: detail.participants || [],
            });
            if (!mappedConv || isAiConversation(mappedConv)) return;
            const convWithMsg = {
              ...mappedConv,
              messages: mergeMessagesBySeq(mappedConv.messages || [], [mapped]),
            };
            if (recentFilterRef.current === 'pinned' && !convWithMsg.isPinned) return;
            setConversations((prev) =>
              applyMessageNewUnknownConversation(
                prev,
                detail.conversation,
                convWithMsg,
                recentFilterRef.current,
                mergeMessagesBySeq
              )
            );
          })
          .catch(() => {});
        return;
      }

      const prevContiguousSeq = getContiguousDisplayedSeq(existingConv);
      const hasSeqGap =
        existingConv.messagesLoaded &&
        Number.isFinite(mapped.seq) &&
        mapped.seq > prevContiguousSeq + 1;

      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== convId) return conv;
          // Always merge incoming message into conv.messages even if messagesLoaded is still false
          const nextMessages = mergeMessagesBySeq(conv.messages || [], [mapped]);
          const isNewer = !Number.isFinite(mapped.seq) || mapped.seq >= (conv.lastMessageSeq || 0);
          const isStrictlyNew = Number.isFinite(mapped.seq) && mapped.seq > (conv.lastMessageSeq || 0);
          const nextSeq = Number.isFinite(mapped.seq)
            ? Math.max(conv.lastMessageSeq || 0, mapped.seq)
            : conv.lastMessageSeq;
          const isAutoAwayFromMe =
            mapped.sender === 'me' && (mapped.isAutoAway || mapped.kind === 'AUTO_AWAY');
          const nextReadSeq =
            mapped.sender === 'me' && !isAutoAwayFromMe
              ? Math.max(conv.lastReadSeq || 0, nextSeq)
              : conv.lastReadSeq || 0;
          const nextUnread =
            mapped.sender === 'me'
              ? conv.unreadCount || 0
              : isStrictlyNew
              ? (conv.unreadCount || 0) + 1
              : conv.unreadCount || 0;

          return {
            ...conv,
            stage: conv.stage === 'CLOSED' ? 'INQUIRY' : conv.stage,
            isClosed: false,
            lastMessageSeq: nextSeq,
            lastReadSeq: nextReadSeq,
            unreadCount: nextUnread,
            lastMessageSnippet: isNewer
              ? (mapped.text || (mapped.attachment ? `[Tệp đính kèm: ${mapped.attachment.fileName}]` : conv.lastMessageSnippet))
              : conv.lastMessageSnippet,
            lastMessageTime: isNewer ? formatChatTime(mapped.createdAt) : conv.lastMessageTime,
            lastMessageAt: isNewer ? mapped.createdAt : conv.lastMessageAt,
            messages: nextMessages,
          };
        })
      );

      if (hasSeqGap) {
        syncConversationSinceSeq(convId, prevContiguousSeq);
      }
    });

    const unsubMessageRedacted = chatSocket.on('message:redacted', (payload) => {
      const { messageId, body } = payload || {};
      if (!messageId) return;
      const replacementText = body || '[Tin nhắn đã bị Quản trị viên ẩn do vi phạm quy định]';

      setConversations((prev) =>
        prev.map((conv) => {
          const hasTarget = (conv.messages || []).some((m) => m.id === messageId);
          if (!hasTarget) return conv;
          let redactedSeq = null;
          const nextMessages = (conv.messages || []).map((m) => {
            if (m.id !== messageId) return m;
            redactedSeq = m.seq;
            return {
              ...m,
              text: replacementText,
              moderationStatus: 'REDACTED',
            };
          });
          const isLatest = Number.isFinite(redactedSeq) && redactedSeq === conv.lastMessageSeq;
          return {
            ...conv,
            lastMessageSnippet: isLatest ? replacementText : conv.lastMessageSnippet,
            messages: nextMessages,
          };
        })
      );
    });

    const unsubConvUpdated = chatSocket.on('conversation:updated', (payload) => {
      const raw = payload?.conversation || payload;
      if (!raw?.id) return;
      if (raw.type === 'AI_CHAT' || isAiConversation(raw)) return;
      const isCurrentlyActive = raw.id === activeConvIdRef.current;

      setConversations((prev) => {
        if (raw.type === 'AI_CHAT' || isAiConversation(raw)) return prev;
        return applyConversationUpdatedToList(prev, raw, mapConversationWithPresence, {
          recentFilter: recentFilterRef.current,
          isCurrentlyActive,
        });
      });
      if (isCurrentlyActive) {
        setNowTick(Date.now());
      }
    });

    const unsubConvRead = chatSocket.on('conversation:read', (payload) => {
      const { conversationId, userId: readerId, seq } = payload || {};
      const numericSeq = Number(seq);
      if (!conversationId || !Number.isFinite(numericSeq)) return;

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== conversationId) return c;
          if (String(readerId) === String(user.id)) {
            const nextReadSeq = Math.max(c.lastReadSeq || 0, numericSeq);
            return {
              ...c,
              lastReadSeq: nextReadSeq,
              unreadCount: computeUnreadCountAfterRead(c, nextReadSeq),
            };
          }
          return {
            ...c,
            partnerReadSeq: Math.max(c.partnerReadSeq || 0, numericSeq),
          };
        })
      );
    });

    const unsubTyping = chatSocket.on('typing', (payload) => {
      const { conversationId, userId: typerId, isTyping } = payload || {};
      if (!conversationId || String(typerId) === String(user.id)) return;
      setConversationTyping(conversationId, Boolean(isTyping));
    });

    const unsubPresence = chatSocket.on('user:presence', (payload) => {
      const { userId: targetUserId, online, lastSeenAt } = payload || {};
      if (!targetUserId) return;
      setConversations((prev) =>
        prev.map((c) =>
          String(c.partnerId) === String(targetUserId)
            ? {
                ...c,
                partnerOnline: Boolean(online),
                partnerLastSeenAt: lastSeenAt || c.partnerLastSeenAt || null,
              }
            : c
        )
      );
    });

    const unsubSyncRequired = chatSocket.on('sync:required', (payload) => {
      const convId = payload?.conversationId;
      if (convId) {
        const target = conversationsRef.current.find((c) => c.id === convId);
        if (target && !target.messagesLoaded && convId === activeConvIdRef.current) {
          loadConversationMessages(convId);
        } else {
          syncConversationSinceSeq(convId);
        }
      }
    });

    const unsubSocketConnected = chatSocket.on('socket:connected', (payload) => {
      if (payload?.isReconnect) {
        loadConversations();
        for (const conv of conversationsRef.current) {
          if (conv.messagesLoaded) {
            syncConversationSinceSeq(conv.id);
          }
        }
      }
    });

    return () => {
      unsubMessageNew();
      unsubMessageRedacted();
      unsubConvUpdated();
      unsubConvRead();
      unsubTyping();
      unsubPresence();
      unsubSyncRequired();
      unsubSocketConnected();
      releaseSocket();
    };
  }, [
    user?.id,
    getContiguousDisplayedSeq,
    computeUnreadCountAfterRead,
    mapConversationWithPresence,
    setConversationTyping,
    syncConversationSinceSeq,
    loadConversationMessages,
    loadConversations,
  ]);

  // Automatically trigger catch-up sync after state commits whenever a loaded conversation
  // has missing messages (e.g. lastMessageSeq > contiguousSeq or gaps in loaded messages)
  useEffect(() => {
    for (const conv of conversations) {
      if (!conv?.messagesLoaded) continue;
      const contiguousSeq = getContiguousDisplayedSeq(conv);
      const maxLoadedSeq = (conv.messages || []).reduce(
        (max, m) => (Number.isFinite(m?.seq) && m.seq > max ? m.seq : max),
        0
      );
      const targetSeq = Math.max(conv.lastMessageSeq || 0, maxLoadedSeq);
      if (targetSeq > contiguousSeq) {
        syncConversationSinceSeq(conv.id, contiguousSeq);
      }
    }
  }, [conversations, getContiguousDisplayedSeq, syncConversationSinceSeq]);

  const activeDisplayedSeq = useMemo(
    () => getContiguousDisplayedSeq(activeConversation),
    [activeConversation, getContiguousDisplayedSeq]
  );

  // Trigger initial load when switching conversations, and only mark read up to contiguously displayed seq
  useEffect(() => {
    if (aiOpen || !activeConversation?.id) return;
    const convId = activeConversation.id;
    if (!activeConversation.messagesLoaded) {
      loadConversationMessages(convId);
      return;
    }

    const shouldMarkRead =
      activeDisplayedSeq > 0 &&
      (activeDisplayedSeq > (activeConversation.lastReadSeq || 0) ||
        (activeConversation.unreadCount > 0 &&
          activeDisplayedSeq >= (activeConversation.lastMessageSeq || 0)));

    if (!shouldMarkRead) return;

    const inFlightSeq = markingReadSeqRef.current.get(convId) || 0;
    if (activeDisplayedSeq <= inFlightSeq) return;

    markingReadSeqRef.current.set(convId, activeDisplayedSeq);
    const signal = recoveryControllerRef.current?.signal;
    retryChatOperation(() => chatService.markRead(convId, activeDisplayedSeq), { signal })
      .then(() => {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== convId) return c;
            const nextReadSeq = Math.max(c.lastReadSeq || 0, activeDisplayedSeq);
            return {
              ...c,
              lastReadSeq: nextReadSeq,
              unreadCount: computeUnreadCountAfterRead(c, nextReadSeq),
            };
          })
        );
      })
      .catch(() => {
        if (markingReadSeqRef.current.get(convId) === activeDisplayedSeq) {
          markingReadSeqRef.current.delete(convId);
        }
      });
  }, [
    activeConversation?.id,
    activeConversation?.messagesLoaded,
    activeConversation?.unreadCount,
    activeConversation?.lastReadSeq,
    activeConversation?.lastMessageSeq,
    activeDisplayedSeq,
    loadConversationMessages,
    computeUnreadCountAfterRead,
    aiOpen,
  ]);

  // Load older messages using `beforeSeq` cursor
  const handleLoadOlderMessages = useCallback(async () => {
    if (
      !activeConversation?.id ||
      !activeConversation.hasMoreOlder ||
      !activeConversation.nextBeforeSeq ||
      isLoadingOlderMessages ||
      !user?.id
    ) {
      return;
    }

    const container = messagesContainerRef.current;
    const prevScrollHeight = container ? container.scrollHeight : 0;
    const prevScrollTop = container ? container.scrollTop : 0;

    setIsLoadingOlderMessages(true);
    skipAutoScrollRef.current = true;

    try {
      const res = await chatService.listMessages(activeConversation.id, {
        limit: 50,
        beforeSeq: activeConversation.nextBeforeSeq,
      });
      const rawOlder = Array.isArray(res?.messages) ? [...res.messages].reverse() : [];
      const mappedOlder = rawOlder.map((m) => mapMessage(m, user.id)).filter(Boolean);

      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== activeConversation.id) return conv;
          return {
            ...conv,
            messages: mergeMessagesBySeq(mappedOlder, conv.messages || []),
            hasMoreOlder: Boolean(res?.hasMore),
            nextBeforeSeq: res?.nextBeforeSeq ?? null,
          };
        })
      );

      // Preserve viewport position after prepending older messages
      requestAnimationFrame(() => {
        if (messagesContainerRef.current) {
          const newScrollHeight = messagesContainerRef.current.scrollHeight;
          messagesContainerRef.current.scrollTop = prevScrollTop + (newScrollHeight - prevScrollHeight);
        }
      });
    } catch (err) {
      toast.error(getReadableChatError(err, 'Không thể tải tin nhắn cũ hơn.'));
    } finally {
      setIsLoadingOlderMessages(false);
    }
  }, [
    activeConversation?.id,
    activeConversation?.hasMoreOlder,
    activeConversation?.nextBeforeSeq,
    isLoadingOlderMessages,
    user?.id,
  ]);

  // Trigger load older messages when scrolling to top
  const handleMessagesScroll = (e) => {
    const el = e.currentTarget;
    if (el.scrollTop <= 32 && activeConversation?.hasMoreOlder && !isLoadingOlderMessages) {
      handleLoadOlderMessages();
    }
  };

  // Auto-scroll to bottom on conversation switch or new message at bottom
  const scrollToBottom = (smooth = true) => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto',
      });
    }
  };

  useEffect(() => {
    skipAutoScrollRef.current = false;
    scrollToBottom(false);
  }, [activeConvId]);

  const isActiveConversationTyping = Boolean(
    activeConversation?.id && typingByConv[activeConversation.id]
  );

  useEffect(() => {
    if (skipAutoScrollRef.current) {
      skipAutoScrollRef.current = false;
      return;
    }
    scrollToBottom(true);
  }, [activeConversation?.messages?.length, isActiveConversationTyping]);

  // Filtered and sorted conversations
  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = conversations.filter((c) => {
      const matchText =
        !q ||
        (c.partnerName && c.partnerName.toLowerCase().includes(q)) ||
        (c.lastMessageSnippet && c.lastMessageSnippet.toLowerCase().includes(q)) ||
        (c.servicePackage && c.servicePackage.toLowerCase().includes(q)) ||
        (c.eventName && c.eventName.toLowerCase().includes(q)) ||
        (c.registrationCode && c.registrationCode.toLowerCase().includes(q));

      if (!matchText) return false;

      // Role Target Filter for ORGANIZER
      if (currentRole === 'ORGANIZER') {
        if (roleTargetTab === 'attendee' && !isAttendeeConv(c)) return false;
        if (roleTargetTab === 'vendor' && !isVendorConv(c)) return false;
      }

      // Status Filter
      if ((onlyUnread || recentFilter === 'unread') && !(c.unreadCount > 0)) return false;
      if ((onlyPinned || recentFilter === 'pinned') && !c.isPinned) return false;

      // Contextual Sub-filter
      if (subFilterChip === 'open') {
        if (c.contextType !== 'EVENT' || c.handlingStatus !== 'OPEN') return false;
      } else if (subFilterChip === 'pre_sale') {
        if (c.partnerBadge !== 'PRE_SALE') return false;
      } else if (subFilterChip === 'ticket_holder') {
        if (c.partnerBadge !== 'TICKET_HOLDER') return false;
      } else if (subFilterChip === 'inquiry') {
        if (c.stage !== 'INQUIRY' && c.stage !== 'NEGOTIATION') return false;
      } else if (subFilterChip === 'booked') {
        if (c.stage !== 'BOOKED' && c.stage !== 'COMPLETED') return false;
      }

      return true;
    });

    list = [...list].sort((a, b) => {
      if (Boolean(b.isPinned) !== Boolean(a.isPinned)) {
        return b.isPinned ? 1 : -1;
      }
      const timeA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const timeB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      return timeB - timeA;
    });

    return list;
  }, [conversations, searchQuery, currentRole, roleTargetTab, onlyUnread, onlyPinned, recentFilter, subFilterChip, isAttendeeConv, isVendorConv]);

  // Pin / Unpin via PATCH /conversations/{id}/participants/me
  const handleTogglePin = async (id, e) => {
    e?.stopPropagation();
    const target = conversations.find((c) => c.id === id);
    if (!target) return;

    const nextPinned = !target.isPinned;
    const prevPinnedAt = target.pinnedAt;

    // Optimistic update
    setConversations((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, isPinned: nextPinned, pinnedAt: nextPinned ? new Date().toISOString() : null }
          : c
      )
    );

    try {
      const res = await chatService.updateMyPreferences(id, { pinned: nextPinned });
      setConversations((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, isPinned: Boolean(res?.pinned_at), pinnedAt: res?.pinned_at || null } : c
        )
      );
      toast.success(
        nextPinned
          ? `Đã ghim cuộc trò chuyện với ${target.partnerName}`
          : `Đã bỏ ghim cuộc trò chuyện với ${target.partnerName}`
      );
    } catch (err) {
      // Rollback on failure
      setConversations((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, isPinned: Boolean(prevPinnedAt), pinnedAt: prevPinnedAt } : c
        )
      );
      toast.error(getReadableChatError(err, 'Không thể cập nhật trạng thái ghim.'));
    }
  };

  // Mute / Unmute via PATCH /conversations/{id}/participants/me
  const handleToggleMute = async (id) => {
    const target = conversations.find((c) => c.id === id);
    if (!target) return;

    const nextMuted = !target.muted;
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, muted: nextMuted } : c)));

    try {
      const res = await chatService.updateMyPreferences(id, { muted: nextMuted });
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, muted: Boolean(res?.muted) } : c))
      );
      toast.success(nextMuted ? 'Đã tắt thông báo cuộc trò chuyện này' : 'Đã bật lại thông báo');
    } catch (err) {
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, muted: !nextMuted } : c)));
      toast.error(getReadableChatError(err, 'Không thể cập nhật cài đặt thông báo.'));
    }
  };

  // Update Organizer Event Support Handling Status (OPEN | ANSWERED | RESOLVED)
  const handleUpdateHandlingStatus = async (nextStatus) => {
    if (!activeConversation?.id || isUpdatingHandlingStatus) return;
    const convId = activeConversation.id;
    const prevStatus = activeConversation.handlingStatus;
    if (prevStatus === nextStatus) return;

    setIsUpdatingHandlingStatus(true);
    setConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, handlingStatus: nextStatus } : c))
    );

    try {
      const res = await chatService.updateHandlingStatus(convId, nextStatus);
      const updatedConv = res?.conversation ? mapConversationWithPresence(res.conversation, activeConversation) : null;
      if (updatedConv) {
        setConversations((prev) => prev.map((c) => (c.id === convId ? updatedConv : c)));
      }
      toast.success(`Đã chuyển trạng thái hỗ trợ sang: ${HANDLING_STATUS_LABELS[nextStatus] || nextStatus}`);
    } catch (err) {
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, handlingStatus: prevStatus } : c))
      );
      toast.error(getReadableChatError(err, 'Không thể cập nhật trạng thái xử lý hỗ trợ.'));
    } finally {
      setIsUpdatingHandlingStatus(false);
    }
  };

  // Fetch Vendor SLA metrics when viewing a SERVICE/BOOKING/RFP conversation
  useEffect(() => {
    const vendorId = activeConversation?.vendorId;
    if (
      !vendorId ||
      !['SERVICE', 'BOOKING', 'RFP'].includes(activeConversation?.contextType) ||
      vendorSlaByVendorId[vendorId]
    ) {
      return;
    }

    let cancelled = false;
    chatService
      .getVendorSlaMetrics(vendorId)
      .then((metrics) => {
        if (cancelled || !metrics) return;
        setVendorSlaByVendorId((prev) => ({
          ...prev,
          [vendorId]: metrics,
        }));
      })
      .catch(() => {
        // Non-blocking fallback
      });

    return () => {
      cancelled = true;
    };
  }, [activeConversation?.vendorId, activeConversation?.contextType, vendorSlaByVendorId]);

  // Compute effective 24h SLA state strictly from backend slaTracker for SERVICE / BOOKING / RFP conversations
  const effectiveSla = useMemo(
    () => computeEffectiveConversationSla(activeConversation, nowTick),
    [activeConversation, nowTick]
  );

  // Compute live Auto-away active status from manual toggle or scheduled window at nowTick
  const isAutoAwayActiveNow = useMemo(
    () => isAutoAwayCurrentlyActive(autoAwaySettings, nowTick),
    [autoAwaySettings, nowTick]
  );

  // Refresh clock when SLA is PENDING or Auto-away schedule is enabled, aligned to minute boundaries + visibility/focus
  useEffect(() => {
    const isSlaPending = activeConversation?.slaTracker?.status === 'PENDING';
    const isScheduleEnabled = Boolean(autoAwaySettings?.schedule_enabled);
    if (!isSlaPending && !isScheduleEnabled) return undefined;

    let minuteTimeoutId = null;
    const syncNow = () => setNowTick(Date.now());

    const scheduleNextMinuteTick = () => {
      if (!isScheduleEnabled) return;
      const msUntilNextMinute = 60000 - (Date.now() % 60000) + 50;
      minuteTimeoutId = setTimeout(() => {
        syncNow();
        scheduleNextMinuteTick();
      }, msUntilNextMinute);
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncNow();
      }
    };

    const immediateTimer = setTimeout(syncNow, 0);
    const intervalTimer = isSlaPending ? setInterval(syncNow, 15000) : null;
    scheduleNextMinuteTick();

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleVisibilityOrFocus);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    }

    return () => {
      clearTimeout(immediateTimer);
      if (intervalTimer) clearInterval(intervalTimer);
      if (minuteTimeoutId) clearTimeout(minuteTimeoutId);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleVisibilityOrFocus);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      }
    };
  }, [
    activeConversation?.id,
    activeConversation?.slaTracker?.status,
    activeConversation?.slaTracker?.deadlineAt,
    autoAwaySettings?.schedule_enabled,
    autoAwaySettings?.start_time,
    autoAwaySettings?.end_time,
    autoAwaySettings?.timezone,
  ]);

  const handleSelectConv = (id) => {
    if (activeConversation?.id && activeConversation.id !== id) {
      stopOutgoingTyping(activeConversation.id);
    }
    setNowTick(Date.now());
    setActiveConvId(id);
    setMaskedWarningBanner(false);
    setAiChoice({ key: location.key, open: false });
  };

  const handleSelectAi = () => {
    if (activeConversation?.id) stopOutgoingTyping(activeConversation.id);
    setAiChoice({ key: location.key, open: true });
  };

  const handleComposerChange = (nextValue) => {
    setInputMessage(nextValue);
    if (!activeConversation?.id || activeConversation.isArchived) return;

    const convId = activeConversation.id;
    if (!nextValue.trim()) {
      stopOutgoingTyping(convId);
      return;
    }

    const now = Date.now();
    if (
      lastTypingEmitRef.current.convId !== convId ||
      !lastTypingEmitRef.current.isTyping ||
      now - lastTypingEmitRef.current.time >= 2000
    ) {
      chatSocket.emitTyping(convId, true);
      lastTypingEmitRef.current = { convId, time: now, isTyping: true };
    }

    if (stopTypingTimeoutRef.current) {
      clearTimeout(stopTypingTimeoutRef.current);
    }
    stopTypingTimeoutRef.current = setTimeout(() => {
      stopOutgoingTyping(convId);
    }, 2500);
  };

  // Send or retry message via POST /conversations/{id}/messages (Idempotent by clientMessageId)
  const submitMessageToBackend = async (convId, bodyText, existingClientMessageId = null) => {
    const clientMessageId = existingClientMessageId || createClientMessageId();
    const nowIso = new Date().toISOString();

    const optimisticMsg = {
      id: clientMessageId,
      conversationId: convId,
      seq: null,
      clientMessageId,
      senderId: user?.id,
      senderRole: currentRole,
      sender: 'me',
      kind: 'TEXT',
      text: bodyText,
      moderationStatus: 'CLEAN',
      createdAt: nowIso,
      time: 'Đang gửi...',
      deliveryStatus: 'sending',
      errorMessage: null,
    };

    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id !== convId) return conv;
        const nextMessages = existingClientMessageId
          ? (conv.messages || []).map((m) =>
              m.clientMessageId === clientMessageId && String(m.senderId) === String(user?.id) ? optimisticMsg : m
            )
          : [...(conv.messages || []), optimisticMsg];
        return {
          ...conv,
          messages: nextMessages,
        };
      })
    );

    try {
      const res = await chatService.sendMessage(convId, {
        clientMessageId,
        kind: 'TEXT',
        body: bodyText,
      });

      const savedMessage = mapMessage(res.message, user?.id);
      const savedAutoAway = res.autoAwayMessage ? mapMessage(res.autoAwayMessage, user?.id) : null;
      const isMasked =
        res.warningCode === 'CONTACT_INFO_MASKED' ||
        savedMessage?.moderationStatus === 'MASKED';

      if (isMasked) {
        setMaskedWarningBanner(true);
        toast(
          'Để được bảo vệ bởi Quỹ Đảm Bảo (Escrow), hệ thống đã ẩn thông tin liên hệ ngoài sàn trước khi Đặt cọc.',
          { icon: '🛡️', duration: 5000 }
        );
      }

      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== convId) return conv;
          const incomingBatch = savedAutoAway ? [savedMessage, savedAutoAway] : [savedMessage];
          const nextMessages = mergeMessagesBySeq(conv.messages || [], incomingBatch);
          const latestReturned = savedAutoAway || savedMessage;
          const nextSeq = Number.isFinite(latestReturned?.seq)
            ? Math.max(conv.lastMessageSeq || 0, latestReturned.seq)
            : conv.lastMessageSeq;
          const nextReadSeq = Number.isFinite(savedMessage?.seq)
            ? Math.max(conv.lastReadSeq || 0, savedMessage.seq)
            : conv.lastReadSeq || 0;
          const nextStage = conv.stage === 'CLOSED' ? 'INQUIRY' : conv.stage;
          const isLatestMessage =
            Number.isFinite(latestReturned?.seq) &&
            latestReturned.seq >= (conv.lastMessageSeq || 0);

          return {
            ...conv,
            stage: nextStage,
            isClosed: false,
            lastMessageSeq: nextSeq,
            lastReadSeq: nextReadSeq,
            lastMessageSnippet: isLatestMessage
              ? (latestReturned?.text || bodyText)
              : conv.lastMessageSnippet,
            lastMessageTime: isLatestMessage
              ? formatChatTime(latestReturned?.createdAt || nowIso)
              : conv.lastMessageTime,
            lastMessageAt: isLatestMessage
              ? (latestReturned?.createdAt || nowIso)
              : conv.lastMessageAt,
            messages: nextMessages,
          };
        })
      );
    } catch (err) {
      const readableError = getReadableChatError(err, 'Gửi tin nhắn thất bại.');
      toast.error(readableError);

      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== convId) return conv;
          return {
            ...conv,
            messages: (conv.messages || []).map((m) =>
              m.clientMessageId === clientMessageId && String(m.senderId) === String(user?.id)
                ? {
                    ...m,
                    deliveryStatus: 'failed',
                    time: 'Gửi thất bại',
                    errorMessage: readableError,
                  }
                : m
            ),
          };
        })
      );
    }
  };

  const handleSendMessage = () => {
    if (!activeConversation?.id || activeConversation.isArchived) return;
    if (activeConversation.blockStatus?.blockedByMe || activeConversation.blockStatus?.blockedByPartner) {
      toast.error(ERROR_CODE_MESSAGES.USER_BLOCKED);
      return;
    }
    const text = inputMessage.trim();
    if (pendingAttachment) {
      stopOutgoingTyping(activeConversation.id);
      const fileToSend = pendingAttachment;
      setPendingAttachment(null);
      setInputMessage('');
      setShowEmojiPicker(false);
      handleUploadAndSendAttachment(activeConversation.id, fileToSend, text);
      return;
    }
    if (!text) return;
    stopOutgoingTyping(activeConversation.id);
    setInputMessage('');
    setShowEmojiPicker(false);
    submitMessageToBackend(activeConversation.id, text);
  };

  const handleSelectAttachment = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
      toast.error(ERROR_CODE_MESSAGES.FILE_TOO_LARGE);
      return;
    }
    setPendingAttachment(file);
  };

  const handleUploadAndSendAttachment = async (
    convId,
    file,
    caption = '',
    existingClientMessageId = null,
    cachedAttachment = null
  ) => {
    setIsUploadingAttachment(true);
    const clientMessageId = existingClientMessageId || createClientMessageId();
    const nowIso = new Date().toISOString();
    const isImage = Boolean(file?.type && file.type.startsWith('image/'));
    let localPreviewUrl = null;
    try {
      if (isImage && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        localPreviewUrl = URL.createObjectURL(file);
      }
    } catch {
      localPreviewUrl = null;
    }

    const optimisticMsg = {
      id: `temp-${clientMessageId}`,
      clientMessageId,
      senderId: user?.id,
      senderRole: currentRole,
      sender: 'me',
      kind: 'ATTACHMENT',
      text: caption || '',
      moderationStatus: 'CLEAN',
      createdAt: nowIso,
      time: 'Đang tải lên...',
      deliveryStatus: 'sending',
      errorMessage: null,
      uploadProgress: 0,
      attachment: {
        attachmentId: cachedAttachment?.attachmentId || null,
        fileName: file.name,
        fileSize: file.size,
        sizeBytes: file.size,
        mimeType: file.type || 'application/octet-stream',
        isImage,
        downloadUrl: localPreviewUrl,
        rawFile: file,
      },
      _retryPayload: {
        file,
        caption,
        clientMessageId,
        cachedAttachment,
      },
    };

    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id !== convId) return conv;
        const exists = (conv.messages || []).some(
          (m) => m.clientMessageId === clientMessageId && String(m.senderId) === String(user?.id)
        );
        const nextMessages = exists
          ? (conv.messages || []).map((m) =>
              m.clientMessageId === clientMessageId && String(m.senderId) === String(user?.id)
                ? optimisticMsg
                : m
            )
          : [...(conv.messages || []), optimisticMsg];
        return {
          ...conv,
          messages: nextMessages,
        };
      })
    );

    let currentAttachment = cachedAttachment;
    try {
      let res = null;

      // If attachment was already presigned on previous attempt, check if complete succeeded or retry complete directly (Idempotent)
      if (currentAttachment?.attachmentId) {
        try {
          res = await chatService.completeAttachment(convId, {
            attachmentId: currentAttachment.attachmentId,
            clientMessageId,
            caption,
          });
        } catch (completeErr) {
          const errCode =
            completeErr?.response?.data?.code ||
            completeErr?.code ||
            '';
          if (
            errCode !== 'ATTACHMENT_NOT_UPLOADED' &&
            errCode !== 'ATTACHMENT_NOT_FOUND' &&
            errCode !== 'INVALID_ATTACHMENT_STATE'
          ) {
            throw completeErr;
          }
          currentAttachment = null;
        }
      }

      if (!res) {
        if (!currentAttachment?.uploadUrl) {
          currentAttachment = await chatService.presignAttachment(convId, {
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
          });
        }

        await chatService.uploadFileToPresignedUrl(
          currentAttachment.uploadUrl,
          file,
          currentAttachment.mimeType || file.type,
          (progress) => setConversations((prev) => prev.map((conv) => conv.id !== convId ? conv : {
            ...conv,
            messages: (conv.messages || []).map((message) =>
              message.clientMessageId === clientMessageId && String(message.senderId) === String(user?.id)
                ? { ...message, uploadProgress: progress } : message),
          }))
        );

        res = await chatService.completeAttachment(convId, {
          attachmentId: currentAttachment.attachmentId,
          clientMessageId,
          caption,
        });
      }

      const savedMessage = mapMessage(res.message, user?.id);
      const savedAutoAway = res.autoAwayMessage ? mapMessage(res.autoAwayMessage, user?.id) : null;
      if (res.warningCode === 'CONTACT_INFO_MASKED' || savedMessage?.moderationStatus === 'MASKED') {
        setMaskedWarningBanner(true);
      }

      const latestReturned = savedAutoAway || savedMessage;
      const snippet =
        savedAutoAway?.text || savedMessage?.text || `[Tệp đính kèm: ${file.name}]`;
      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== convId) return conv;
          const incomingBatch = savedAutoAway ? [savedMessage, savedAutoAway] : [savedMessage];
          const nextMessages = mergeMessagesBySeq(conv.messages || [], incomingBatch);
          const isLatestMessage =
            Number.isFinite(latestReturned?.seq) &&
            latestReturned.seq >= (conv.lastMessageSeq || 0);
          const nextSeq = Number.isFinite(latestReturned?.seq)
            ? Math.max(conv.lastMessageSeq || 0, latestReturned.seq)
            : conv.lastMessageSeq;
          const nextReadSeq = Number.isFinite(savedMessage?.seq)
            ? Math.max(conv.lastReadSeq || 0, savedMessage.seq)
            : conv.lastReadSeq || 0;
          return {
            ...conv,
            stage: conv.stage === 'CLOSED' ? 'INQUIRY' : conv.stage,
            isClosed: false,
            lastMessageSeq: nextSeq,
            lastReadSeq: nextReadSeq,
            lastMessageSnippet: isLatestMessage ? snippet : conv.lastMessageSnippet,
            lastMessageTime: isLatestMessage
              ? formatChatTime(latestReturned?.createdAt || nowIso)
              : conv.lastMessageTime,
            lastMessageAt: isLatestMessage
              ? (latestReturned?.createdAt || nowIso)
              : conv.lastMessageAt,
            messages: nextMessages,
          };
        })
      );
      toast.success(`Đã gửi tệp đính kèm "${file.name}"`);
    } catch (err) {
      const readableError = getReadableChatError(err, 'Không thể tải tệp đính kèm lên hệ thống.');
      toast.error(readableError);

      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== convId) return conv;
          return {
            ...conv,
            messages: (conv.messages || []).map((m) =>
              m.clientMessageId === clientMessageId && String(m.senderId) === String(user?.id)
                ? {
                    ...m,
                    deliveryStatus: 'failed',
                    time: 'Gửi thất bại',
                    errorMessage: readableError,
                    _retryPayload: {
                      file,
                      caption,
                      clientMessageId,
                      cachedAttachment: currentAttachment || cachedAttachment,
                    },
                  }
                : m
            ),
          };
        })
      );
    } finally {
      setIsUploadingAttachment(false);
    }
  };

  const handleOpenAttachment = async (msg) => {
    if (!msg?.attachment || !activeConversation?.id) return;
    if (msg.attachment.downloadUrl?.startsWith('blob:')) {
      window.open(msg.attachment.downloadUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      if (msg.attachment.attachmentId) {
        const refreshed = await chatService.getAttachmentDownloadUrl(
          activeConversation.id,
          msg.attachment.attachmentId
        );
        if (refreshed?.downloadUrl) {
          window.open(refreshed.downloadUrl, '_blank', 'noopener,noreferrer');
          return;
        }
      }
      if (msg.attachment.downloadUrl) {
        window.open(msg.attachment.downloadUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      toast.error(getReadableChatError(err, 'Không thể mở tệp đính kèm.'));
    }
  };

  const handleOpenReportModal = (msg) => {
    setReportModalMessage(msg);
    setReportReason(REPORT_REASON_PRESETS[0]);
  };

  const handleSubmitReport = async (e) => {
    e?.preventDefault();
    if (!reportModalMessage?.id || !activeConversation?.id || isSubmittingReport) return;
    const trimmed = reportReason.trim();
    if (trimmed.length < 5) {
      toast.error('Vui lòng nhập lý do báo cáo chi tiết hơn (tối thiểu 5 ký tự).');
      return;
    }
    setIsSubmittingReport(true);
    try {
      await chatService.reportMessage(activeConversation.id, reportModalMessage.id, trimmed);
      toast.success('Đã gửi báo cáo vi phạm tới bộ phận Kiểm duyệt Sàn.');
      setReportModalMessage(null);
      setReportReason('');
    } catch (err) {
      toast.error(getReadableChatError(err, 'Không thể gửi báo cáo tin nhắn.'));
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const handleToggleBlockPartner = async () => {
    if (!activeConversation?.partnerId || isUpdatingBlock) return;
    const partnerId = activeConversation.partnerId;
    const currentlyBlocked = Boolean(activeConversation.blockStatus?.blockedByMe);
    setIsUpdatingBlock(true);
    try {
      if (currentlyBlocked) {
        await chatService.unblockUser(partnerId);
        toast.success(`Đã bỏ chặn ${activeConversation.partnerName}`);
      } else {
        await chatService.blockUser(partnerId, `Chặn từ hội thoại #${activeConversation.id}`);
        toast.success(`Đã chặn tin nhắn từ ${activeConversation.partnerName}`);
      }
      setConversations((prev) =>
        prev.map((c) =>
          String(c.partnerId) === String(partnerId)
            ? {
                ...c,
                blockStatus: {
                  ...(c.blockStatus || {}),
                  blockedByMe: !currentlyBlocked,
                },
              }
            : c
        )
      );
    } catch (err) {
      toast.error(getReadableChatError(err, 'Không thể cập nhật trạng thái chặn người dùng.'));
    } finally {
      setIsUpdatingBlock(false);
    }
  };

  const handleRetryMessage = (failedMsg) => {
    if (!failedMsg || !activeConversation?.id) return;

    if (failedMsg.kind === 'ATTACHMENT') {
      const retryData = failedMsg._retryPayload || {};
      const file = retryData.file || failedMsg.attachment?.rawFile;
      const caption = retryData.caption ?? failedMsg.text ?? '';
      const clientMessageId = failedMsg.clientMessageId;
      const cachedAttachment =
        retryData.cachedAttachment ||
        (failedMsg.attachment?.attachmentId
          ? { attachmentId: failedMsg.attachment.attachmentId }
          : null);

      if (!file) {
        toast.error('Tệp đính kèm không còn trong bộ nhớ tạm. Đã khôi phục ghi chú về khung soạn thảo.');
        if (caption) setInputMessage(caption);
        return;
      }

      handleUploadAndSendAttachment(
        activeConversation.id,
        file,
        caption,
        clientMessageId,
        cachedAttachment
      );
      return;
    }

    if (failedMsg.text) {
      submitMessageToBackend(activeConversation.id, failedMsg.text, failedMsg.clientMessageId);
    }
  };

  const handleRestoreFailedMessage = (failedMsg) => {
    if (!failedMsg || !activeConversation?.id) return;
    const retryData = failedMsg._retryPayload || {};
    const file = retryData.file || failedMsg.attachment?.rawFile;
    const text = failedMsg.text || retryData.caption || '';

    if (file) {
      setPendingAttachment(file);
    }
    if (text) {
      setInputMessage(text);
    }

    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id !== activeConversation.id) return conv;
        return {
          ...conv,
          messages: (conv.messages || []).filter(
            (m) => !(m.clientMessageId === failedMsg.clientMessageId && String(m.senderId) === String(user?.id))
          ),
        };
      })
    );
    toast.success('Đã khôi phục tệp và ghi chú về khung soạn thảo.');
  };

  const handleKeyPress = (e) => {
    if (isQuickReplyPopoverVisible) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowQuickReplyPopover(false);
        setDismissedSlashPrefix(inputMessage);
        return;
      }
      if (filteredQuickReplies.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setQuickReplyHighlightIdx((prev) => (prev + 1) % filteredQuickReplies.length);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setQuickReplyHighlightIdx(
            (prev) => (prev - 1 + filteredQuickReplies.length) % filteredQuickReplies.length
          );
          return;
        }
        if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey) {
          e.preventDefault();
          const safeIdx = Math.min(quickReplyHighlightIdx, filteredQuickReplies.length - 1);
          const chosen = filteredQuickReplies[Math.max(0, safeIdx)];
          if (chosen) {
            handleSelectQuickReply(chosen);
          }
          return;
        }
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const defaultDashboardPath =
    currentRole === 'VENDOR'
      ? '/vendor/dashboard'
      : currentRole === 'ATTENDEE'
      ? '/attendee/dashboard'
      : '/organizer/dashboard';

  const handleExit = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(defaultDashboardPath);
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#eef1f6] dark:bg-slate-950 font-sans text-slate-800 dark:text-slate-100 p-2 sm:p-3 gap-2 sm:gap-3">
      {/* ======================================================== */}
      {/* 1. LEFTMOST VERTICAL DOCK (MATCHING ROLE MENU)           */}
      {/* ======================================================== */}
      <aside className="hidden lg:flex w-16 shrink-0 flex-col items-center justify-between rounded-3xl bg-[#0066ff] py-4 text-white shadow-xl shadow-blue-500/25 select-none z-20">
        <div className="flex flex-col items-center gap-3 w-full">
          <button
            type="button"
            onClick={() => navigate(defaultDashboardPath)}
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 hover:bg-white/30 transition text-white overflow-hidden p-2 group cursor-pointer"
            title={
              currentRole === 'VENDOR'
                ? 'Về Trang chủ Vendor'
                : currentRole === 'ATTENDEE'
                ? 'Về Trang chủ Khách tham gia'
                : 'Về Trang chủ Ban Tổ Chức'
            }
          >
            <img
              src={logoIcon}
              alt="Prestige Planner"
              className="w-full h-full object-contain filter brightness-0 invert transition-transform group-hover:scale-110"
            />
          </button>

          <div className="w-8 h-px bg-white/20" />

          <nav className="flex flex-col items-center gap-2 overflow-y-auto no-scrollbar max-h-[calc(100vh-160px)] py-1">
            {navMenuItems.map((item) => {
              const IconComp = item.icon;
              const isActive = item.id === 'chat';

              return (
                <div key={item.id} className="relative group/navitem flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => navigate(item.path)}
                    className={`relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-2xl transition cursor-pointer ${
                      isActive
                        ? 'bg-white text-[#0066ff] shadow-md shadow-black/15'
                        : 'text-white/75 hover:text-white hover:bg-white/15'
                    }`}
                    title={item.label}
                  >
                    <IconComp className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                    {item.id === 'chat' && totalUnreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-black flex items-center justify-center border border-white">
                        {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
                      </span>
                    )}
                  </button>

                  <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-xl shadow-2xl opacity-0 pointer-events-none group-hover/navitem:opacity-100 transition whitespace-nowrap z-50">
                    {item.label}
                    <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-4 border-transparent border-r-slate-900" />
                  </div>
                </div>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2 pt-2">
          <div className="w-8 h-px bg-white/20" />
          <button
            type="button"
            onClick={handleExit}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white/75 hover:bg-white/20 hover:text-white transition cursor-pointer"
            title="Quay lại trang trước"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* ======================================================== */}
      {/* MAIN CONTAINER (Top Bar + 3-Column Content)              */}
      {/* ======================================================== */}
      <div className="flex flex-1 flex-col min-w-0 overflow-visible gap-2.5">
        <div className="shrink-0 rounded-2xl overflow-visible shadow-xs bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 z-30 [&>header]:rounded-2xl [&>header]:border-0 [&>header]:shadow-none [&>header]:bg-transparent">
          {currentRole === 'VENDOR' ? (
            <VendorHeader
              isSidebarOpen={true}
              onToggleSidebar={() => navigate('/vendor/dashboard')}
            />
          ) : currentRole === 'ATTENDEE' ? (
            <AttendeeHeader
              isSidebarOpen={true}
              onToggleSidebar={() => navigate('/attendee/dashboard')}
            />
          ) : (
            <OrganizerHeader
              isSidebarOpen={true}
              onToggleSidebar={() => navigate('/organizer/dashboard')}
            />
          )}
        </div>

        {/* ======================================================== */}
        {/* 3. THREE-COLUMN WORKSPACE                                */}
        {/* ======================================================== */}
        <div className="flex flex-1 min-h-0 overflow-hidden gap-2.5">
          {/* ======================================================== */}
          {/* COLUMN 1: CONVERSATION LIST                               */}
          {/* ======================================================== */}
          <div className="flex w-72 sm:w-80 shrink-0 flex-col rounded-2xl bg-white p-3 shadow-xs dark:bg-slate-900 overflow-hidden">
            {/* Search Bar + Single Tools Dropdown Menu */}
            <div className="relative w-full mb-2 pt-0.5 px-0.5 flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Tìm kiếm cuộc trao đổi..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl bg-slate-100/80 dark:bg-slate-800 py-1.5 pl-7 pr-6 text-xs outline-none text-slate-700 placeholder:text-slate-400 dark:text-white transition focus:bg-white dark:focus:bg-slate-700/80 focus:ring-1 focus:ring-blue-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-[10px] font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Single Tools Dropdown Menu for Productive Roles */}
              {isProductiveRole && (
                <div className="relative" ref={toolsMenuRef}>
                  <button
                    type="button"
                    onClick={() => setShowToolsMenu((prev) => !prev)}
                    className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer ${
                      showToolsMenu || isAutoAwayActiveNow
                        ? 'bg-blue-50 text-[#0066ff] border-blue-200 dark:bg-slate-800 dark:border-blue-600'
                        : 'bg-slate-100 hover:bg-slate-200/80 text-slate-600 border-slate-200/70 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                    }`}
                    title="Cài đặt & Tiện ích hội thoại"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {isAutoAwayActiveNow && (
                      <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900" />
                    )}
                  </button>

                  {showToolsMenu && (
                    <div className="absolute right-0 top-full mt-1.5 w-52 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-lg py-1 z-50 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setShowToolsMenu(false);
                          handleOpenCreateQuickReply();
                        }}
                        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer text-left"
                      >
                        <Zap className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        <span className="flex-1 font-medium">Mẫu trả lời nhanh</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                          {quickReplies.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowToolsMenu(false);
                          handleOpenAutoAwayModal();
                        }}
                        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer text-left"
                      >
                        <Moon className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                        <span className="flex-1 font-medium">
                          {isAutoAwayActiveNow
                            ? 'Đang bật vắng mặt'
                            : autoAwaySettings?.schedule_enabled
                            ? 'Hẹn giờ vắng mặt'
                            : 'Tin vắng mặt'}
                        </span>
                        {isAutoAwayActiveNow && (
                          <span className="h-2 w-2 rounded-full bg-amber-500" />
                        )}
                      </button>

                      <div className="border-t border-slate-100 dark:border-slate-700 my-1" />

                      <button
                        type="button"
                        onClick={() => {
                          setShowToolsMenu(false);
                          loadConversations();
                        }}
                        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer text-left"
                      >
                        <RotateCw className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                        <span className="flex-1 font-medium">Làm mới danh sách</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Segmented Control for ORGANIZER: Tất cả | Khách | Đối tác */}
            {currentRole === 'ORGANIZER' && (
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <button
                  type="button"
                  onClick={() => handleSelectRoleTarget('all')}
                  className={`py-1 px-1.5 rounded-lg text-center transition flex items-center justify-center gap-1 cursor-pointer ${
                    roleTargetTab === 'all'
                      ? 'bg-white dark:bg-slate-700 text-[#0066ff] dark:text-white shadow-2xs font-bold'
                      : 'hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>Tất cả</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectRoleTarget('attendee')}
                  className={`py-1 px-1.5 rounded-lg text-center transition flex items-center justify-center gap-1 cursor-pointer ${
                    roleTargetTab === 'attendee'
                      ? 'bg-white dark:bg-slate-700 text-[#0066ff] dark:text-white shadow-2xs font-bold'
                      : 'hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>Khách</span>
                  {attendeeUnreadCount > 0 && (
                    <span className="h-3.5 min-w-[14px] px-1 rounded-full text-[9px] font-bold bg-red-500 text-white flex items-center justify-center">
                      {attendeeUnreadCount > 99 ? '99+' : attendeeUnreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectRoleTarget('vendor')}
                  className={`py-1 px-1.5 rounded-lg text-center transition flex items-center justify-center gap-1 cursor-pointer ${
                    roleTargetTab === 'vendor'
                      ? 'bg-white dark:bg-slate-700 text-[#0066ff] dark:text-white shadow-2xs font-bold'
                      : 'hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>Đối tác</span>
                  {vendorUnreadCount > 0 && (
                    <span className="h-3.5 min-w-[14px] px-1 rounded-full text-[9px] font-bold bg-blue-600 text-white flex items-center justify-center">
                      {vendorUnreadCount > 99 ? '99+' : vendorUnreadCount}
                    </span>
                  )}
                </button>
              </div>
            )}

            {/* Single Horizontal Unified Filter Chips Row */}
            <div className="flex items-center gap-1.5 px-0.5 mb-2 overflow-x-auto no-scrollbar">
              {/* Chip: Chưa đọc */}
              <button
                type="button"
                onClick={() => setOnlyUnread(!onlyUnread)}
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer border flex items-center gap-1 ${
                  onlyUnread
                    ? 'bg-[#0066ff] text-white border-[#0066ff] shadow-2xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300 hover:text-[#0066ff] dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700'
                }`}
              >
                <span>Chưa đọc</span>
                {totalUnreadInSegment > 0 && (
                  <span className={`h-3.5 min-w-[14px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center ${
                    onlyUnread ? 'bg-white text-[#0066ff]' : 'bg-red-500 text-white'
                  }`}>
                    {totalUnreadInSegment > 99 ? '99+' : totalUnreadInSegment}
                  </span>
                )}
              </button>

              {/* Chip: Đã ghim */}
              <button
                type="button"
                onClick={() => setOnlyPinned(!onlyPinned)}
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer border flex items-center gap-1 ${
                  onlyPinned
                    ? 'bg-[#0066ff] text-white border-[#0066ff] shadow-2xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300 hover:text-[#0066ff] dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700'
                }`}
              >
                <span>Đã ghim</span>
              </button>

              {/* Contextual Chips */}
              {roleTargetTab === 'vendor' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setSubFilterChip(subFilterChip === 'inquiry' ? null : 'inquiry')}
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer border ${
                      subFilterChip === 'inquiry'
                        ? 'bg-[#0066ff] text-white border-[#0066ff] shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300 hover:text-[#0066ff] dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Đang trao đổi
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubFilterChip(subFilterChip === 'booked' ? null : 'booked')}
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer border ${
                      subFilterChip === 'booked'
                        ? 'bg-[#0066ff] text-white border-[#0066ff] shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300 hover:text-[#0066ff] dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Đã đặt cọc
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setSubFilterChip(subFilterChip === 'open' ? null : 'open')}
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer border ${
                      subFilterChip === 'open'
                        ? 'bg-[#0066ff] text-white border-[#0066ff] shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300 hover:text-[#0066ff] dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Chưa xử lý
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubFilterChip(subFilterChip === 'pre_sale' ? null : 'pre_sale')}
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer border ${
                      subFilterChip === 'pre_sale'
                        ? 'bg-[#0066ff] text-white border-[#0066ff] shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300 hover:text-[#0066ff] dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Hỏi trước mua
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubFilterChip(subFilterChip === 'ticket_holder' ? null : 'ticket_holder')}
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer border ${
                      subFilterChip === 'ticket_holder'
                        ? 'bg-[#0066ff] text-white border-[#0066ff] shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300 hover:text-[#0066ff] dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Đã mua vé
                  </button>
                </>
              )}
            </div>

            {/* Conversation Items List */}
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5 no-scrollbar">
              {showAiEntry && roleTargetTab === 'all' && <AiChatTabEntry active={aiOpen} onSelect={handleSelectAi} />}
              {isLoadingList && conversations.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <RotateCw className="h-6 w-6 mx-auto mb-2 animate-spin text-[#0066ff]" />
                  <p className="text-xs font-medium">Đang tải dữ liệu hội thoại...</p>
                </div>
              ) : listError && conversations.length === 0 ? (
                <div className="py-10 px-4 text-center text-slate-500 space-y-2">
                  <AlertCircle className="h-7 w-7 mx-auto text-red-500" />
                  <p className="text-xs font-medium">{listError}</p>
                  <button
                    type="button"
                    onClick={loadConversations}
                    className="px-3 py-1.5 rounded-lg bg-[#0066ff] text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                  >
                    Thử lại
                  </button>
                </div>
              ) : filteredConversations.length === 0 ? (
                <div className="py-10 px-4 text-center text-slate-400 space-y-2">
                  <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-30 text-[#0066ff]" />
                  <p className="text-xs font-medium">
                    {onlyUnread
                      ? 'Không có cuộc trò chuyện chưa đọc nào'
                      : onlyPinned
                      ? 'Chưa có cuộc trò chuyện nào được ghim'
                      : subFilterChip === 'open'
                      ? 'Không có yêu cầu hỗ trợ sự kiện nào đang chờ xử lý'
                      : subFilterChip === 'pre_sale'
                      ? 'Chưa có câu hỏi tư vấn trước khi mua vé nào'
                      : subFilterChip === 'ticket_holder'
                      ? 'Chưa có hội thoại nào từ khách đã mua vé'
                      : subFilterChip === 'inquiry'
                      ? 'Chưa có đối tác nào đang trao đổi'
                      : subFilterChip === 'booked'
                      ? 'Chưa có hợp đồng nào đã đặt cọc'
                      : roleTargetTab === 'attendee'
                      ? 'Chưa có cuộc trò chuyện nào với khách tham gia'
                      : roleTargetTab === 'vendor'
                      ? 'Chưa có cuộc trò chuyện nào với đối tác cung cấp'
                      : 'Chưa có cuộc trò chuyện nào'}
                  </p>
                  {hasMoreConversations && (
                    <button
                      type="button"
                      onClick={handleLoadMoreConversations}
                      disabled={isLoadingMoreConversations}
                      className="mt-2 w-full rounded-xl border border-slate-200 dark:border-slate-800 py-1.5 text-xs font-semibold text-[#0066ff] hover:bg-blue-50 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      {isLoadingMoreConversations ? 'Đang tải thêm...' : 'Tải thêm hội thoại'}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {filteredConversations.map((conv) => {
                    const isActive = !aiOpen && conv.id === activeConvId;

                    return (
                      <div
                        key={conv.id}
                        onClick={() => handleSelectConv(conv.id)}
                        className={`group relative flex items-center gap-2.5 rounded-xl p-2.5 cursor-pointer transition-all border ${
                          isActive
                            ? 'bg-blue-50/90 border-[#0066ff]/40 shadow-xs dark:bg-blue-950/40 dark:border-blue-700/60'
                            : 'bg-white border-transparent hover:bg-slate-50/90 hover:border-slate-200/80 dark:bg-slate-900 dark:border-transparent dark:hover:bg-slate-800/60'
                        }`}
                      >
                        {/* Active Indicator Bar on Left */}
                        {isActive && (
                          <span className="absolute left-0 top-2 bottom-2 w-1 bg-[#0066ff] rounded-r-full" />
                        )}

                        <div className="relative shrink-0">
                          <img
                            src={conv.partnerAvatar}
                            alt={conv.partnerName}
                            className="h-10 w-10 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                          />
                          {conv.partnerOnline && (
                            <span
                              className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900"
                              title="Đang trực tuyến"
                            />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <h4 className="text-xs font-bold truncate text-slate-900 dark:text-white">
                                {conv.partnerName}
                              </h4>
                              {conv.isPinned && (
                                <Pin className="h-3 w-3 shrink-0 -rotate-45 text-[#0066ff] fill-[#0066ff]" />
                              )}
                              {conv.muted && (
                                <BellOff className="h-3 w-3 shrink-0 text-slate-400" />
                              )}
                            </div>
                            <span className="text-[10px] shrink-0 text-slate-400 font-medium">
                              {conv.lastMessageTime}
                            </span>
                          </div>

                          {/* Context subtitle / Badge */}
                          <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                            {conv.partnerBadge === 'TICKET_HOLDER' && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md shrink-0 bg-emerald-50 text-emerald-700 border border-emerald-200/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                                Đã mua vé
                              </span>
                            )}
                            {conv.partnerBadge === 'PRE_SALE' && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md shrink-0 bg-amber-50 text-amber-700 border border-amber-200/60 dark:bg-amber-950/60 dark:text-amber-300">
                                Hỏi trước mua
                              </span>
                            )}
                            {conv.contextType === 'EVENT' && conv.handlingStatus === 'RESOLVED' && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md shrink-0 bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border border-slate-200">
                                Đã giải quyết
                              </span>
                            )}
                            {conv.contextType === 'EVENT' && conv.handlingStatus === 'OPEN' && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md shrink-0 bg-rose-50 text-rose-700 border border-rose-200/60 dark:bg-rose-950/60 dark:text-rose-300">
                                Chưa xử lý
                              </span>
                            )}
                            {(conv.contextType === 'SERVICE' || conv.contextType === 'BOOKING') && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md shrink-0 bg-blue-50 text-blue-700 border border-blue-200/60 dark:bg-blue-950/60 dark:text-blue-300">
                                {conv.contractStatus || 'Dịch vụ'}
                              </span>
                            )}
                            {conv.title && (
                              <span className="text-[10px] truncate text-slate-500 dark:text-slate-400">
                                {conv.title}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-1.5 mt-0.5">
                            <p
                              className={`text-[11px] truncate flex-1 ${
                                typingByConv[conv.id]
                                  ? 'text-[#0066ff] dark:text-blue-400 italic font-medium'
                                  : conv.unreadCount > 0
                                  ? 'font-semibold text-slate-900 dark:text-slate-100'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {typingByConv[conv.id] ? 'Đang nhập tin nhắn...' : conv.lastMessageSnippet}
                            </p>

                            <div className="shrink-0 flex items-center gap-1">
                              {conv.unreadCount > 0 && (
                                <span className="min-w-[18px] h-4.5 px-1 rounded-full bg-[#0066ff] text-white text-[10px] font-bold flex items-center justify-center">
                                  {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={(e) => handleTogglePin(conv.id, e)}
                                className={`p-1 rounded-lg transition cursor-pointer ${
                                  conv.isPinned
                                    ? 'text-[#0066ff] hover:bg-blue-50 dark:hover:bg-slate-800'
                                    : 'text-slate-300 hover:text-slate-600 opacity-0 group-hover:opacity-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                                title={conv.isPinned ? 'Bỏ ghim cuộc trò chuyện' : 'Ghim cuộc trò chuyện'}
                              >
                                <Pin className={`h-3.5 w-3.5 -rotate-45 ${conv.isPinned ? 'fill-current' : ''}`} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {hasMoreConversations && (
                    <div className="pt-2 pb-1 text-center">
                      <button
                        type="button"
                        onClick={handleLoadMoreConversations}
                        disabled={isLoadingMoreConversations}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 py-1.5 text-xs font-semibold text-[#0066ff] hover:bg-blue-50 dark:hover:bg-slate-800 transition cursor-pointer"
                      >
                        {isLoadingMoreConversations ? 'Đang tải thêm...' : 'Tải thêm hội thoại'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* ======================================================== */}
          {/* COLUMN 2: CENTER MAIN CHAT STREAM                        */}
          {/* ======================================================== */}
          <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
            {aiOpen ? (
              <AiConversationPanel
                variant="tab"
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden"
              />
            ) : !activeConversation ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-blue-50 text-[#0066ff] mb-4">
                  <MessageSquare className="h-8 w-8" />
                </div>
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  Chưa có cuộc trò chuyện nào
                </h3>
                <p className="mt-1 text-xs text-slate-500 max-w-sm">
                  {currentRole === 'VENDOR'
                    ? 'Khi Ban Tổ Chức liên hệ tư vấn hoặc đặt thuê dịch vụ của bạn, cuộc trao đổi sẽ hiển thị tại đây.'
                    : currentRole === 'ATTENDEE'
                    ? 'Bạn có thể bấm "Liên hệ Ban tổ chức" tại trang chi tiết sự kiện hoặc trang Vé của tôi để được hỗ trợ trực tiếp.'
                    : 'Hãy chọn dịch vụ sự kiện từ Chợ Dịch Vụ hoặc tiếp nhận câu hỏi từ Khách tham gia sự kiện tại đây.'}
                </p>
                <button
                  type="button"
                  onClick={loadConversations}
                  className="mt-4 px-4 py-2 rounded-xl bg-[#0066ff] text-white text-xs font-bold hover:bg-blue-700 transition cursor-pointer"
                >
                  Làm mới dữ liệu
                </button>
              </div>
            ) : (
              <>
                {/* Floating Top Chat Card */}
                <div className="flex h-14 items-center justify-between rounded-2xl bg-white px-5 shadow-xs dark:bg-slate-900 mb-2 shrink-0">
                  <div
                    className="flex items-center gap-3 cursor-pointer hover:opacity-85 transition min-w-0"
                    onClick={() => setIsDetailSidebarOpen(!isDetailSidebarOpen)}
                    title="Bấm để xem thông tin chi tiết cuộc trò chuyện"
                  >
                    <div className="relative shrink-0">
                      <img
                        src={activeConversation.partnerAvatar}
                        alt={activeConversation.partnerName}
                        className="h-10 w-10 rounded-full object-cover ring-2 ring-slate-100"
                      />
                      {activeConversation.partnerOnline && (
                        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {activeConversation.partnerName}
                        </h3>
                        {activeConversation.contextType === 'EVENT' && activeConversation.partnerBadge && (
                          <span
                            className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              activeConversation.partnerBadge === 'TICKET_HOLDER'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            <Ticket className="h-3 w-3" />
                            {activeConversation.partnerBadge === 'TICKET_HOLDER'
                              ? `Đã mua vé${activeConversation.registrationCode ? ` (${activeConversation.registrationCode})` : ''}`
                              : 'Hỏi trước mua'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        <span
                          className={`shrink-0 ${
                            typingByConv[activeConversation.id]
                              ? 'text-[#0066ff] dark:text-blue-400 font-semibold italic'
                              : activeConversation.partnerOnline
                              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                              : 'text-slate-400'
                          }`}
                        >
                          {typingByConv[activeConversation.id]
                            ? 'Đang nhập tin nhắn...'
                            : activeConversation.partnerOnline
                            ? 'Đang hoạt động'
                            : formatLastSeen(activeConversation.partnerLastSeenAt)}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700 shrink-0">•</span>
                        <span className="truncate">
                          {activeConversation.servicePackage || activeConversation.eventName}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Action Buttons */}
                  <div className="flex items-center gap-1.5 text-slate-500 shrink-0">
                    {currentRole === 'ORGANIZER' && activeConversation.contextType === 'EVENT' && (
                      <button
                        type="button"
                        disabled={isUpdatingHandlingStatus}
                        onClick={() =>
                          handleUpdateHandlingStatus(
                            activeConversation.handlingStatus === 'RESOLVED' ? 'OPEN' : 'RESOLVED'
                          )
                        }
                        className={`hidden sm:inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold transition cursor-pointer border ${
                          activeConversation.handlingStatus === 'RESOLVED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-[#0066ff] hover:text-white hover:border-[#0066ff] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                        }`}
                        title={
                          activeConversation.handlingStatus === 'RESOLVED'
                            ? 'Bấm để mở lại yêu cầu hỗ trợ'
                            : 'Đánh dấu yêu cầu hỗ trợ này đã được giải quyết'
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          {activeConversation.handlingStatus === 'RESOLVED'
                            ? 'Đã giải quyết'
                            : 'Đánh dấu Đã giải quyết'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleMute(activeConversation.id)}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition cursor-pointer ${
                        activeConversation.muted
                          ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                          : 'hover:bg-slate-100 hover:text-[#0066ff] dark:hover:bg-slate-800'
                      }`}
                      title={activeConversation.muted ? 'Đang tắt thông báo (Bấm để bật)' : 'Tắt thông báo hội thoại'}
                    >
                      {activeConversation.muted ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsDetailSidebarOpen(!isDetailSidebarOpen)}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition cursor-pointer ${
                        isDetailSidebarOpen
                          ? 'bg-blue-50 text-[#0066ff] dark:bg-blue-950/60 dark:text-blue-400'
                          : 'hover:bg-slate-100 hover:text-[#0066ff] dark:hover:bg-slate-800'
                      }`}
                      title={isDetailSidebarOpen ? 'Đóng thông tin chi tiết' : 'Xem thông tin chi tiết'}
                    >
                      <PanelRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Prominent Archived / Frozen Conversation Banner */}
                {activeConversation.isArchived && (
                  <div className="mb-2 flex items-center justify-between gap-3 rounded-xl bg-slate-800 text-white dark:bg-slate-800/95 border border-slate-700 px-4 py-2.5 text-xs shadow-xs shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Lock className="h-4 w-4 text-amber-400 shrink-0" />
                      <span className="font-semibold">
                        Hội thoại đã đóng băng/lưu trữ — Chỉ cho phép đọc. Mọi lịch sử tin nhắn vẫn được giữ nguyên để đối chiếu.
                      </span>
                    </div>
                  </div>
                )}

                {/* 24h Vendor SLA Countdown / Status Progress Bar */}
                {effectiveSla && !activeConversation.isArchived && (
                  <div
                    className={`mb-2 rounded-xl px-4 py-2 text-xs border shrink-0 ${
                      effectiveSla.status === 'PENDING'
                        ? effectiveSla.percentRemaining <= 25
                          ? 'bg-red-50/90 border-red-200 text-red-900 dark:bg-red-950/50 dark:border-red-800 dark:text-red-200'
                          : 'bg-indigo-50/90 border-indigo-200 text-indigo-950 dark:bg-indigo-950/50 dark:border-indigo-800 dark:text-indigo-200'
                        : effectiveSla.status === 'EXPIRED_UNANSWERED' || effectiveSla.status === 'RESPONDED_LATE'
                        ? 'bg-amber-50/90 border-amber-200 text-amber-900 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-200'
                        : 'bg-emerald-50/80 border-emerald-200/80 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800/60 dark:text-emerald-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        {effectiveSla.status === 'PENDING' ? (
                          <span className="font-semibold truncate">
                            {currentRole === 'VENDOR'
                              ? `Cam kết SLA 24h: Vui lòng phản hồi yêu cầu tư vấn của BTC trong ${effectiveSla.hoursLeft} giờ ${effectiveSla.minsLeft} phút nữa để giữ điểm uy tín.`
                              : `Cam kết SLA 24h: Nhà cung cấp có ${effectiveSla.hoursLeft} giờ ${effectiveSla.minsLeft} phút còn lại để phản hồi yêu cầu đầu tiên của bạn.`}
                          </span>
                        ) : effectiveSla.status === 'EXPIRED_UNANSWERED' ? (
                          <span className="font-semibold truncate">
                            Đã quá hạn cam kết phản hồi SLA 24h cho tin nhắn mở đầu (chưa có phản hồi từ Nhà cung cấp).
                          </span>
                        ) : effectiveSla.status === 'RESPONDED_LATE' ? (
                          <span className="font-semibold truncate">
                            Phản hồi trễ hạn SLA 24h: Nhà cung cấp đã trả lời sau thời hạn 24 giờ
                            {effectiveSla.responseMinutes ? ` (sau ${effectiveSla.responseMinutes} phút)` : ''}.
                          </span>
                        ) : (
                          <span className="font-semibold truncate">
                            Đạt chuẩn SLA 24h: Nhà cung cấp đã phản hồi tin nhắn đầu tiên đúng hạn
                            {effectiveSla.responseMinutes ? ` (trong ${effectiveSla.responseMinutes} phút)` : ''}.
                          </span>
                        )}
                      </div>
                      {effectiveSla.status === 'PENDING' && (
                        <span className="text-[11px] font-black shrink-0">
                          Còn {effectiveSla.hoursLeft}h {effectiveSla.minsLeft}p ({effectiveSla.percentRemaining}%)
                        </span>
                      )}
                    </div>
                    {effectiveSla.status === 'PENDING' && (
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/80 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            effectiveSla.percentRemaining <= 25
                              ? 'bg-red-500'
                              : effectiveSla.percentRemaining <= 50
                              ? 'bg-amber-500'
                              : 'bg-[#0066ff]'
                          }`}
                          style={{ width: `${effectiveSla.percentRemaining}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Anti-Disintermediation / Escrow or Event Support Protection Banner */}
                {(!activeConversation.contactUnlocked || maskedWarningBanner) && (
                  <div
                    className={`mb-2 flex items-center justify-between gap-3 rounded-xl px-4 py-2 text-xs border shrink-0 ${
                      maskedWarningBanner
                        ? 'bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-200'
                        : 'bg-blue-50/80 border-blue-200/80 text-slate-700 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {maskedWarningBanner ? (
                        <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
                      ) : (
                        <ShieldCheck className="h-4 w-4 text-[#0066ff] shrink-0" />
                      )}
                      <span className="leading-snug">
                        {maskedWarningBanner
                          ? 'Cảnh báo: Thông tin liên hệ (SĐT, Email, Zalo, chuyển khoản ngoài) đã được hệ thống tự động ẩn để bảo vệ quyền lợi giao dịch trên sàn.'
                          : activeConversation.contextType === 'EVENT'
                          ? activeConversation.partnerBadge === 'PRE_SALE'
                            ? 'Kênh Tư Vấn Sự Kiện: Khách hỏi trước khi mua vé có thể gửi tối đa 3 tin nhắn liên tiếp trước khi Ban Tổ Chức phản hồi.'
                            : 'Kênh Hỗ Trợ Vé Chính Thức: Mọi trao đổi với Ban Tổ Chức được lưu vết để đảm bảo quyền lợi tham gia sự kiện.'
                          : 'Bảo vệ giao dịch Escrow: Vui lòng không chia sẻ SĐT/Email/Zalo cá nhân trước khi đơn đặt dịch vụ được xác nhận đặt cọc.'}
                      </span>
                    </div>
                    {maskedWarningBanner && (
                      <button
                        type="button"
                        onClick={() => setMaskedWarningBanner(false)}
                        className="text-amber-700 hover:text-amber-900 p-0.5 cursor-pointer shrink-0"
                        title="Đóng cảnh báo"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {/* Chat Messages Container */}
                <div
                  ref={messagesContainerRef}
                  onScroll={handleMessagesScroll}
                  className="flex-1 overflow-y-auto rounded-2xl p-4 sm:p-5 space-y-3.5 no-scrollbar bg-transparent"
                >
                  {/* Load older messages button */}
                  {activeConversation.hasMoreOlder && (
                    <div className="text-center pb-2">
                      <button
                        type="button"
                        onClick={handleLoadOlderMessages}
                        disabled={isLoadingOlderMessages}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-1 text-[11px] font-semibold text-[#0066ff] shadow-2xs hover:bg-blue-50 transition cursor-pointer"
                      >
                        {isLoadingOlderMessages && <RotateCw className="h-3 w-3 animate-spin" />}
                        <span>{isLoadingOlderMessages ? 'Đang tải tin nhắn cũ...' : 'Tải tin nhắn cũ hơn'}</span>
                      </button>
                    </div>
                  )}

                  {isLoadingMessages && (!activeConversation.messages || activeConversation.messages.length === 0) ? (
                    <div className="py-16 text-center text-slate-400">
                      <RotateCw className="h-6 w-6 mx-auto mb-2 animate-spin text-[#0066ff]" />
                      <p className="text-xs font-medium">Đang tải lịch sử tin nhắn...</p>
                    </div>
                  ) : (activeConversation.messages || []).length === 0 ? (
                    <div className="py-16 text-center text-slate-400">
                      <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-30 text-[#0066ff]" />
                      <p className="text-xs font-medium">
                        Hãy gửi tin nhắn đầu tiên để bắt đầu cuộc trao đổi với {activeConversation.partnerName}.
                      </p>
                    </div>
                  ) : (
                    (activeConversation.messages || []).map((msg) => {
                      if (msg.sender === 'system' || msg.kind === 'SYSTEM') {
                        return (
                          <div key={msg.id} className="flex justify-center my-2">
                            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 px-3.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shadow-2xs">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span>{msg.text}</span>
                            </div>
                          </div>
                        );
                      }

                      const isMe = msg.sender === 'me';
                      const isAutoAway = Boolean(msg.isAutoAway || msg.kind === 'AUTO_AWAY');
                      const isRedacted = msg.moderationStatus === 'REDACTED';
                      const isMasked = msg.moderationStatus === 'MASKED';
                      const isFailed = msg.deliveryStatus === 'failed';
                      const isSending = msg.deliveryStatus === 'sending';
                      const isReadByPartner =
                        isMe &&
                        !isFailed &&
                        !isSending &&
                        Number.isFinite(msg.seq) &&
                        msg.seq <= (activeConversation.partnerReadSeq || 0);

                      return (
                        <div
                          key={msg.clientMessageId || msg.id}
                          className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                        >
                          <div className={`flex items-end gap-2.5 max-w-xl ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                            {!isMe && (
                              <img
                                src={activeConversation.partnerAvatar}
                                alt={activeConversation.partnerName}
                                className="h-8 w-8 rounded-full object-cover shrink-0 mb-5"
                              />
                            )}

                            <div className="space-y-1">
                              <div
                                className={`rounded-2xl p-3.5 text-xs sm:text-sm shadow-xs ${
                                  isRedacted
                                    ? 'bg-slate-100 text-slate-500 italic border border-slate-200 dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-700'
                                    : isAutoAway
                                    ? isMe
                                      ? 'bg-indigo-600 text-white rounded-br-xs border border-indigo-400/40'
                                      : 'bg-amber-50/90 text-slate-800 dark:bg-slate-800 dark:text-slate-100 rounded-bl-xs border border-amber-200 dark:border-amber-800/60'
                                    : isMe
                                    ? isFailed
                                      ? 'bg-red-600 text-white rounded-br-xs'
                                      : 'bg-[#0066ff] text-white rounded-br-xs'
                                    : 'bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-bl-xs border border-slate-100 dark:border-slate-800'
                                }`}
                              >
                                {isAutoAway && !isRedacted && (
                                  <div
                                    className={`mb-2 pb-1.5 border-b flex items-center justify-between gap-2 text-[10px] font-bold ${
                                      isMe
                                        ? 'border-indigo-400/40 text-indigo-100'
                                        : 'border-amber-200/80 dark:border-slate-700 text-amber-700 dark:text-amber-400'
                                    }`}
                                  >
                                    <span className="inline-flex items-center gap-1">
                                      <Moon className="h-3 w-3 shrink-0" />
                                      <span>Tin nhắn tự động khi vắng mặt</span>
                                    </span>
                                    {isMe &&
                                      currentRole === 'VENDOR' &&
                                      ['SERVICE', 'BOOKING', 'RFP'].includes(activeConversation.contextType) && (
                                        <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[9px] font-semibold">
                                          Chưa dừng SLA 24h
                                        </span>
                                      )}
                                  </div>
                                )}
                                {!isRedacted && msg.attachment && (
                                  <div className="mb-2">
                                    {msg.attachment.isImage && msg.attachment.downloadUrl ? (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenAttachment(msg)}
                                        className="block overflow-hidden rounded-xl border border-white/20 hover:opacity-95 transition cursor-pointer text-left"
                                        title={`Xem ảnh gốc: ${msg.attachment.fileName}`}
                                      >
                                        <img
                                          src={msg.attachment.downloadUrl}
                                          alt={msg.attachment.fileName}
                                          className="max-h-60 w-auto max-w-full object-cover rounded-xl"
                                        />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenAttachment(msg)}
                                        className={`flex items-center gap-2.5 rounded-xl p-2.5 w-full text-left transition cursor-pointer border ${
                                          isMe
                                            ? 'bg-white/15 border-white/25 hover:bg-white/25 text-white'
                                            : 'bg-slate-50 border-slate-200/80 hover:bg-slate-100 text-slate-800 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100'
                                        }`}
                                      >
                                        <div
                                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                                            isMe
                                              ? 'bg-white/20 text-white'
                                              : 'bg-blue-50 text-[#0066ff] dark:bg-blue-950/60 dark:text-blue-400'
                                          }`}
                                        >
                                          <FileText className="h-4.5 w-4.5" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                          <p className="text-xs font-bold truncate">{msg.attachment.fileName}</p>
                                          <p
                                            className={`text-[10px] ${
                                              isMe ? 'text-blue-100' : 'text-slate-400 dark:text-slate-400'
                                            }`}
                                          >
                                            {formatFileSize(msg.attachment.sizeBytes)}
                                          </p>
                                        </div>
                                        <Download className="h-4 w-4 shrink-0 opacity-80" />
                                      </button>
                                    )}
                                  </div>
                                )}

                                {(msg.text || isRedacted) && (
                                  <p className="leading-relaxed whitespace-pre-wrap break-words">{msg.text}</p>
                                )}

                                {isMasked && (
                                  <div
                                    className={`mt-2 pt-1.5 border-t flex items-center gap-1.5 text-[10px] font-medium ${
                                      isMe
                                        ? 'border-blue-400/40 text-amber-200'
                                        : 'border-slate-200 dark:border-slate-700 text-amber-600 dark:text-amber-400'
                                    }`}
                                  >
                                    <ShieldAlert className="h-3 w-3 shrink-0" />
                                    <span>Một phần thông tin liên hệ đã được ẩn theo chính sách bảo vệ giao dịch qua sàn</span>
                                  </div>
                                )}
                              </div>

                              {/* Timestamp & Delivery / Read Status / Report Action */}
                              <div className={`flex items-center gap-2 px-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
                                <span className={`text-[10px] ${isFailed ? 'text-red-500 font-semibold' : 'text-slate-400'}`}>
                                  {msg.kind === 'ATTACHMENT' && isSending && Number.isFinite(msg.uploadProgress)
                                    ? `Đang tải lên ${msg.uploadProgress}%` : msg.time}
                                </span>
                                {!isMe && !isRedacted && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenReportModal(msg)}
                                    className="inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition cursor-pointer"
                                    title="Báo cáo tin nhắn vi phạm"
                                  >
                                    <Flag className="h-2.5 w-2.5" />
                                    <span>Báo cáo</span>
                                  </button>
                                )}
                                {isMe && !isFailed && !isSending && (
                                  <span
                                    className={`inline-flex items-center gap-0.5 text-[10px] font-medium ${
                                      isReadByPartner ? 'text-[#0066ff] dark:text-blue-400' : 'text-slate-400'
                                    }`}
                                    title={isReadByPartner ? 'Đối tác đã xem tin nhắn này' : 'Đã gửi'}
                                  >
                                    {isReadByPartner ? (
                                      <>
                                        <CheckCheck className="h-3 w-3 shrink-0" />
                                        <span>Đã xem</span>
                                      </>
                                    ) : (
                                      <>
                                        <Check className="h-3 w-3 shrink-0" />
                                        <span>Đã gửi</span>
                                      </>
                                    )}
                                  </span>
                                )}
                                {isFailed && (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleRetryMessage(msg)}
                                      className="text-[10px] font-bold text-[#0066ff] hover:underline cursor-pointer"
                                    >
                                      Gửi lại
                                    </button>
                                    {msg.kind === 'ATTACHMENT' && (
                                      <>
                                        <span className="text-[10px] text-slate-300 dark:text-slate-600">•</span>
                                        <button
                                          type="button"
                                          onClick={() => handleRestoreFailedMessage(msg)}
                                          className="text-[10px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
                                          title="Đưa tệp và ghi chú về khung soạn thảo"
                                        >
                                          Sửa lại
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {typingByConv[activeConversation.id] && (
                    <div className="flex items-end gap-2.5">
                      <img
                        src={activeConversation.partnerAvatar}
                        alt={activeConversation.partnerName}
                        className="h-7 w-7 rounded-full object-cover shrink-0"
                      />
                      <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-xs bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400 shadow-xs">
                        <span className="flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#0066ff] animate-bounce" />
                          <span className="h-1.5 w-1.5 rounded-full bg-[#0066ff] animate-bounce [animation-delay:150ms]" />
                          <span className="h-1.5 w-1.5 rounded-full bg-[#0066ff] animate-bounce [animation-delay:300ms]" />
                        </span>
                        <span className="text-[11px] italic">{activeConversation.partnerName} đang nhập...</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Chat Composer Container */}
                {activeConversation.isArchived ? (
                  <div className="rounded-2xl bg-slate-100 dark:bg-slate-900 p-3.5 text-center border border-slate-200/80 dark:border-slate-800 shrink-0 flex items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-semibold">
                    <Lock className="h-4 w-4 text-slate-500 shrink-0" />
                    <span>Hội thoại đã đóng băng/lưu trữ — Chỉ cho phép đọc</span>
                  </div>
                ) : activeConversation.blockStatus?.blockedByMe || activeConversation.blockStatus?.blockedByPartner ? (
                  <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 p-3.5 text-center border border-red-200 dark:border-red-800/70 shrink-0 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300 font-semibold">
                    <div className="flex items-center gap-2 min-w-0">
                      <Ban className="h-4 w-4 text-red-500 shrink-0" />
                      <span>
                        {activeConversation.blockStatus?.blockedByMe
                          ? `Bạn đã chặn tin nhắn từ ${activeConversation.partnerName}. Bỏ chặn để tiếp tục trao đổi.`
                          : 'Không thể gửi tin nhắn vì đối tác đã tạm ngưng nhận liên lạc.'}
                      </span>
                    </div>
                    {activeConversation.blockStatus?.blockedByMe && (
                      <button
                        type="button"
                        disabled={isUpdatingBlock}
                        onClick={handleToggleBlockPartner}
                        className="rounded-xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-700 px-3 py-1 text-[11px] font-bold text-red-600 hover:bg-red-100 transition cursor-pointer shrink-0"
                      >
                        Bỏ chặn ngay
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white p-2.5 shadow-xs dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shrink-0 space-y-2">
                    {pendingAttachment && (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-blue-50/80 dark:bg-slate-800 px-3 py-1.5 text-xs border border-blue-200/70 dark:border-slate-700">
                        <div className="flex items-center gap-2 min-w-0">
                          <Paperclip className="h-3.5 w-3.5 text-[#0066ff] shrink-0" />
                          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {pendingAttachment.name}
                          </span>
                          <span className="text-[10px] text-slate-500 shrink-0">
                            ({formatFileSize(pendingAttachment.size)})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPendingAttachment(null)}
                          className="p-0.5 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                          title="Hủy tệp đính kèm"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    <div className="relative flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept={ALLOWED_ATTACHMENT_ACCEPT}
                        onChange={handleSelectAttachment}
                        className="hidden"
                      />

                      {/* File / Image Attachment Button */}
                      <button
                        type="button"
                        disabled={isUploadingAttachment}
                        onClick={() => fileInputRef.current?.click()}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#859ab5] hover:text-[#0066ff] hover:bg-blue-50 dark:text-slate-400 dark:hover:bg-slate-800 transition cursor-pointer shrink-0 disabled:opacity-40"
                        title="Đính kèm ảnh hoặc tài liệu (Tối đa 10MB)"
                      >
                        {isUploadingAttachment ? (
                          <RotateCw className="h-4 w-4 animate-spin text-[#0066ff]" />
                        ) : (
                          <Paperclip className="h-4.5 w-4.5" />
                        )}
                      </button>

                      {/* Quick Emoji Button */}
                      <button
                        type="button"
                        onClick={() => {
                          setShowEmojiPicker(!showEmojiPicker);
                          setShowQuickReplyPopover(false);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#859ab5] hover:text-amber-500 hover:bg-amber-50 dark:text-slate-400 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
                        title="Biểu tượng cảm xúc (Emoji)"
                      >
                        <Smile className="h-4.5 w-4.5" />
                      </button>

                      {/* Quick Replies Trigger Button (VENDOR & ORGANIZER) */}
                      {isProductiveRole && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowQuickReplyPopover((prev) => !prev);
                            setDismissedSlashPrefix(null);
                            setShowEmojiPicker(false);
                          }}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg transition cursor-pointer shrink-0 ${
                            isQuickReplyPopoverVisible
                              ? 'bg-amber-100 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400'
                              : 'text-[#859ab5] hover:text-amber-600 hover:bg-amber-50 dark:text-slate-400 dark:hover:bg-slate-800'
                          }`}
                          title="Mẫu trả lời nhanh (Hoặc gõ / ở đầu dòng)"
                        >
                          <Zap className="h-4.5 w-4.5" />
                        </button>
                      )}

                      <input
                        ref={composerInputRef}
                        type="text"
                        placeholder={
                          pendingAttachment
                            ? 'Nhập ghi chú kèm theo tệp (tùy chọn)...'
                            : isProductiveRole
                            ? 'Nhập tin nhắn hoặc gõ / để chèn mẫu trả lời nhanh...'
                            : 'Nhập nội dung tin nhắn trao đổi...'
                        }
                        value={inputMessage}
                        onChange={(e) => {
                          setDismissedSlashPrefix(null);
                          setQuickReplyHighlightIdx(0);
                          handleComposerChange(e.target.value);
                        }}
                        onKeyDown={handleKeyPress}
                        className="flex-1 bg-transparent text-xs sm:text-sm outline-none text-slate-700 placeholder:text-slate-400 dark:text-white px-2 py-1"
                      />

                      <button
                        type="button"
                        onClick={handleSendMessage}
                        disabled={isUploadingAttachment || (!inputMessage.trim() && !pendingAttachment)}
                        className="flex h-8 px-3.5 items-center justify-center gap-1.5 rounded-xl bg-[#0066ff] text-white text-xs font-semibold shadow-xs hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
                      >
                        <span>{isUploadingAttachment ? 'Đang tải...' : 'Gửi'}</span>
                        <Send className="h-3.5 w-3.5" />
                      </button>

                      {/* Quick Replies Popover (triggered by Zap button or typing /) */}
                      {isQuickReplyPopoverVisible && (
                        <div className="absolute bottom-full left-0 right-0 mb-2.5 rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200/90 dark:border-slate-700 overflow-hidden z-30">
                          <div className="flex items-center justify-between px-3.5 py-2 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                              <Zap className="h-3.5 w-3.5 text-amber-500" />
                              <span>Mẫu trả lời nhanh</span>
                              {slashToken ? (
                                <span className="rounded-md bg-blue-50 text-[#0066ff] dark:bg-blue-950/70 dark:text-blue-300 px-1.5 py-0.5 text-[10px]">
                                  /{slashToken}
                                </span>
                              ) : (
                                <span className="text-[10px] font-normal text-slate-400">
                                  (Chọn để điền vào ô soạn thảo — ↑↓ Enter)
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setShowQuickReplyPopover(false);
                                  handleOpenCreateQuickReply();
                                }}
                                className="text-[11px] font-semibold text-[#0066ff] hover:underline cursor-pointer"
                              >
                                Quản lý mẫu
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setShowQuickReplyPopover(false);
                                  setDismissedSlashPrefix(inputMessage);
                                }}
                                className="p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                                title="Đóng"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                            {isLoadingQuickReplies ? (
                              <div className="py-6 text-center text-xs text-slate-400">
                                Đang tải mẫu trả lời nhanh...
                              </div>
                            ) : filteredQuickReplies.length === 0 ? (
                              <div className="p-4 text-center space-y-2">
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {quickReplies.length === 0
                                    ? 'Bạn chưa có mẫu trả lời nhanh nào.'
                                    : `Không tìm thấy mẫu khớp với "/${slashToken || ''}".`}
                                </p>
                                {quickReplies.length === 0 && suggestedDefaults.length > 0 && (
                                  <button
                                    type="button"
                                    disabled={isSeedingQuickReplies}
                                    onClick={handleSeedDefaultQuickReplies}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0066ff] px-3 py-1.5 text-xs font-bold transition cursor-pointer"
                                  >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    <span>
                                      {isSeedingQuickReplies
                                        ? 'Đang nạp mẫu gợi ý...'
                                        : 'Nạp bộ mẫu gợi ý mặc định'}
                                    </span>
                                  </button>
                                )}
                              </div>
                            ) : (
                              filteredQuickReplies.map((item, idx) => {
                                const isHighlighted =
                                  idx ===
                                  Math.min(quickReplyHighlightIdx, filteredQuickReplies.length - 1);
                                return (
                                  <button
                                    key={item.id || item.shortcut}
                                    type="button"
                                    onClick={() => handleSelectQuickReply(item)}
                                    onMouseEnter={() => setQuickReplyHighlightIdx(idx)}
                                    className={`w-full text-left px-3.5 py-2.5 transition cursor-pointer flex items-start justify-between gap-3 ${
                                      isHighlighted
                                        ? 'bg-blue-50/90 dark:bg-slate-800'
                                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <div className="flex items-center gap-2">
                                        <span className="rounded-md bg-slate-100 dark:bg-slate-700 px-1.5 py-0.5 text-[10px] font-mono font-bold text-[#0066ff] dark:text-blue-300">
                                          /{item.shortcut}
                                        </span>
                                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                          {item.title}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                                        {item.body}
                                      </p>
                                    </div>
                                    <span className="text-[10px] font-semibold text-[#0066ff] shrink-0 pt-0.5">
                                      Chèn ↵
                                    </span>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}

                      {showEmojiPicker && (
                        <div className="absolute bottom-full left-0 mb-2 flex items-center gap-1 rounded-2xl bg-white p-2 shadow-xl border border-slate-100 dark:bg-slate-800 dark:border-slate-700 z-30">
                          {QUICK_EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                handleComposerChange(inputMessage + em);
                                setShowEmojiPicker(false);
                              }}
                              className="rounded-lg p-1.5 text-base hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* ======================================================== */}
          {/* COLUMN 3: RIGHT COLLAPSIBLE SIDEBAR                      */}
          {/* ======================================================== */}
          {isDetailSidebarOpen && !aiOpen && activeConversation && (
            <div className="flex w-72 2xl:w-80 shrink-0 flex-col rounded-2xl bg-white p-4 shadow-xs dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-y-auto no-scrollbar animate-in slide-in-from-right duration-200">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  Thông tin hội thoại
                </h3>
                <button
                  type="button"
                  onClick={() => setIsDetailSidebarOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
                  title="Đóng bảng thông tin"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Counterpart Profile Card */}
              <div className="flex flex-col items-center text-center py-4 border-b border-slate-100 dark:border-slate-800">
                <div className="relative mb-2.5">
                  <img
                    src={activeConversation.partnerAvatar}
                    alt={activeConversation.partnerName}
                    className="h-16 w-16 rounded-full object-cover ring-2 ring-blue-500/20"
                  />
                  {activeConversation.partnerOnline && (
                    <span className="absolute bottom-0 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
                  )}
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {activeConversation.partnerName}
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  {activeConversation.partnerRole}
                </p>
                <p
                  className={`text-[11px] font-medium mt-1 ${
                    activeConversation.partnerOnline
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400'
                  }`}
                >
                  {activeConversation.partnerOnline
                    ? '● Đang trực tuyến'
                    : formatLastSeen(activeConversation.partnerLastSeenAt)}
                </p>

                {activeConversation.partnerBadge && (
                  <span
                    className={`mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      activeConversation.partnerBadge === 'TICKET_HOLDER'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    <Ticket className="h-3 w-3" />
                    {activeConversation.partnerBadge === 'TICKET_HOLDER'
                      ? `Đã mua vé ${activeConversation.registrationCode ? `(${activeConversation.registrationCode})` : ''}`
                      : 'Khách hỏi trước khi mua vé'}
                  </span>
                )}

                {['SERVICE', 'BOOKING', 'RFP'].includes(activeConversation.contextType) &&
                  activeConversation.vendorId &&
                  vendorSlaByVendorId[activeConversation.vendorId] && (
                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>
                        {formatVendorSlaBadge(
                          vendorSlaByVendorId[activeConversation.vendorId]?.vendorResponseRate,
                          vendorSlaByVendorId[activeConversation.vendorId]?.vendorAvgResponseMinutes
                        )}
                      </span>
                    </span>
                  )}
              </div>

              {/* Ngữ cảnh & Trạng thái */}
              <div className="py-3.5 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Ngữ cảnh trao đổi
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-[#0066ff] dark:bg-blue-900/60 dark:text-blue-300">
                    {activeConversation.contractStatus}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60 space-y-1.5 text-xs">
                  <p className="font-bold text-slate-800 dark:text-white">
                    {activeConversation.eventName}
                  </p>
                  {activeConversation.servicePackage && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {activeConversation.servicePackage}
                    </p>
                  )}
                  {activeConversation.topic && (
                    <div className="flex items-center gap-1.5 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <Tag className="h-3 w-3 text-[#0066ff]" />
                      <span>Chủ đề: {TOPIC_LABELS[activeConversation.topic] || activeConversation.topic}</span>
                    </div>
                  )}
                  {activeConversation.contextType === 'EVENT' && (
                    <div className="flex items-center gap-1.5 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <Clock className="h-3 w-3 text-emerald-600" />
                      <span>
                        Trạng thái xử lý:{' '}
                        <strong>
                          {HANDLING_STATUS_LABELS[activeConversation.handlingStatus] ||
                            activeConversation.handlingStatus}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                {/* Organizer Support Ticket Handling Status Controls */}
                {currentRole === 'ORGANIZER' && activeConversation.contextType === 'EVENT' && (
                  <div className="pt-1 space-y-1.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Cập nhật trạng thái hỗ trợ
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { key: 'OPEN', label: 'Chưa xử lý' },
                        { key: 'ANSWERED', label: 'Đã trả lời' },
                        { key: 'RESOLVED', label: 'Đã giải quyết' },
                      ].map((st) => {
                        const isCurrent = activeConversation.handlingStatus === st.key;
                        return (
                          <button
                            key={st.key}
                            type="button"
                            disabled={isUpdatingHandlingStatus || isCurrent}
                            onClick={() => handleUpdateHandlingStatus(st.key)}
                            className={`rounded-lg py-1.5 px-1.5 text-[10px] font-bold border transition cursor-pointer ${
                              isCurrent
                                ? 'bg-[#0066ff] text-white border-[#0066ff] shadow-2xs'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-blue-400 hover:text-[#0066ff] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {st.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Chính sách Bảo vệ Liên hệ */}
              <div className="pt-3.5 space-y-2 text-xs">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Bảo mật & Quy định Sàn
                </span>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-1.5 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#0066ff]" />
                    <span>
                      {activeConversation.contextType === 'EVENT'
                        ? 'Bảo vệ quyền lợi Khách tham gia'
                        : activeConversation.contactUnlocked
                        ? 'Đã mở khóa liên hệ sau đặt cọc'
                        : 'Đang bật chế độ bảo vệ liên hệ'}
                    </span>
                  </div>
                  <p>
                    {activeConversation.contextType === 'EVENT'
                      ? 'Mọi trao đổi hỗ trợ sự kiện được lưu trữ tập trung để đảm bảo minh bạch thông tin vé, lịch trình và quyền lợi của người tham dự.'
                      : activeConversation.contactUnlocked
                      ? 'Đơn đặt dịch vụ đã được xác nhận đặt cọc trên hệ thống. Hai bên có thể chia sẻ thông tin liên hệ trực tiếp để triển khai công việc.'
                      : 'Số điện thoại, email và liên kết ngoài sàn trong tin nhắn sẽ được hệ thống che tự động cho đến khi đơn đặt dịch vụ được xác nhận đặt cọc.'}
                  </p>
                </div>

                {/* User Block / Unblock Control */}
                {activeConversation.partnerId && (
                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={isUpdatingBlock}
                      onClick={handleToggleBlockPartner}
                      className={`w-full flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-bold border transition cursor-pointer ${
                        activeConversation.blockStatus?.blockedByMe
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-red-50/70 text-red-600 border-red-200 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900'
                      }`}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>
                        {activeConversation.blockStatus?.blockedByMe
                          ? `Bỏ chặn ${activeConversation.partnerName}`
                          : `Chặn tin nhắn từ ${activeConversation.partnerName}`}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Report Message Modal */}
      {reportModalMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Flag className="h-4.5 w-4.5 text-red-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Báo cáo tin nhắn vi phạm
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReportModalMessage(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 text-xs text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700">
              <p className="font-semibold text-slate-800 dark:text-white mb-1">
                Tin nhắn từ {activeConversation?.partnerName}:
              </p>
              <p className="line-clamp-3 italic">
                {reportModalMessage.text ||
                  (reportModalMessage.attachment
                    ? `[Tệp đính kèm: ${reportModalMessage.attachment.fileName}]`
                    : '')}
              </p>
            </div>

            <form onSubmit={handleSubmitReport} className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  Chọn nhanh lý do vi phạm:
                </label>
                <div className="flex flex-col gap-1.5">
                  {REPORT_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setReportReason(preset)}
                      className={`text-left rounded-xl px-3 py-2 text-xs font-medium border transition cursor-pointer ${
                        reportReason === preset
                          ? 'bg-red-50 border-red-300 text-red-700 dark:bg-red-950/50 dark:border-red-800 dark:text-red-300 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  Chi tiết lý do báo cáo:
                </label>
                <textarea
                  rows={3}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Mô tả hành vi vi phạm tiêu chuẩn cộng đồng..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-white outline-none focus:border-[#0066ff]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReportModalMessage(null)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReport || reportReason.trim().length < 5}
                  className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-40 cursor-pointer"
                >
                  {isSubmittingReport ? 'Đang gửi...' : 'Gửi báo cáo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Replies Manager Modal (VENDOR & ORGANIZER) */}
      {isQuickReplyModalOpen && isProductiveRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-amber-500" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Quản lý Mẫu trả lời nhanh (Quick Replies)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Gõ <code className="font-mono font-bold text-[#0066ff]">/phímtắt</code> hoặc bấm biểu tượng tia sét trong khung chat để chèn nhanh.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsQuickReplyModalOpen(false);
                  setEditingQuickReply(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1 min-h-0 overflow-hidden">
              {/* Left: Existing Templates List */}
              <div className="md:col-span-7 flex flex-col min-h-0 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200/70 dark:border-slate-800">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Danh sách mẫu ({quickReplies.length}/50)
                  </span>
                  <button
                    type="button"
                    disabled={isSeedingQuickReplies}
                    onClick={handleSeedDefaultQuickReplies}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0066ff] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{isSeedingQuickReplies ? 'Đang nạp...' : 'Nạp mẫu gợi ý'}</span>
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 p-2 space-y-1.5">
                  {quickReplies.length === 0 ? (
                    <div className="py-10 px-4 text-center space-y-2 text-xs text-slate-400">
                      <p>Chưa có mẫu trả lời nhanh nào.</p>
                      <button
                        type="button"
                        disabled={isSeedingQuickReplies}
                        onClick={handleSeedDefaultQuickReplies}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 text-[#0066ff] px-3 py-1.5 text-xs font-bold hover:bg-blue-100 transition cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Nạp bộ mẫu gợi ý cho {currentRole === 'VENDOR' ? 'Nhà cung cấp' : 'Ban Tổ Chức'}</span>
                      </button>
                    </div>
                  ) : (
                    quickReplies.map((item) => (
                      <div
                        key={item.id}
                        className={`rounded-xl p-2.5 border transition ${
                          editingQuickReply?.id === item.id
                            ? 'border-[#0066ff] bg-blue-50/50 dark:bg-slate-800'
                            : 'border-slate-200/70 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="rounded-md bg-blue-50 dark:bg-slate-700 px-1.5 py-0.5 text-[10px] font-mono font-bold text-[#0066ff] dark:text-blue-300 shrink-0">
                              /{item.shortcut}
                            </span>
                            <span className="text-xs font-bold text-slate-800 dark:text-white truncate">
                              {item.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {activeConversation && !activeConversation.isArchived && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectQuickReply(item);
                                  setIsQuickReplyModalOpen(false);
                                }}
                                className="rounded-lg px-2 py-1 text-[10px] font-bold bg-blue-50 text-[#0066ff] hover:bg-blue-100 cursor-pointer"
                              >
                                Chèn
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenEditQuickReply(item)}
                              className="p-1 rounded-lg text-slate-400 hover:text-[#0066ff] hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                              title="Chỉnh sửa"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuickReply(item.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-700 cursor-pointer"
                              title="Xóa mẫu"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 whitespace-pre-wrap">
                          {item.body}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Right: Create / Edit Form */}
              <form onSubmit={handleSaveQuickReply} className="md:col-span-5 flex flex-col justify-between space-y-3 bg-slate-50/70 dark:bg-slate-800/40 rounded-xl p-3.5 border border-slate-200/80 dark:border-slate-800">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {editingQuickReply ? 'Chỉnh sửa mẫu trả lời' : 'Thêm mẫu trả lời mới'}
                    </h4>
                    {editingQuickReply && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingQuickReply(null);
                          setQrForm({ shortcut: '', title: '', body: '' });
                        }}
                        className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        + Tạo mới
                      </button>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      Phím tắt (không dấu, viết liền):
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5">
                      <span className="text-xs font-mono font-bold text-slate-400 mr-1">/</span>
                      <input
                        type="text"
                        maxLength={32}
                        value={qrForm.shortcut}
                        onChange={(e) =>
                          setQrForm((prev) => ({
                            ...prev,
                            shortcut: e.target.value.replace(/^\/+/, '').toLowerCase(),
                          }))
                        }
                        placeholder="vd: baogia, lichhen, guixe"
                        className="w-full bg-transparent text-xs font-mono text-slate-800 dark:text-white outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      Tiêu đề gợi nhớ:
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={qrForm.title}
                      onChange={(e) => setQrForm((prev) => ({ ...prev, title: e.target.value }))}
                      placeholder="VD: Báo giá & Khảo sát nhu cầu"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-800 dark:text-white outline-none focus:border-[#0066ff]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      Nội dung tin nhắn mẫu:
                    </label>
                    <textarea
                      rows={5}
                      maxLength={2000}
                      value={qrForm.body}
                      onChange={(e) => setQrForm((prev) => ({ ...prev, body: e.target.value }))}
                      placeholder="Nhập nội dung sẽ được điền vào khung soạn thảo..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-white outline-none focus:border-[#0066ff]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setIsQuickReplyModalOpen(false)}
                    className="rounded-xl px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingQuickReply}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0066ff] px-4 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      {isSavingQuickReply
                        ? 'Đang lưu...'
                        : editingQuickReply
                        ? 'Cập nhật mẫu'
                        : 'Lưu mẫu mới'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Auto-away Settings Modal (VENDOR & ORGANIZER) */}
      {isAutoAwayModalOpen && isProductiveRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Moon className="h-5 w-5 text-indigo-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Cấu hình Tin nhắn tự động khi vắng mặt (Auto-away)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tự động gửi lời nhắn tiếp nhận khi bạn đang bận thi công sự kiện hoặc ngoài giờ làm việc.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAutoAwayModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAutoAway} className="space-y-3.5">
              {/* Toggle 1: Manual Away Mode */}
              <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                <div className="space-y-0.5">
                  <span className="text-xs font-bold text-slate-800 dark:text-white block">
                    Bật chế độ vắng mặt ngay bây giờ
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    Phản hồi tự động cho khách nhắn đến bất kể khung giờ.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={awayForm.enabled}
                  onChange={(e) =>
                    setAwayForm((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded accent-[#0066ff] cursor-pointer"
                />
              </label>

              {/* Toggle 2: Scheduled Away Window */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-3">
                <label className="flex items-start justify-between gap-3 cursor-pointer">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-slate-800 dark:text-white block">
                      Tự động bật theo khung giờ ngoài giờ làm việc
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                      Hỗ trợ khung giờ qua nửa đêm (VD: 22:00 tối đến 07:30 sáng hôm sau, múi giờ Việt Nam).
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={awayForm.scheduleEnabled}
                    onChange={(e) =>
                      setAwayForm((prev) => ({ ...prev, scheduleEnabled: e.target.checked }))
                    }
                    className="mt-1 h-4 w-4 rounded accent-[#0066ff] cursor-pointer"
                  />
                </label>

                {awayForm.scheduleEnabled && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                        Từ giờ (Bắt đầu nghỉ):
                      </label>
                      <input
                        type="time"
                        value={awayForm.startTime}
                        onChange={(e) =>
                          setAwayForm((prev) => ({ ...prev, startTime: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-[#0066ff]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                        Đến giờ (Quay lại làm việc):
                      </label>
                      <input
                        type="time"
                        value={awayForm.endTime}
                        onChange={(e) =>
                          setAwayForm((prev) => ({ ...prev, endTime: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-[#0066ff]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Message Body */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  Nội dung tin nhắn tự động:
                </label>
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={awayForm.messageBody}
                  onChange={(e) =>
                    setAwayForm((prev) => ({ ...prev, messageBody: e.target.value }))
                  }
                  placeholder="Nhập lời nhắn tự động gửi cho khách hàng khi bạn vắng mặt..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-white outline-none focus:border-[#0066ff]"
                />
              </div>

              {/* Policy Notice Banner */}
              <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-3 space-y-1 text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>Quy tắc vận hành Tin nhắn tự động trên sàn:</span>
                </p>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>
                    Không chứa số điện thoại, email, tài khoản mạng xã hội hoặc liên kết ngoài sàn.
                  </li>
                  <li>
                    Mỗi cuộc hội thoại chỉ gửi tối đa 1 tin tự động cho mỗi lượt vắng mặt (cách nhau ít nhất 12 giờ và sau khi bạn đã có phản hồi thật).
                  </li>
                  {currentRole === 'VENDOR' && (
                    <li>
                      Tin nhắn tự động giúp giữ chân khách hàng nhưng <strong>không thay thế phản hồi thật để dừng đồng hồ SLA 24h</strong>.
                    </li>
                  )}
                </ul>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAutoAwayModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSavingAutoAway || !awayForm.messageBody.trim()}
                  className="rounded-xl bg-[#0066ff] px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
                >
                  {isSavingAutoAway ? 'Đang lưu...' : 'Lưu cấu hình'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatPage;
