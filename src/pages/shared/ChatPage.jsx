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
  Bot,
  Search,
  Smile,
  Send,
  Tag,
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
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/stores/useAuth';
import logoIcon from '@/assets/logo-icon.png';
import OrganizerHeader from '@/components/layouts/organizer/OrganizerHeader';
import VendorHeader from '@/components/layouts/vendor/VendorHeader';
import {
  chatService,
  createClientMessageId,
  mapConversation,
  mapMessage,
  mergeMessagesBySeq,
  formatChatTime,
  HANDLING_STATUS_LABELS,
  TOPIC_LABELS,
} from '@/services/core/chatService';

const QUICK_EMOJIS = ['😊', '👍', '❤️', '🔥', '🎉', '🚀', '⭐', '🤝', '📋', '👌'];

const ERROR_CODE_MESSAGES = {
  CONVERSATION_ARCHIVED: 'Hội thoại này đã được lưu trữ (chỉ đọc), không thể gửi tin nhắn mới.',
  CONVERSATION_CLOSED: 'Hội thoại đã đóng quá thời hạn mở lại.',
  EVENT_AWAITING_ATTENDEE_MESSAGE: 'Ban Tổ Chức chỉ có thể phản hồi sau khi Khách tham gia gửi câu hỏi.',
  PRE_SALE_MESSAGE_LIMIT: 'Bạn đã gửi tối đa 3 câu hỏi liên tiếp. Vui lòng chờ Ban Tổ Chức phản hồi.',
  PRE_SALE_DAILY_LIMIT: 'Bạn đã đạt giới hạn mở 5 cuộc hội thoại sự kiện mới trong ngày hôm nay.',
  EVENT_UNAVAILABLE_FOR_CHAT: 'Sự kiện hiện chưa mở hoặc không khả dụng để trò chuyện.',
  RATE_LIMITED: 'Bạn thao tác quá nhanh, vui lòng đợi vài giây rồi thử lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác trong cuộc trò chuyện này.',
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

  const navMenuItems = useMemo(() => {
    if (currentRole === 'VENDOR') {
      return [
        { id: 'dashboard', label: 'Tổng quan', path: '/vendor/dashboard', icon: LayoutDashboard },
        { id: 'services', label: 'Dịch vụ', path: '/vendor/services', icon: BriefcaseBusiness },
        { id: 'orders', label: 'Đơn hàng', path: '/vendor/orders', icon: ShoppingBag },
        { id: 'chat', label: 'Tin nhắn', path: '/vendor/chat', icon: MessageSquare },
        { id: 'ai', label: 'AI hỗ trợ', path: '/vendor/ai', icon: Bot },
        { id: 'reports', label: 'Báo cáo', path: '/vendor/reports', icon: BarChart3 },
        { id: 'help', label: 'Hỗ trợ', path: '/vendor/help', icon: HelpCircle },
      ];
    }
    return [
      { id: 'dashboard', label: 'Tổng quan', path: '/organizer/dashboard', icon: LayoutDashboard },
      { id: 'events', label: 'Sự kiện', path: '/organizer/events', icon: Calendar },
      { id: 'services', label: 'Chợ dịch vụ', path: '/organizer/services', icon: Store },
      { id: 'chat', label: 'Tin nhắn', path: '/organizer/chat', icon: MessageSquare },
      { id: 'attendees', label: 'Khách mời', path: '/organizer/attendees', icon: Users },
      { id: 'schedule', label: 'Lịch trình', path: '/organizer/schedule', icon: CalendarCheck },
      { id: 'timeline', label: 'Dòng thời gian', path: '/organizer/timeline', icon: Milestone },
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
  const [recentFilter, setRecentFilter] = useState('all'); // 'all' | 'unread' | 'pinned'

  // Composer & UI state
  const [inputMessage, setInputMessage] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isDetailSidebarOpen, setIsDetailSidebarOpen] = useState(false);

  const messagesContainerRef = useRef(null);
  const handledContextRef = useRef(false);
  const pendingConversationIdRef = useRef(null);
  const skipAutoScrollRef = useRef(false);
  const listRequestRef = useRef(0);

  // Upsert a single backend conversation row into state
  const upsertConversationState = useCallback(
    (rawConv) => {
      if (!rawConv?.id) return;
      setConversations((prev) => {
        const existing = prev.find((c) => c.id === rawConv.id) || null;
        const mapped = mapConversation(rawConv, user?.id, currentRole, existing);
        if (!existing) return [mapped, ...prev];
        return prev.map((c) => (c.id === rawConv.id ? mapped : c));
      });
    },
    [user?.id, currentRole]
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

      setNextCursor(data?.nextCursor || null);
      setHasMoreConversations(Boolean(data?.hasMore));

      setConversations((prev) => {
        const prevById = new Map(prev.map((c) => [c.id, c]));
        return rawList.map((raw) =>
          mapConversation(raw, user.id, currentRole, prevById.get(raw.id) || null)
        );
      });

      setActiveConvId((prevId) => {
        if (targetConversationId && rawList.some((c) => c.id === targetConversationId)) {
          return targetConversationId;
        }
        if (prevId && rawList.some((c) => c.id === prevId)) {
          return prevId;
        }
        return targetConversationId || rawList[0]?.id || null;
      });

      // If targetConversationId was not in the first page, fetch its detail directly
      if (targetConversationId && !rawList.some((c) => c.id === targetConversationId)) {
        try {
          const detail = await chatService.getConversation(targetConversationId);
          if (requestId === listRequestRef.current && detail?.conversation) {
            upsertConversationState({
              ...detail.conversation,
              participants: detail.participants || [],
            });
          }
        } catch {
          // Ignore if detail fetch fails
        }
      }
      if (requestId === listRequestRef.current) pendingConversationIdRef.current = null;
    } catch (err) {
      if (requestId !== listRequestRef.current) return;
      console.error('Failed to load conversations:', err);
      setListError(getReadableChatError(err, 'Không thể tải danh sách hội thoại từ máy chủ.'));
    } finally {
      if (requestId === listRequestRef.current) setIsLoadingList(false);
    }
  }, [user?.id, currentRole, recentFilter, location.state, location.pathname, navigate, upsertConversationState]);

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
      setNextCursor(data?.nextCursor || null);
      setHasMoreConversations(Boolean(data?.hasMore));

      setConversations((prev) => {
        const byId = new Map(prev.map((c) => [c.id, c]));
        for (const raw of rawList) {
          byId.set(raw.id, mapConversation(raw, user.id, currentRole, byId.get(raw.id) || null));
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

  // Load initial message history when active conversation changes
  const loadConversationMessages = useCallback(
    async (convId) => {
      if (!convId || !user?.id) return;
      setIsLoadingMessages(true);
      try {
        const res = await chatService.listMessages(convId, { limit: 50 });
        // Backend returns newest-first when sinceSeq is absent; reverse to chronological ascending order
        const rawMessages = Array.isArray(res?.messages) ? [...res.messages].reverse() : [];
        const mappedMessages = rawMessages.map((m) => mapMessage(m, user.id)).filter(Boolean);

        const latestSeq = mappedMessages.reduce(
          (max, m) => (Number.isFinite(m.seq) && m.seq > max ? m.seq : max),
          0
        );

        setConversations((prev) =>
          prev.map((conv) => {
            if (conv.id !== convId) return conv;
            const merged = mergeMessagesBySeq(
              (conv.messages || []).filter((m) => m.deliveryStatus !== 'sent'),
              mappedMessages
            );
            return {
              ...conv,
              messages: merged,
              messagesLoaded: true,
              hasMoreOlder: Boolean(res?.hasMore),
              nextBeforeSeq: res?.nextBeforeSeq ?? null,
              lastMessageSeq: Math.max(conv.lastMessageSeq || 0, latestSeq),
            };
          })
        );

        // Automatically mark as read if there are unread messages
        const targetConv = conversations.find((c) => c.id === convId);
        const seqToMark = Math.max(latestSeq, targetConv?.lastMessageSeq || 0);
        if (seqToMark > 0 && ((targetConv?.unreadCount || 0) > 0 || seqToMark > (targetConv?.lastReadSeq || 0))) {
          chatService
            .markRead(convId, seqToMark)
            .then(() => {
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === convId ? { ...c, unreadCount: 0, lastReadSeq: seqToMark } : c
                )
              );
            })
            .catch(() => {});
        }
      } catch (err) {
        toast.error(getReadableChatError(err, 'Không thể tải lịch sử tin nhắn.'));
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [user?.id, conversations]
  );

  useEffect(() => {
    if (!activeConversation?.id) return;
    if (!activeConversation.messagesLoaded) {
      loadConversationMessages(activeConversation.id);
    } else if (activeConversation.unreadCount > 0 && activeConversation.lastMessageSeq > 0) {
      const seqToMark = activeConversation.lastMessageSeq;
      chatService
        .markRead(activeConversation.id, seqToMark)
        .then(() => {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === activeConversation.id ? { ...c, unreadCount: 0, lastReadSeq: seqToMark } : c
            )
          );
        })
        .catch(() => {});
    }
  }, [
    activeConversation?.id,
    activeConversation?.messagesLoaded,
    activeConversation?.unreadCount,
    activeConversation?.lastMessageSeq,
    loadConversationMessages,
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

  useEffect(() => {
    if (skipAutoScrollRef.current) {
      skipAutoScrollRef.current = false;
      return;
    }
    scrollToBottom(true);
  }, [activeConversation?.messages?.length]);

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
      if (recentFilter === 'unread') return matchText && c.unreadCount > 0;
      if (recentFilter === 'pinned') return matchText && Boolean(c.isPinned);
      return matchText;
    });

    if (recentFilter === 'all') {
      list = [...list].sort((a, b) => {
        if (Boolean(b.isPinned) !== Boolean(a.isPinned)) {
          return b.isPinned ? 1 : -1;
        }
        const timeA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
        const timeB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
        return timeB - timeA;
      });
    }
    return list;
  }, [conversations, searchQuery, recentFilter]);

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

  const handleSelectConv = (id) => {
    setActiveConvId(id);
    setMaskedWarningBanner(false);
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
          const nextMessages = mergeMessagesBySeq(conv.messages || [], [savedMessage]);
          const nextSeq = Number.isFinite(savedMessage?.seq)
            ? Math.max(conv.lastMessageSeq || 0, savedMessage.seq)
            : conv.lastMessageSeq;
          const nextStage = conv.stage === 'CLOSED' ? 'INQUIRY' : conv.stage;
          const isLatestMessage = Number.isFinite(savedMessage?.seq) && savedMessage.seq >= (conv.lastMessageSeq || 0);

          return {
            ...conv,
            stage: nextStage,
            isClosed: false,
            lastMessageSeq: nextSeq,
            lastReadSeq: Math.max(conv.lastReadSeq || 0, nextSeq),
            lastMessageSnippet: isLatestMessage ? (savedMessage.text || bodyText) : conv.lastMessageSnippet,
            lastMessageTime: isLatestMessage ? formatChatTime(savedMessage.createdAt || nowIso) : conv.lastMessageTime,
            lastMessageAt: isLatestMessage ? (savedMessage.createdAt || nowIso) : conv.lastMessageAt,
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
    const text = inputMessage.trim();
    if (!text || !activeConversation?.id || activeConversation.isArchived) return;
    setInputMessage('');
    setShowEmojiPicker(false);
    submitMessageToBackend(activeConversation.id, text);
  };

  const handleRetryMessage = (failedMsg) => {
    if (!failedMsg?.text || !activeConversation?.id) return;
    submitMessageToBackend(activeConversation.id, failedMsg.text, failedMsg.clientMessageId);
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleExit = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(currentRole === 'VENDOR' ? '/vendor/dashboard' : '/organizer/dashboard');
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#eef1f6] dark:bg-slate-950 font-sans text-slate-800 dark:text-slate-100 p-2 sm:p-3 gap-2 sm:gap-3">
      {/* ======================================================== */}
      {/* 1. LEFTMOST VERTICAL DOCK (MATCHING ORGANIZER/VENDOR MENU) */}
      {/* ======================================================== */}
      <aside className="hidden lg:flex w-16 shrink-0 flex-col items-center justify-between rounded-3xl bg-[#0066ff] py-4 text-white shadow-xl shadow-blue-500/25 select-none z-20">
        <div className="flex flex-col items-center gap-3 w-full">
          <button
            type="button"
            onClick={() => navigate(currentRole === 'VENDOR' ? '/vendor/dashboard' : '/organizer/dashboard')}
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 hover:bg-white/30 transition text-white overflow-hidden p-2 group cursor-pointer"
            title={currentRole === 'VENDOR' ? 'Về Trang chủ Vendor' : 'Về Trang chủ Ban Tổ Chức'}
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
                    className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-2xl transition cursor-pointer ${
                      isActive
                        ? 'bg-white text-[#0066ff] shadow-md shadow-black/15'
                        : 'text-white/75 hover:text-white hover:bg-white/15'
                    }`}
                    title={item.label}
                  >
                    <IconComp className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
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
            <div className="relative w-full mb-2.5 pt-0.5 px-0.5 flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Tìm kiếm cuộc trao đổi..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg bg-[#f3f4f6] dark:bg-slate-800 py-1.5 pl-8 pr-6 text-xs outline-none text-slate-700 placeholder:text-slate-400 dark:text-white transition focus:bg-white dark:focus:bg-slate-700/80 focus:ring-1 focus:ring-blue-500"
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
              <button
                type="button"
                onClick={loadConversations}
                disabled={isLoadingList}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 hover:bg-blue-50 hover:text-[#0066ff] dark:bg-slate-800 dark:text-slate-300 transition cursor-pointer"
                title="Làm mới danh sách hội thoại"
              >
                <RotateCw className={`h-3.5 w-3.5 ${isLoadingList ? 'animate-spin text-[#0066ff]' : ''}`} />
              </button>
            </div>

            {/* Filter Tabs Row: Tất cả, Chưa đọc, Đã ghim */}
            <div className="flex items-center gap-4 border-b border-slate-200/80 dark:border-slate-800 px-1 mb-2 pb-1.5 text-xs">
              <button
                type="button"
                onClick={() => setRecentFilter('all')}
                className={`pb-1 transition cursor-pointer relative ${
                  recentFilter === 'all'
                    ? 'text-[#0066ff] font-bold border-b-2 border-[#0066ff]'
                    : 'text-slate-600 hover:text-slate-900 font-medium dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Tất cả
              </button>

              <button
                type="button"
                onClick={() => setRecentFilter('unread')}
                className={`pb-1 transition cursor-pointer flex items-center gap-1.5 relative ${
                  recentFilter === 'unread'
                    ? 'text-[#0066ff] font-bold border-b-2 border-[#0066ff]'
                    : 'text-slate-600 hover:text-slate-900 font-medium dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <span>Chưa đọc</span>
                {conversations.filter((c) => c.unreadCount > 0).length > 0 && (
                  <span className="h-4 min-w-[16px] px-1 rounded-full text-[10px] font-bold bg-red-500 text-white flex items-center justify-center">
                    {conversations.filter((c) => c.unreadCount > 0).length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setRecentFilter('pinned')}
                className={`pb-1 transition cursor-pointer flex items-center gap-1.5 relative ${
                  recentFilter === 'pinned'
                    ? 'text-[#0066ff] font-bold border-b-2 border-[#0066ff]'
                    : 'text-slate-600 hover:text-slate-900 font-medium dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <span>Đã ghim</span>
                {conversations.filter((c) => c.isPinned).length > 0 && (
                  <span className="h-4 min-w-[16px] px-1 rounded-full text-[10px] font-bold bg-blue-100 text-[#0066ff] dark:bg-blue-900/60 dark:text-blue-300 flex items-center justify-center">
                    {conversations.filter((c) => c.isPinned).length}
                  </span>
                )}
              </button>
            </div>

            {/* Conversation Items List */}
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5 no-scrollbar">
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
                    {recentFilter === 'unread'
                      ? 'Không có cuộc trò chuyện chưa đọc nào'
                      : recentFilter === 'pinned'
                      ? 'Chưa có cuộc trò chuyện nào được ghim'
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
                    const isActive = conv.id === activeConvId;

                    return (
                      <div
                        key={conv.id}
                        onClick={() => handleSelectConv(conv.id)}
                        className={`group relative flex items-center gap-3 rounded-2xl p-2.5 cursor-pointer transition ${
                          isActive
                            ? 'bg-[#0066ff] text-white shadow-md shadow-blue-500/25'
                            : 'bg-transparent text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <img
                            src={conv.partnerAvatar}
                            alt={conv.partnerName}
                            className="h-10 w-10 rounded-full object-cover ring-2 ring-white/20"
                          />
                          {conv.partnerOnline && (
                            <span
                              className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 ${
                                isActive
                                  ? 'border-[#0066ff] bg-emerald-400'
                                  : 'border-white bg-emerald-500 dark:border-slate-900'
                              }`}
                            />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <h4
                                className={`text-xs font-bold truncate ${
                                  isActive ? 'text-white' : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {conv.partnerName}
                              </h4>
                              {conv.isPinned && (
                                <Pin
                                  className={`h-3 w-3 shrink-0 -rotate-45 ${
                                    isActive ? 'text-white fill-white' : 'text-[#0066ff] fill-[#0066ff]'
                                  }`}
                                />
                              )}
                              {conv.muted && (
                                <BellOff
                                  className={`h-3 w-3 shrink-0 ${
                                    isActive ? 'text-blue-200' : 'text-slate-400'
                                  }`}
                                />
                              )}
                            </div>
                          </div>

                          {/* Context subtitle / Badge */}
                          <div className="flex items-center gap-1 mt-0.5">
                            {conv.partnerBadge === 'TICKET_HOLDER' && (
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.2 rounded-md ${
                                  isActive
                                    ? 'bg-emerald-400/25 text-emerald-100'
                                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                }`}
                              >
                                Đã mua vé
                              </span>
                            )}
                            {conv.partnerBadge === 'PRE_SALE' && (
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.2 rounded-md ${
                                  isActive
                                    ? 'bg-amber-400/25 text-amber-100'
                                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                }`}
                              >
                                Hỏi trước mua
                              </span>
                            )}
                            {conv.title && (
                              <span
                                className={`text-[10px] truncate ${
                                  isActive ? 'text-blue-100/90' : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {conv.title}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 mt-0.5">
                            <p
                              className={`text-[11px] truncate flex-1 ${
                                isActive
                                  ? 'text-blue-100'
                                  : conv.unreadCount > 0
                                  ? 'font-semibold text-slate-800 dark:text-slate-100'
                                  : 'text-slate-400'
                              }`}
                            >
                              {conv.lastMessageSnippet}
                            </p>
                            <span
                              className={`text-[10px] shrink-0 ${
                                isActive ? 'text-blue-100' : 'text-slate-400'
                              }`}
                            >
                              {conv.lastMessageTime}
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0 flex items-center gap-1">
                          {conv.unreadCount > 0 && !isActive && (
                            <span className="min-w-[18px] h-4.5 px-1 rounded-full bg-[#0066ff] text-white text-[10px] font-bold flex items-center justify-center">
                              {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => handleTogglePin(conv.id, e)}
                            className={`p-1 rounded-lg transition cursor-pointer ${
                              conv.isPinned
                                ? isActive
                                  ? 'text-white hover:bg-white/20'
                                  : 'text-[#0066ff] hover:bg-blue-50 dark:hover:bg-slate-800'
                                : isActive
                                ? 'text-white/70 hover:text-white hover:bg-white/20'
                                : 'text-slate-300 hover:text-slate-600 opacity-0 group-hover:opacity-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                            title={conv.isPinned ? 'Bỏ ghim cuộc trò chuyện' : 'Ghim cuộc trò chuyện'}
                          >
                            <Pin className={`h-3.5 w-3.5 -rotate-45 ${conv.isPinned ? 'fill-current' : ''}`} />
                          </button>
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
            {!activeConversation ? (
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
                    : 'Hãy chọn dịch vụ sự kiện từ Chợ Dịch Vụ và bấm Chat để bắt đầu trao đổi với Nhà cung cấp.'}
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
                        <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0066ff] dark:bg-blue-950/60 dark:text-blue-300">
                          {activeConversation.contractStatus}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        {activeConversation.servicePackage || activeConversation.eventName}
                      </p>
                    </div>
                  </div>

                  {/* Right Action Buttons */}
                  <div className="flex items-center gap-1.5 text-slate-500 shrink-0">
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

                {/* Anti-Disintermediation / Escrow Protection Banner */}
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
                          ? 'Cảnh báo: Thông tin liên hệ (SĐT, Email, Zalo, chuyển khoản ngoài) đã được hệ thống tự động ẩn. Để được bảo vệ bởi Quỹ Đảm Bảo (Escrow), vui lòng giao dịch và đặt cọc qua sàn.'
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
                      const isRedacted = msg.moderationStatus === 'REDACTED';
                      const isMasked = msg.moderationStatus === 'MASKED';
                      const isFailed = msg.deliveryStatus === 'failed';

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
                                    : isMe
                                    ? isFailed
                                      ? 'bg-red-600 text-white rounded-br-xs'
                                      : 'bg-[#0066ff] text-white rounded-br-xs'
                                    : 'bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-bl-xs border border-slate-100 dark:border-slate-800'
                                }`}
                              >
                                <p className="leading-relaxed whitespace-pre-wrap break-words">{msg.text}</p>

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

                              {/* Timestamp & Delivery Status */}
                              <div className={`flex items-center gap-2 px-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
                                <span className={`text-[10px] ${isFailed ? 'text-red-500 font-semibold' : 'text-slate-400'}`}>
                                  {msg.time}
                                </span>
                                {isFailed && (
                                  <button
                                    type="button"
                                    onClick={() => handleRetryMessage(msg)}
                                    className="text-[10px] font-bold text-[#0066ff] hover:underline cursor-pointer"
                                  >
                                    Gửi lại
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Chat Composer Container */}
                {activeConversation.isArchived ? (
                  <div className="rounded-2xl bg-slate-100 dark:bg-slate-900 p-3.5 text-center border border-slate-200/80 dark:border-slate-800 shrink-0 flex items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-medium">
                    <Lock className="h-4 w-4 text-slate-500 shrink-0" />
                    <span>Cuộc trò chuyện này đã được lưu trữ (chỉ đọc). Bạn vẫn có thể xem lại toàn bộ lịch sử tin nhắn.</span>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white p-2.5 shadow-xs dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shrink-0">
                    <div className="relative flex items-center gap-2">
                      {/* Quick Emoji Button */}
                      <button
                        type="button"
                        onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#859ab5] hover:text-amber-500 hover:bg-amber-50 dark:text-slate-400 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
                        title="Biểu tượng cảm xúc (Emoji)"
                      >
                        <Smile className="h-4.5 w-4.5" />
                      </button>

                      <input
                        type="text"
                        placeholder="Nhập nội dung tin nhắn trao đổi..."
                        value={inputMessage}
                        onChange={(e) => setInputMessage(e.target.value)}
                        onKeyDown={handleKeyPress}
                        className="flex-1 bg-transparent text-xs sm:text-sm outline-none text-slate-700 placeholder:text-slate-400 dark:text-white px-2 py-1"
                      />

                      <button
                        type="button"
                        onClick={handleSendMessage}
                        disabled={!inputMessage.trim()}
                        className="flex h-8 px-3.5 items-center justify-center gap-1.5 rounded-xl bg-[#0066ff] text-white text-xs font-semibold shadow-xs hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
                      >
                        <span>Gửi</span>
                        <Send className="h-3.5 w-3.5" />
                      </button>

                      {showEmojiPicker && (
                        <div className="absolute bottom-full left-0 mb-2 flex items-center gap-1 rounded-2xl bg-white p-2 shadow-xl border border-slate-100 dark:bg-slate-800 dark:border-slate-700 z-30">
                          {QUICK_EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                setInputMessage((prev) => prev + em);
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
          {isDetailSidebarOpen && activeConversation && (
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
                        Trạng thái xử lý: <strong>{HANDLING_STATUS_LABELS[activeConversation.handlingStatus] || activeConversation.handlingStatus}</strong>
                      </span>
                    </div>
                  )}
                </div>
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
                      {activeConversation.contactUnlocked
                        ? 'Đã mở khóa liên hệ sau đặt cọc'
                        : 'Đang bật chế độ bảo vệ liên hệ'}
                    </span>
                  </div>
                  <p>
                    {activeConversation.contactUnlocked
                      ? 'Đơn đặt dịch vụ đã được xác nhận đặt cọc trên hệ thống. Hai bên có thể chia sẻ thông tin liên hệ trực tiếp để triển khai công việc.'
                      : 'Số điện thoại, email và liên kết ngoài sàn trong tin nhắn sẽ được hệ thống che tự động cho đến khi đơn đặt dịch vụ được xác nhận đặt cọc.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatPage;
