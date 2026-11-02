import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Calendar,
  Store,
  MessageSquare,
  Users,
  UserPlus,
  CalendarCheck,
  Milestone,
  BarChart3,
  Wallet,
  HelpCircle,
  BriefcaseBusiness,
  ShoppingBag,
  Bot,
  Search,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Phone,
  FileText,
  Camera,
  Smile,
  Send,
  Plus,
  Mail,
  Tag,
  Star,
  ExternalLink,
  Download,
  CheckCircle2,
  X,
  ArrowLeft,
  MapPin,
  Clock,
  Settings,
  PanelRight,
  RotateCw,
  Pin
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/stores/useAuth';
import logoIcon from '@/assets/logo-icon.png';
import OrganizerHeader from '@/components/layouts/organizer/OrganizerHeader';
import VendorHeader from '@/components/layouts/vendor/VendorHeader';
import { chatService } from '@/services/core/chatService';

const QUICK_EMOJIS = ['😊', '👍', '❤️', '🔥', '🎉', '🚀', '⭐', '🤝', '📋', '👌'];

// 5 Icons matching user's custom toolbar screenshot
const IconPhoto = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect width="18" height="18" x="3" y="3" rx="3.5" />
    <circle cx="15.5" cy="8.5" r="1.5" />
    <path d="m3.5 17 6-6 4 4 4-4 3 3" />
  </svg>
);

const IconVideo = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect width="18" height="18" x="3" y="3" rx="3.5" />
    <polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none" />
  </svg>
);

const IconSatisfaction = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M14 2H6a2.5 2.5 0 0 0-2.5 2.5v15A2.5 2.5 0 0 0 6 22h4" />
    <path d="M7 6h6" />
    <path d="M7 10h4" />
    <circle cx="16" cy="16" r="5" />
    <circle cx="14.2" cy="15" r="0.8" fill="currentColor" />
    <circle cx="17.8" cy="15" r="0.8" fill="currentColor" />
    <path d="M14.5 17.5a2.2 2.2 0 0 0 3 0" />
  </svg>
);

const IconService = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4.5 7h15l-1.2 13.5a1.5 1.5 0 0 1-1.5 1.5H7.2a1.5 1.5 0 0 1-1.5-1.5L4.5 7Z" />
    <path d="M9 7V9a3 3 0 0 0 6 0V7" />
    <path d="M4.5 18h15" />
  </svg>
);

const IconOrder = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M9 2h6v2H9z" />
    <path d="M5 4h3m8 0h3a2 2 0 0 1 2 2v10l-4 4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
    <path d="M7 12h8" />
  </svg>
);

const AVAILABLE_SERVICES_PRESETS = [
  {
    id: 'srv-01',
    title: 'Gói Âm thanh - Ánh sáng Sân khấu Line Array 1200 khách',
    price: '₫68,000,000',
    vendorName: 'Prestige Sound & Stage Solutions',
    category: 'Âm thanh - Ánh sáng',
    image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&auto=format&fit=crop&q=80'
  },
  {
    id: 'srv-02',
    title: 'Màn hình LED P2.5 Indoor cong 40m² độ nét cao',
    price: '₫42,000,000',
    vendorName: 'Hoàng Nam Visual & LED Display',
    category: 'Màn hình LED',
    image: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=500&auto=format&fit=crop&q=80'
  },
  {
    id: 'srv-03',
    title: 'Hệ thống Hiệu ứng Kỹ xảo & Ánh sáng Sân khấu Đêm Gala',
    price: '₫85,000,000',
    vendorName: 'TechFest Innovation Production',
    category: 'Kỹ xảo sân khấu',
    image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=500&auto=format&fit=crop&q=80'
  },
  {
    id: 'srv-04',
    title: 'Gói Tiệc Teabreak & Finger Food Cao Cấp 300 Khách',
    price: '₫36,000,000',
    vendorName: 'Delight Catering & Events',
    category: 'Ẩm thực - Tiệc',
    image: 'https://images.unsplash.com/photo-1555244162-803834f70033?w=500&auto=format&fit=crop&q=80'
  }
];

const AVAILABLE_ORDERS_PRESETS = [
  {
    orderId: 'BK-2026-902',
    eventName: 'Hội nghị Công nghệ & Chuyển đổi số 2026',
    servicePackage: 'Gói Âm thanh - Ánh sáng Sân khấu Line Array 1200 khách',
    amount: '₫68,000,000',
    status: 'ĐÃ TIẾP NHẬN',
    date: '15/11/2026',
    venue: 'SECC, Q.7, TP.HCM'
  },
  {
    orderId: 'BK-2026-885',
    eventName: 'Lễ Ra Mắt Sản Phẩm & Tri Ân Khách Hàng 2026',
    servicePackage: 'Màn hình LED P2.5 Indoor cong 40m² độ nét cao',
    amount: '₫42,000,000',
    status: 'CHỜ DUYỆT',
    date: '22/11/2026',
    venue: 'White Palace Hoàng Văn Thụ, TP.HCM'
  },
  {
    orderId: 'BK-2026-740',
    eventName: 'TechFest Vietnam 2026 Innovation Awards',
    servicePackage: 'Hệ thống Hiệu ứng Kỹ xảo & Ánh sáng Sân khấu Đêm Gala',
    amount: '₫85,000,000',
    status: 'ĐÃ KÝ HỢP ĐỒNG',
    date: '28/11/2026',
    venue: 'Trung tâm Hội nghị Quốc gia, Hà Nội'
  }
];

const ChatPage = ({ role: propRole }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Detect current role: VENDOR or ORGANIZER
  const currentRole = useMemo(() => {
    if (propRole) return propRole.toUpperCase();
    if (location.pathname.startsWith('/vendor')) return 'VENDOR';
    if (location.pathname.startsWith('/organizer')) return 'ORGANIZER';
    return user?.role === 'ORGANIZER' ? 'ORGANIZER' : 'VENDOR';
  }, [propRole, location.pathname, user?.role]);

  // Dynamic Navigation menu items based on actual system roles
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

  // State: Conversations list
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load real conversations from Backend APIs + localStorage
  const loadConversations = useCallback(async () => {
    try {
      setIsLoading(true);
      const list = await chatService.loadRealConversations(currentRole, user);

      // Check if location.state has incoming context (from OrganizerServicesPage or VendorOrdersPage)
      if (location.state?.service || location.state?.order) {
        const { conversations: updated, activeId } = chatService.findOrCreateFromContext(list, {
          service: location.state.service,
          order: location.state.order,
          initialMessage: location.state.initialMessage,
          currentRole
        });
        setConversations(updated);
        setActiveConvId(activeId || updated[0]?.id || null);
      } else {
        setConversations(list);
        setActiveConvId((prev) => (list.some((c) => c.id === prev) ? prev : list[0]?.id || null));
      }
    } catch (err) {
      console.error('Failed to load conversations:', err);
    } finally {
      setIsLoading(false);
    }
  }, [currentRole, user, location.state]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const activeConversation = useMemo(() => {
    if (!conversations || conversations.length === 0) return null;
    return conversations.find((c) => c.id === activeConvId) || conversations[0] || null;
  }, [conversations, activeConvId]);

  // Search query & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [recentFilter, setRecentFilter] = useState('all'); // 'all' | 'unread'

  // Input states
  const [inputMessage, setInputMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isDetailSidebarOpen, setIsDetailSidebarOpen] = useState(false);
  const [isPersonalInfoOpen, setIsPersonalInfoOpen] = useState(true);
  const [isSharedDocsOpen, setIsSharedDocsOpen] = useState(true);

  const messagesContainerRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);

  // Modals for 5 Composer Features
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [selectedRatingTags, setSelectedRatingTags] = useState(['Chuyên nghiệp', 'Đúng tiến độ']);
  const [showServicePickerModal, setShowServicePickerModal] = useState(false);
  const [showOrderPickerModal, setShowOrderPickerModal] = useState(false);

  // Auto-scroll
  const scrollToBottom = (smooth = true) => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto'
      });
    }
  };

  useEffect(() => {
    scrollToBottom(false);
  }, [activeConvId]);

  useEffect(() => {
    scrollToBottom(true);
  }, [activeConversation?.messages]);

  // Persist conversations on change
  useEffect(() => {
    if (conversations.length > 0) {
      chatService.saveConversations(currentRole, conversations);
    }
  }, [conversations, currentRole]);

  // Filtered conversations
  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = conversations.filter((c) => {
      const matchText =
        !q ||
        (c.partnerName && c.partnerName.toLowerCase().includes(q)) ||
        (c.lastMessageSnippet && c.lastMessageSnippet.toLowerCase().includes(q)) ||
        (c.servicePackage && c.servicePackage.toLowerCase().includes(q)) ||
        (c.eventName && c.eventName.toLowerCase().includes(q));
      if (recentFilter === 'unread') return matchText && c.unreadCount > 0;
      if (recentFilter === 'pinned') return matchText && Boolean(c.isPinned);
      return matchText;
    });

    // In 'all', sort pinned conversations to the top
    if (recentFilter === 'all') {
      list = [...list].sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0));
    }
    return list;
  }, [conversations, searchQuery, recentFilter]);

  const handleTogglePin = (id, e) => {
    e?.stopPropagation();
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const nextPinned = !c.isPinned;
          toast.success(
            nextPinned
              ? `Đã ghim cuộc trò chuyện với ${c.partnerName}`
              : `Đã bỏ ghim cuộc trò chuyện với ${c.partnerName}`
          );
          return { ...c, isPinned: nextPinned };
        }
        return c;
      })
    );
  };

  const handleSelectConv = (id) => {
    setActiveConvId(id);
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c))
    );
  };

  const handleSendMessage = (textToSend = inputMessage, customAttachment = null, extraPayload = {}) => {
    const text = typeof textToSend === 'string' ? textToSend.trim() : '';
    if ((!text && !customAttachment && !extraPayload.ratingCard && !extraPayload.serviceCard && !extraPayload.orderCard) || !activeConvId) return;

    const now = new Date();
    const timeFormatted = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    let snippet = text;
    if (customAttachment) {
      snippet = `[${customAttachment.name}]`;
    } else if (extraPayload.ratingCard) {
      snippet = `[Đánh giá: ${extraPayload.ratingCard.stars}★ ${extraPayload.ratingCard.ratingLabel}]`;
    } else if (extraPayload.serviceCard) {
      snippet = `[Dịch vụ: ${extraPayload.serviceCard.title}]`;
    } else if (extraPayload.orderCard) {
      snippet = `[Đơn hàng: #${extraPayload.orderCard.orderId}]`;
    }

    const newMessage = {
      id: `msg-${Date.now()}`,
      sender: 'me',
      senderName: user?.fullName || (currentRole === 'VENDOR' ? 'Đối tác Cung cấp' : 'Ban Tổ Chức'),
      text: text,
      attachment: customAttachment || undefined,
      ...extraPayload,
      time: `Đã gửi ${timeFormatted}`,
      rawTime: timeFormatted
    };

    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id === activeConvId) {
          return {
            ...conv,
            lastMessageSnippet: snippet,
            lastMessageTime: timeFormatted,
            messages: [...(conv.messages || []), newMessage]
          };
        }
        return conv;
      })
    );

    setInputMessage('');
    setShowEmojiPicker(false);

    // Realistic automated partner acknowledgment in Vietnamese
    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      const replyOptions = currentRole === 'VENDOR' ? [
        'Ban Tổ Chức đã ghi nhận thông tin kỹ thuật từ phía đối tác. Chúng tôi sẽ cập nhật vào kịch bản chạy chương trình!',
        'Cảm ơn bạn đã phản hồi nhanh! Phía địa điểm sự kiện đã cấp thẻ ra vào cho đội kỹ thuật rồi nhé.',
        'Ok đối tác nhé, bên mình đang chuẩn bị phòng điều khiển âm thanh và vị trí mixer.',
        'Nhất trí nhé! Hẹn gặp đội ngũ kỹ thuật của bên bạn đúng giờ tại địa điểm sự kiện.'
      ] : [
        'Dạ vâng, bên em đã tiếp nhận yêu cầu từ Ban Tổ Chức và đang điều phối nhân sự kỹ thuật!',
        'Đội ngũ kỹ thuật của bên em đã kiểm tra xong checklist thiết bị và chuẩn bị sẵn sàng.',
        'Dạ anh/chị yên tâm nhé, bên em sẽ có mặt đúng giờ để setup và sound check kỹ càng.',
        'Bên em đã nhận được file tài liệu và đang khớp lại với sơ đồ mặt bằng hội trường ạ!'
      ];
      const replyText = replyOptions[Math.floor(Math.random() * replyOptions.length)];
      const replyTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

      const replyMsg = {
        id: `reply-${Date.now()}`,
        sender: 'partner',
        text: replyText,
        time: `Đã nhận ${replyTime}`,
        rawTime: replyTime
      };

      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id === activeConvId) {
            return {
              ...conv,
              lastMessageSnippet: replyText,
              lastMessageTime: replyTime,
              messages: [...(conv.messages || []), replyMsg]
            };
          }
          return conv;
        })
      );
    }, 1400);
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const attachment = {
      name: file.name,
      size: `${(file.size / 1024).toFixed(1)} kb`,
      type: file.type.includes('zip') ? 'zip' : 'file'
    };

    handleSendMessage('', attachment);
    toast.success(`Đã gửi tệp đính kèm: ${file.name}`);
    e.target.value = '';
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const imageUrl = URL.createObjectURL(file);
    const attachment = {
      name: file.name,
      size: `${(file.size / 1024).toFixed(1)} KB`,
      type: 'image',
      url: imageUrl
    };

    handleSendMessage('', attachment);
    toast.success(`Đã gửi hình ảnh: ${file.name}`);
    e.target.value = '';
  };

  const handleVideoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const videoUrl = URL.createObjectURL(file);
    const attachment = {
      name: file.name,
      size: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
      type: 'video',
      url: videoUrl
    };

    handleSendMessage('', attachment);
    toast.success(`Đã gửi video: ${file.name}`);
    e.target.value = '';
  };

  const handleSubmitRating = () => {
    const ratingCard = {
      stars: ratingStars,
      comment: ratingComment.trim(),
      tags: selectedRatingTags,
      ratingLabel:
        ratingStars === 5
          ? 'Rất hài lòng'
          : ratingStars === 4
          ? 'Hài lòng'
          : ratingStars === 3
          ? 'Bình thường'
          : ratingStars === 2
          ? 'Chưa hài lòng'
          : 'Rất không hài lòng',
      partnerName: activeConversation?.partnerName,
      createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    };

    handleSendMessage('', null, { ratingCard });
    setShowRatingModal(false);
    setRatingComment('');
    toast.success('Đã gửi đánh giá mức độ hài lòng thành công!');
  };

  const handleShareService = (service) => {
    const serviceCard = {
      id: service.id,
      title: service.title,
      price: service.price,
      vendorName: service.vendorName,
      category: service.category,
      image: service.image
    };

    handleSendMessage('', null, { serviceCard });
    setShowServicePickerModal(false);
    toast.success(`Đã chia sẻ gói dịch vụ: ${service.title}`);
  };

  const handleShareOrder = (order) => {
    const orderCard = {
      orderId: order.orderId,
      eventName: order.eventName,
      servicePackage: order.servicePackage,
      amount: order.amount,
      status: order.status,
      date: order.date,
      venue: order.venue
    };

    handleSendMessage('', null, { orderCard });
    setShowOrderPickerModal(false);
    toast.success(`Đã chia sẻ thông tin đơn hàng #${order.orderId}`);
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
        {/* Top Logo - Click to return to Role Dashboard */}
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

          {/* Dynamic Navigation Menu Items based on Role */}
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

                  {/* Floating Tooltip with Vietnamese Category Name */}
                  <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-xl shadow-2xl opacity-0 pointer-events-none group-hover/navitem:opacity-100 transition whitespace-nowrap z-50">
                    {item.label}
                    <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-4 border-transparent border-r-slate-900" />
                  </div>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom Back / Exit Button */}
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
        {/* ======================================================== */}
        {/* 2. TOP MAIN HEADER (Reusing Organizer / Vendor Header)   */}
        {/* ======================================================== */}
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
          {/* COLUMN 1: CONVERSATION LIST (Whelp style)                 */}
          {/* ======================================================== */}
          <div className="flex w-72 sm:w-80 shrink-0 flex-col rounded-2xl bg-white p-3 shadow-xs dark:bg-slate-900 overflow-hidden">
            {/* Top Search Row */}
            <div className="relative w-full mb-2.5 pt-0.5 px-0.5">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm kiếm cuộc trao đổi"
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
              {isLoading && conversations.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <RotateCw className="h-6 w-6 mx-auto mb-2 animate-spin text-[#0066ff]" />
                  <p className="text-xs font-medium">Đang tải dữ liệu hội thoại...</p>
                </div>
              ) : filteredConversations.length === 0 ? (
                <div className="py-10 px-4 text-center text-slate-400">
                  <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-30 text-[#0066ff]" />
                  <p className="text-xs font-medium">
                    {recentFilter === 'unread'
                      ? 'Không có cuộc trò chuyện chưa đọc nào'
                      : recentFilter === 'pinned'
                      ? 'Chưa có cuộc trò chuyện nào được ghim'
                      : 'Không tìm thấy cuộc trò chuyện'}
                  </p>
                </div>
              ) : (
                filteredConversations.map((conv) => {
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
                      {/* Avatar with Online Dot */}
                      <div className="relative shrink-0">
                        <img
                          src={conv.partnerAvatar}
                          alt={conv.partnerName}
                          className="h-10 w-10 rounded-full object-cover ring-2 ring-white/20"
                        />
                        {conv.partnerOnline && (
                          <span
                            className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 ${
                              isActive ? 'border-[#0066ff] bg-emerald-400' : 'border-white bg-emerald-500 dark:border-slate-900'
                            }`}
                          />
                        )}
                      </div>

                      {/* Middle Info */}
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
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 mt-0.5">
                          <p
                            className={`text-[11px] truncate flex-1 ${
                              isActive ? 'text-blue-100' : 'text-slate-400'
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

                      {/* Right side Actions / Pin button */}
                      <div className="shrink-0 flex items-center gap-1">
                        {conv.unreadCount > 0 && !isActive && (
                          <span className="h-2 w-2 rounded-full bg-[#0066ff]" />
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
                })
              )}
            </div>
          </div>

          {/* ======================================================== */}
          {/* COLUMN 2: CENTER MAIN CHAT STREAM (Whelp style)          */}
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
                    ? 'Khi Ban Tổ Chức đặt thuê dịch vụ của bạn, cuộc trao đổi sẽ hiển thị tại đây.'
                    : 'Hãy chọn dịch vụ sự kiện từ Chợ Dịch Vụ và bấm Chat để bắt đầu trao đổi với Nhà cung cấp.'}
                </p>
                <button
                  type="button"
                  onClick={loadConversations}
                  className="mt-4 px-4 py-2 rounded-xl bg-[#0066ff] text-white text-xs font-bold hover:bg-blue-700 transition cursor-pointer"
                >
                  Làm mới dữ liệu thật
                </button>
              </div>
            ) : (
              <>
                {/* Floating Top Chat Card */}
                <div className="flex h-14 items-center justify-between rounded-2xl bg-white px-5 shadow-xs dark:bg-slate-900 mb-2.5 shrink-0">
                  <div
                    className="flex items-center gap-3 cursor-pointer hover:opacity-85 transition"
                    onClick={() => setIsDetailSidebarOpen(!isDetailSidebarOpen)}
                    title="Bấm để xem thông tin đối tác"
                  >
                    <div className="relative">
                      <img
                        src={activeConversation.partnerAvatar}
                        alt={activeConversation.partnerName}
                        className="h-10 w-10 rounded-full object-cover ring-2 ring-slate-100"
                      />
                      {activeConversation.partnerOnline && (
                        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
                      )}
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {activeConversation.partnerName}
                      </h3>
                      <p className="text-[11px] font-medium text-emerald-500">
                        {activeConversation.partnerOnline ? 'Đang hoạt động' : 'Ngoại tuyến'}
                      </p>
                    </div>
                  </div>

                  {/* Right Action Buttons */}
                  <div className="flex items-center gap-2 text-slate-500">
                    <button
                      type="button"
                      onClick={() => setIsDetailSidebarOpen(!isDetailSidebarOpen)}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition cursor-pointer ${
                        isDetailSidebarOpen
                          ? 'bg-blue-50 text-[#0066ff] dark:bg-blue-950/60 dark:text-blue-400'
                          : 'hover:bg-slate-100 hover:text-[#0066ff] dark:hover:bg-slate-800'
                      }`}
                      title={isDetailSidebarOpen ? 'Đóng thông tin đối tác' : 'Xem thông tin đối tác'}
                    >
                      <PanelRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Chat Messages Container */}
                <div
                  ref={messagesContainerRef}
                  className="flex-1 overflow-y-auto rounded-2xl p-4 sm:p-5 space-y-4 no-scrollbar bg-transparent"
                >
                  {(activeConversation.messages || []).map((msg) => {
                    const isMe = msg.sender === 'me';

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div className={`flex items-end gap-2.5 max-w-xl ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                          {/* Avatar */}
                          {!isMe && (
                            <img
                              src={activeConversation.partnerAvatar}
                              alt={activeConversation.partnerName}
                              className="h-8 w-8 rounded-full object-cover shrink-0 mb-5"
                            />
                          )}

                          {/* Message Bubble Card */}
                          <div className="space-y-1">
                            {/* Bubble */}
                            <div
                              className={`rounded-2xl p-3.5 text-xs sm:text-sm shadow-xs ${
                                isMe
                                  ? 'bg-[#0066ff] text-white rounded-br-xs'
                                  : 'bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-bl-xs border border-slate-100 dark:border-slate-800'
                              }`}
                            >
                              {/* Sender title if sent by me */}
                              {isMe && msg.senderName && (
                                <p className="text-[11px] font-bold text-blue-200 mb-1">
                                  {msg.senderName}
                                </p>
                              )}

                              {/* Text content */}
                              {msg.text && (
                                <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                              )}

                              {/* Image Attachment */}
                              {msg.attachment?.type === 'image' && (
                                <div className="mt-1.5 overflow-hidden rounded-xl border border-white/20 dark:border-slate-700 max-w-xs sm:max-w-sm">
                                  <img
                                    src={msg.attachment.url}
                                    alt={msg.attachment.name}
                                    className="max-h-64 w-full object-cover cursor-pointer hover:opacity-95 transition"
                                    onClick={() => window.open(msg.attachment.url, '_blank')}
                                  />
                                  <div className={`p-1.5 text-[10px] flex justify-between ${isMe ? 'bg-blue-800/60 text-blue-100' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                                    <span className="truncate">{msg.attachment.name}</span>
                                    <span>{msg.attachment.size}</span>
                                  </div>
                                </div>
                              )}

                              {/* Video Attachment */}
                              {msg.attachment?.type === 'video' && (
                                <div className="mt-1.5 overflow-hidden rounded-xl border border-white/20 dark:border-slate-700 max-w-xs sm:max-w-sm bg-black">
                                  <video
                                    src={msg.attachment.url}
                                    controls
                                    className="max-h-64 w-full rounded-xl"
                                  />
                                  <div className="p-1.5 text-[10px] text-slate-300 bg-black/60 flex justify-between">
                                    <span className="truncate">{msg.attachment.name}</span>
                                    <span>{msg.attachment.size}</span>
                                  </div>
                                </div>
                              )}

                              {/* Satisfaction Rating Card */}
                              {msg.ratingCard && (
                                <div className={`mt-1.5 rounded-2xl p-3.5 border max-w-xs sm:max-w-sm ${
                                  isMe
                                    ? 'bg-blue-700/90 text-white border-blue-400/40'
                                    : 'bg-gradient-to-br from-amber-50 to-orange-50 dark:from-slate-800 dark:to-slate-850 text-slate-800 dark:text-white border-amber-200 dark:border-amber-900/40'
                                }`}>
                                  <div className="flex items-center gap-2 mb-1.5">
                                    <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-amber-400 text-white font-bold text-xs shadow-xs">
                                      ★
                                    </div>
                                    <div>
                                      <h5 className="text-xs font-bold uppercase tracking-wider">Đánh giá mức độ hài lòng</h5>
                                      <p className="text-[10px] opacity-80">{msg.ratingCard.ratingLabel}</p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 my-2">
                                    {[1, 2, 3, 4, 5].map((s) => (
                                      <Star
                                        key={s}
                                        className={`h-4 w-4 ${
                                          s <= msg.ratingCard.stars
                                            ? 'fill-amber-400 text-amber-400'
                                            : 'text-slate-300 dark:text-slate-600'
                                        }`}
                                      />
                                    ))}
                                    <span className="ml-1.5 text-xs font-bold">{msg.ratingCard.stars}/5 sao</span>
                                  </div>
                                  {msg.ratingCard.comment && (
                                    <p className="text-xs italic bg-black/10 dark:bg-black/20 p-2 rounded-xl my-1.5">
                                      "{msg.ratingCard.comment}"
                                    </p>
                                  )}
                                  {msg.ratingCard.tags?.length > 0 && (
                                    <div className="flex flex-wrap gap-1 mt-2">
                                      {msg.ratingCard.tags.map((t) => (
                                        <span key={t} className="text-[10px] px-2 py-0.5 rounded-full bg-white/20 font-medium">
                                          ✓ {t}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Service Card */}
                              {msg.serviceCard && (
                                <div className={`mt-1.5 rounded-2xl p-3 border max-w-xs sm:max-w-sm ${
                                  isMe
                                    ? 'bg-blue-700/90 text-white border-blue-400/40'
                                    : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-white border-slate-200 dark:border-slate-700 shadow-xs'
                                }`}>
                                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                                    <ShoppingBag className="h-3.5 w-3.5" />
                                    <span>Gói Dịch Vụ Sự Kiện</span>
                                  </div>
                                  {msg.serviceCard.image && (
                                    <img
                                      src={msg.serviceCard.image}
                                      alt={msg.serviceCard.title}
                                      className="h-28 w-full object-cover rounded-xl mb-2"
                                    />
                                  )}
                                  <h5 className="text-xs font-bold line-clamp-2">{msg.serviceCard.title}</h5>
                                  <div className="flex items-baseline justify-between mt-2 pt-2 border-t border-white/20 dark:border-slate-700">
                                    <span className="text-[10px] opacity-80">{msg.serviceCard.vendorName}</span>
                                    <span className="text-xs font-extrabold text-amber-300 dark:text-amber-400">{msg.serviceCard.price}</span>
                                  </div>
                                </div>
                              )}

                              {/* Order Card */}
                              {msg.orderCard && (
                                <div className={`mt-1.5 rounded-2xl p-3 border max-w-xs sm:max-w-sm ${
                                  isMe
                                    ? 'bg-blue-700/90 text-white border-blue-400/40'
                                    : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-white border-slate-200 dark:border-slate-700 shadow-xs'
                                }`}>
                                  <div className="flex items-center justify-between mb-1.5">
                                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                                      <FileText className="h-3.5 w-3.5" />
                                      <span>Đơn hàng #{msg.orderCard.orderId}</span>
                                    </div>
                                    <span className="text-[9px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-300">
                                      {msg.orderCard.status || 'ĐÃ TIẾP NHẬN'}
                                    </span>
                                  </div>
                                  <h5 className="text-xs font-bold mb-0.5">{msg.orderCard.eventName}</h5>
                                  <p className="text-[11px] opacity-80 line-clamp-1">{msg.orderCard.servicePackage}</p>
                                  <div className="flex items-baseline justify-between mt-2 pt-2 border-t border-white/20 dark:border-slate-700">
                                    <span className="text-[10px] opacity-80">{msg.orderCard.venue}</span>
                                    <span className="text-xs font-extrabold text-amber-300 dark:text-amber-400">{msg.orderCard.amount}</span>
                                  </div>
                                </div>
                              )}

                              {/* Generic File Attachment Bubble */}
                              {msg.attachment && msg.attachment.type !== 'image' && msg.attachment.type !== 'video' && (
                                <div
                                  onClick={() => toast.success(`Đang tải tệp: ${msg.attachment.name}`)}
                                  className="mt-1 flex items-center gap-3 rounded-xl bg-blue-700/80 hover:bg-blue-800/90 p-2.5 text-white cursor-pointer transition"
                                >
                                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/20">
                                    <FileText className="h-5 w-5 text-white" />
                                  </div>
                                  <div className="min-w-0 pr-3">
                                    <p className="text-xs font-bold truncate">{msg.attachment.name}</p>
                                    <span className="text-[10px] text-blue-200">{msg.attachment.size}</span>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Timestamp Subtitle below bubble */}
                            <div className={`flex items-center gap-1.5 px-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
                              <span className="text-[10px] text-slate-400">
                                {msg.time}
                              </span>
                              {isMe && (
                                <div className="h-4 w-4 rounded-full bg-blue-600 text-white flex items-center justify-center text-[8px] font-bold">
                                  {user?.fullName ? user.fullName.charAt(0) : 'T'}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Three Dots Menu on Hover */}
                          <button
                            type="button"
                            className="text-slate-300 hover:text-slate-500 p-1 mb-6 cursor-pointer"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {/* Typing indicator */}
                  {isTyping && (
                    <div className="flex items-center gap-2 text-slate-400 text-xs">
                      <img
                        src={activeConversation.partnerAvatar}
                        alt="Typing"
                        className="h-6 w-6 rounded-full object-cover"
                      />
                      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 px-3 py-1.5 shadow-2xs flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce" />
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:0.2s]" />
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:0.4s]" />
                      </div>
                    </div>
                  )}
                </div>

                {/* Unified Chat Composer Container (with 5 Quick Action Icons: Hình ảnh, Video, Đánh giá, Dịch vụ, Đơn hàng) */}
                <div className="rounded-2xl bg-white p-2.5 shadow-xs dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shrink-0">
                  {/* Quick Action Icons Row: matching user's custom toolbar screenshot */}
                  <div className="flex items-center gap-1 sm:gap-2 px-1 pb-2 border-b border-slate-100 dark:border-slate-800/80">
                    {/* Hidden inputs for attachments */}
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <input
                      type="file"
                      ref={imageInputRef}
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                    <input
                      type="file"
                      ref={videoInputRef}
                      accept="video/*"
                      onChange={handleVideoUpload}
                      className="hidden"
                    />

                    {/* 1. Hình ảnh */}
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#859ab5] hover:text-[#0066ff] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-slate-800 transition cursor-pointer"
                      title="Hình ảnh (Gửi ảnh)"
                    >
                      <IconPhoto className="h-5 w-5" />
                    </button>

                    {/* 2. Video */}
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#859ab5] hover:text-[#0066ff] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-slate-800 transition cursor-pointer"
                      title="Video (Gửi video)"
                    >
                      <IconVideo className="h-5 w-5" />
                    </button>

                    {/* 3. Đánh giá mức độ hài lòng */}
                    <button
                      type="button"
                      onClick={() => setShowRatingModal(true)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#859ab5] hover:text-[#0066ff] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-slate-800 transition cursor-pointer"
                      title="Đánh giá mức độ hài lòng"
                    >
                      <IconSatisfaction className="h-5 w-5" />
                    </button>

                    {/* 4. Dịch vụ */}
                    <button
                      type="button"
                      onClick={() => setShowServicePickerModal(true)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#859ab5] hover:text-[#0066ff] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-slate-800 transition cursor-pointer"
                      title="Dịch vụ (Chia sẻ gói dịch vụ sự kiện)"
                    >
                      <IconService className="h-5 w-5" />
                    </button>

                    {/* 5. Đơn hàng */}
                    <button
                      type="button"
                      onClick={() => setShowOrderPickerModal(true)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#859ab5] hover:text-[#0066ff] hover:bg-blue-50 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-slate-800 transition cursor-pointer"
                      title="Đơn hàng (Chia sẻ hợp đồng/đơn hàng)"
                    >
                      <IconOrder className="h-5 w-5" />
                    </button>

                    <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 mx-1" />

                    {/* Quick Emoji Button */}
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#859ab5] hover:text-amber-500 hover:bg-amber-50 dark:text-slate-400 dark:hover:bg-slate-800 transition cursor-pointer"
                      title="Biểu tượng cảm xúc (Emoji)"
                    >
                      <Smile className="h-4.5 w-4.5" />
                    </button>

                    {/* Document / File button */}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#859ab5] hover:text-[#0066ff] hover:bg-blue-50 dark:text-slate-400 dark:hover:bg-slate-800 transition cursor-pointer"
                      title="Đính kèm tệp tài liệu"
                    >
                      <FileText className="h-4.5 w-4.5" />
                    </button>
                  </div>

                  {/* Input & Send row */}
                  <div className="relative flex items-center gap-2 pt-2">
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
                      onClick={() => handleSendMessage()}
                      disabled={!inputMessage.trim()}
                      className="flex h-8 px-3.5 items-center justify-center gap-1.5 rounded-xl bg-[#0066ff] text-white text-xs font-semibold shadow-xs hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
                    >
                      <span>Gửi</span>
                      <Send className="h-3.5 w-3.5" />
                    </button>

                    {/* Quick Emoji Popover */}
                    {showEmojiPicker && (
                      <div className="absolute bottom-full left-2 mb-2 flex items-center gap-1 rounded-2xl bg-white p-2 shadow-xl border border-slate-100 dark:bg-slate-800 dark:border-slate-700 z-30">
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
              </>
            )}
          </div>

          {/* ======================================================== */}
          {/* COLUMN 3: RIGHT COLLAPSIBLE SIDEBAR - GỌN GÀNG, CHỈ GIỮ THÔNG TIN CẦN THIẾT */}
          {/* ======================================================== */}
          {isDetailSidebarOpen && activeConversation && (
            <div className="flex w-72 2xl:w-80 shrink-0 flex-col rounded-2xl bg-white p-4 shadow-xs dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-y-auto no-scrollbar animate-in slide-in-from-right duration-200">
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  Thông tin đối tác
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

              {/* Profile Card */}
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
                {activeConversation.partnerCompany && (
                  <span className="text-[11px] font-semibold text-[#0066ff] dark:text-blue-400 mt-0.5">
                    {activeConversation.partnerCompany}
                  </span>
                )}
              </div>

              {/* Thông tin liên hệ */}
              <div className="py-3.5 border-b border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Liên hệ
                </span>
                {activeConversation.partnerEmail && (
                  <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
                    <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{activeConversation.partnerEmail}</span>
                  </div>
                )}
                {activeConversation.partnerPhone && (
                  <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
                    <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{activeConversation.partnerPhone}</span>
                  </div>
                )}
                {activeConversation.partnerWorkingHours && (
                  <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400 text-[11px]">
                    <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{activeConversation.partnerWorkingHours}</span>
                  </div>
                )}
              </div>

              {/* Sự kiện & Hợp đồng */}
              {activeConversation.eventName && (
                <div className="py-3.5 border-b border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Sự kiện hợp tác
                    </span>
                    {activeConversation.contractStatus && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                        {activeConversation.contractStatus}
                      </span>
                    )}
                  </div>

                  <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60 space-y-1 text-xs">
                    <p className="font-bold text-slate-800 dark:text-white line-clamp-1">
                      {activeConversation.eventName}
                    </p>
                    {activeConversation.servicePackage && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        Gói: {activeConversation.servicePackage}
                      </p>
                    )}
                    {activeConversation.contractValue && (
                      <div className="flex items-baseline justify-between pt-1 border-t border-slate-200/80 dark:border-slate-700 font-bold">
                        <span className="text-[11px] text-slate-400">Giá trị hợp đồng:</span>
                        <span className="text-xs text-emerald-600 dark:text-emerald-400">
                          {activeConversation.contractValue}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tài liệu trao đổi */}
              <div className="pt-3.5 space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Tài liệu chia sẻ
                </span>
                <div className="space-y-1.5 text-xs">
                  {[
                    { name: 'Kich_ban_am_thanh_anh_sang_v2.pdf', size: '1.24 MB' },
                    { name: 'So_do_mat_bang_SECC_HallA.pdf', size: '1.45 MB' }
                  ].map((file, idx) => (
                    <div
                      key={idx}
                      onClick={() => toast.success(`Đang tải ${file.name}`)}
                      className="flex items-center justify-between rounded-xl bg-slate-50 p-2 text-slate-700 hover:bg-slate-100 cursor-pointer dark:bg-slate-800/60 dark:text-slate-200 transition"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                        <span className="truncate text-[11px] font-medium">{file.name}</span>
                      </div>
                      <Download className="h-3 w-3 text-slate-400 shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 1. Modal: Đánh giá mức độ hài lòng */}
      {showRatingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-2xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#0066ff] dark:bg-blue-900/40">
                  <IconSatisfaction className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Đánh giá mức độ hài lòng</h3>
                  <p className="text-xs text-slate-400">{activeConversation?.partnerName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRatingModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Stars Selection */}
            <div className="py-4 text-center">
              <p className="text-xs text-slate-500 mb-2 font-medium">Bạn cảm thấy dịch vụ thế nào?</p>
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingStars(star)}
                    className="p-1 transition transform hover:scale-115 cursor-pointer"
                  >
                    <Star
                      className={`h-7 w-7 ${
                        star <= ratingStars
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-200 dark:text-slate-700'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs font-bold text-amber-500">
                {ratingStars === 5
                  ? '⭐ Rất hài lòng'
                  : ratingStars === 4
                  ? '⭐ Hài lòng'
                  : ratingStars === 3
                  ? '⭐ Bình thường'
                  : ratingStars === 2
                  ? '⭐ Chưa hài lòng'
                  : '⭐ Rất không hài lòng'}
              </p>
            </div>

            {/* Quick tags */}
            <div className="space-y-1.5 mb-4">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Đặc điểm ấn tượng:
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Chuyên nghiệp',
                  'Đúng tiến độ',
                  'Thiết bị chuẩn',
                  'Kỹ thuật tốt',
                  'Nhiệt tình',
                  'Phản hồi nhanh'
                ].map((tag) => {
                  const isSelected = selectedRatingTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setSelectedRatingTags((prev) =>
                          isSelected ? prev.filter((t) => t !== tag) : [...prev, tag]
                        )
                      }
                      className={`text-[11px] px-2.5 py-1 rounded-full font-medium transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#0066ff] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {isSelected ? '✓ ' : ''}{tag}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Comment */}
            <div className="space-y-1 mb-5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Nhận xét chi tiết (tùy chọn):
              </label>
              <textarea
                rows={3}
                placeholder="Chia sẻ nhận xét cụ thể về sự hỗ trợ của đối tác..."
                value={ratingComment}
                onChange={(e) => setRatingComment(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRatingModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleSubmitRating}
                className="rounded-xl bg-[#0066ff] px-5 py-2 text-xs font-bold text-white shadow-md shadow-blue-500/25 hover:bg-blue-700 cursor-pointer transition"
              >
                Gửi đánh giá
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Modal: Chọn dịch vụ để chia sẻ */}
      {showServicePickerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-2xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#0066ff] dark:bg-blue-900/40">
                  <IconService className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Chọn Gói Dịch Vụ Cần Chia Sẻ</h3>
                  <p className="text-xs text-slate-400">Gửi thông tin dịch vụ vào cuộc trao đổi</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowServicePickerModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-80 overflow-y-auto space-y-2.5 pr-1 no-scrollbar">
              {/* Combine active conversation service if present with presets */}
              {AVAILABLE_SERVICES_PRESETS.map((srv) => (
                <div
                  key={srv.id}
                  onClick={() => handleShareService(srv)}
                  className="flex items-center gap-3 rounded-2xl border border-slate-100 p-2.5 hover:border-blue-500 hover:bg-blue-50/40 dark:border-slate-800 dark:hover:bg-slate-800/60 cursor-pointer transition group"
                >
                  <img
                    src={srv.image}
                    alt={srv.title}
                    className="h-16 w-20 rounded-xl object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] font-bold text-[#0066ff] uppercase">{srv.category}</span>
                    <h4 className="text-xs font-bold text-slate-800 dark:text-white line-clamp-1">{srv.title}</h4>
                    <p className="text-[11px] text-slate-400">{srv.vendorName}</p>
                    <p className="text-xs font-extrabold text-blue-600 dark:text-blue-400 mt-0.5">{srv.price}</p>
                  </div>
                  <button
                    type="button"
                    className="rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#0066ff] group-hover:bg-[#0066ff] group-hover:text-white transition cursor-pointer shrink-0"
                  >
                    Gửi
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. Modal: Chọn đơn hàng để chia sẻ */}
      {showOrderPickerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-2xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-900/40">
                  <IconOrder className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Chọn Đơn Hàng / Hợp Đồng</h3>
                  <p className="text-xs text-slate-400">Gửi thông tin hợp đồng vào cuộc trao đổi</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOrderPickerModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-80 overflow-y-auto space-y-2.5 pr-1 no-scrollbar">
              {/* Combine active conversation order if present */}
              {activeConversation && activeConversation.eventName && (
                <div
                  onClick={() =>
                    handleShareOrder({
                      orderId: activeConversation.bookingId || 'BK-ACTIVE',
                      eventName: activeConversation.eventName,
                      servicePackage: activeConversation.servicePackage,
                      amount: activeConversation.contractValue,
                      status: activeConversation.contractStatus,
                      venue: activeConversation.eventVenue,
                      date: activeConversation.eventDate
                    })
                  }
                  className="flex items-center gap-3 rounded-2xl border-2 border-emerald-400/80 bg-emerald-50/50 p-3 dark:border-emerald-700 dark:bg-emerald-950/20 cursor-pointer transition group"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        #{activeConversation.bookingId || 'HỢP ĐỒNG HIỆN TẠI'}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                        {activeConversation.contractStatus}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                      {activeConversation.eventName}
                    </h4>
                    <p className="text-[11px] text-slate-500 line-clamp-1">
                      {activeConversation.servicePackage}
                    </p>
                    <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                      {activeConversation.contractValue}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition cursor-pointer shrink-0"
                  >
                    Gửi ngay
                  </button>
                </div>
              )}

              {AVAILABLE_ORDERS_PRESETS.map((ord) => (
                <div
                  key={ord.orderId}
                  onClick={() => handleShareOrder(ord)}
                  className="flex items-center gap-3 rounded-2xl border border-slate-100 p-3 hover:border-emerald-500 hover:bg-emerald-50/40 dark:border-slate-800 dark:hover:bg-slate-800/60 cursor-pointer transition group"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                        #{ord.orderId}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                        {ord.status}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">{ord.eventName}</h4>
                    <p className="text-[11px] text-slate-500 line-clamp-1">{ord.servicePackage}</p>
                    <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{ord.amount}</p>
                  </div>
                  <button
                    type="button"
                    className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition cursor-pointer shrink-0"
                  >
                    Gửi
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatPage;
