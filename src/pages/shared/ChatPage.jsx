import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  MessageSquare,
  Search,
  Send,
  Paperclip,
  Image as ImageIcon,
  FileText,
  Check,
  CheckCheck,
  Clock,
  Sparkles,
  Smile,
  ChevronRight,
  Info,
  Calendar,
  Building2,
  User,
  ExternalLink,
  ShieldCheck,
  X,
  Download,
  CheckCircle2,
  AlertCircle,
  Filter,
  DollarSign,
  MapPin,
  ArrowLeft
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/stores/useAuth';
import logo from '@/assets/logo.png';

// Mock initial conversations for Vendor role
const INITIAL_VENDOR_CONVERSATIONS = [
  {
    id: 'conv-v-1',
    partnerId: 'org-1',
    partnerName: 'Nguyễn Minh Tuấn',
    partnerRole: 'Trưởng Ban Tổ Chức',
    partnerCompany: 'TechFest Vietnam Agency',
    partnerAvatar: 'MT',
    partnerPhone: '0912 888 999',
    partnerEmail: 'tuan.nguyen@techfest.vn',
    partnerOnline: true,
    eventName: 'TechFest Vietnam 2026 - Innovation Summit',
    eventDate: '15/11/2026 - 17/11/2026',
    eventVenue: 'Trung tâm Hội chợ và Triển lãm Sài Gòn (SECC), Q.7, TP.HCM',
    servicePackage: 'Gói Âm thanh - Ánh sáng Sân khấu Line Array 1200 khách',
    contractValue: '₫68,000,000',
    contractStatus: 'ĐÃ KÝ HỢP ĐỒNG',
    unreadCount: 2,
    hasQuote: true,
    hasContract: true,
    lastMessageTime: '14:25',
    messages: [
      {
        id: 'm1',
        sender: 'partner',
        text: 'Chào anh Đại, bên em đang chốt layout âm thanh cho sân khấu chính của sự kiện TechFest 2026.',
        time: '13:45',
        status: 'read'
      },
      {
        id: 'm2',
        sender: 'me',
        text: 'Chào anh Tuấn! Bên em đã nhận thông số sảnh chính SECC 1.200 khách rồi ạ. Dàn loa Line Array JBL VTX bên em đủ công suất phủ đều toàn sảnh.',
        time: '13:50',
        status: 'read'
      },
      {
        id: 'm3',
        sender: 'partner',
        text: 'Tuyệt vời. Anh có thể gửi lại bảng báo giá chi tiết và sơ đồ bố trí loa (Sound Plot) cho ban kỹ thuật bên em xem trước được không?',
        time: '14:02',
        status: 'read'
      },
      {
        id: 'm4',
        sender: 'me',
        type: 'quote',
        quoteData: {
          packageName: 'Gói Âm thanh Line Array Hội nghị 1200 Pax',
          price: '₫68,000,000',
          items: [
            'Hệ thống 12 Loa Line Array JBL VTX A8 & 4 Sub G28',
            'Mixer Digital Yamaha CL5 + Rio3224-D2',
            '8 Micro không dây Shure Axient Digital cao cấp',
            'Đội ngũ 3 Kỹ sư âm thanh & Kỹ thuật viên trực 3 ngày'
          ]
        },
        time: '14:15',
        status: 'read'
      },
      {
        id: 'm5',
        sender: 'partner',
        text: 'Bên em duyệt phương án này nhé! Lịch khảo sát mặt bằng tại sảnh A SECC lúc 09:00 sáng Thứ Sáu này anh nhé.',
        time: '14:24',
        status: 'delivered'
      },
      {
        id: 'm6',
        sender: 'partner',
        text: 'Em đính kèm bản vẽ layout sảnh và thông số nguồn điện 3 pha SECC cấp cho bên anh.',
        time: '14:25',
        status: 'delivered',
        attachment: {
          name: 'SECC_HallA_Power_Layout_TechFest2026.pdf',
          size: '3.4 MB',
          type: 'pdf'
        }
      }
    ]
  },
  {
    id: 'conv-v-2',
    partnerId: 'org-2',
    partnerName: 'Lê Hoàng Yến',
    partnerRole: 'Giám đốc Sự kiện',
    partnerCompany: 'An Phú Event & Media',
    partnerAvatar: 'HY',
    partnerPhone: '0908 678 234',
    partnerEmail: 'yen.le@anphugroup.com',
    partnerOnline: true,
    eventName: 'Gala Dinner Kỷ niệm 15 năm Tập đoàn An Phú',
    eventDate: '28/11/2026',
    eventVenue: 'Khách sạn The Reverie Saigon, Quận 1',
    servicePackage: 'Sân khấu thiết kế 3D, Màn hình LED P2.5 & Ánh sáng Gala',
    contractValue: '₫95,000,000',
    contractStatus: 'CHỜ ĐẶT CỌC',
    unreadCount: 0,
    hasQuote: true,
    hasContract: true,
    lastMessageTime: '11:30',
    messages: [
      {
        id: 'm21',
        sender: 'partner',
        text: 'Anh Đại ơi, mẫu màn hình LED cong P2.5 bên anh có kịp lắp trước 14:00 ngày 28/11 để bên em chạy tổng duyệt visual không?',
        time: '11:10',
        status: 'read'
      },
      {
        id: 'm22',
        sender: 'me',
        text: 'Dạ kịp chị Yến nhé. Đội kỹ thuật sẽ vào setup từ 22:00 đêm hôm trước (27/11), đến 10:00 sáng 28/11 là xong toàn bộ để bàn giao test tín hiệu ạ.',
        time: '11:20',
        status: 'read'
      },
      {
        id: 'm23',
        sender: 'partner',
        text: 'Ok anh! Phòng kế toán bên em đang làm thủ tục thanh toán tạm ứng 50% theo hợp đồng nha.',
        time: '11:30',
        status: 'read'
      }
    ]
  },
  {
    id: 'conv-v-3',
    partnerId: 'org-3',
    partnerName: 'Trần Quốc Duy',
    partnerRole: 'Project Manager',
    partnerCompany: 'VietEvent Agency',
    partnerAvatar: 'QD',
    partnerPhone: '0977 123 789',
    partnerEmail: 'duy.tran@vietevent.pro',
    partnerOnline: false,
    eventName: 'Lễ hội Âm nhạc Mùa hè Summer Beats 2026',
    eventDate: '05/12/2026',
    eventVenue: 'Công viên Bờ sông Sài Gòn, Thủ Đức',
    servicePackage: 'Âm thanh Biểu diễn Live Band Ngoài trời công suất lớn',
    contractValue: '₫120,000,000',
    contractStatus: 'ĐANG THẢO LUẬN',
    unreadCount: 0,
    hasQuote: true,
    hasContract: false,
    lastMessageTime: 'Hôm qua',
    messages: [
      {
        id: 'm31',
        sender: 'partner',
        text: 'Chào bạn, bên mình cần báo giá trọn gói âm thanh ngoài trời cho band nhạc rock và DJ đánh xuyên đêm 6 tiếng.',
        time: 'Hôm qua 16:15',
        status: 'read'
      },
      {
        id: 'm32',
        sender: 'me',
        text: 'Dạ bên em đã gửi bản đề xuất cấu hình Rider âm thanh chi tiết kèm dự toán rồi ạ. Anh Duy kiểm tra email hoặc mục Báo giá trên hệ thống nhé.',
        time: 'Hôm qua 16:40',
        status: 'read'
      }
    ]
  },
  {
    id: 'conv-v-4',
    partnerId: 'org-4',
    partnerName: 'Phạm Thảo Linh',
    partnerRole: 'HR & Culture Lead',
    partnerCompany: 'FPT Software HCM',
    partnerAvatar: 'TL',
    partnerPhone: '0933 456 890',
    partnerEmail: 'linhpt@fsoft.com.vn',
    partnerOnline: false,
    eventName: 'Ngày hội Gia đình & Teambuilding FPT 2026',
    eventDate: '12/12/2026',
    eventVenue: 'Khu du lịch Văn Thánh, Bình Thạnh',
    servicePackage: 'Hệ thống Loa di động & Backdrop Chụp ảnh sự kiện',
    contractValue: '₫28,000,000',
    contractStatus: 'HOÀN THÀNH',
    unreadCount: 0,
    hasQuote: false,
    hasContract: true,
    lastMessageTime: '23 Th10',
    messages: [
      {
        id: 'm41',
        sender: 'partner',
        text: 'Cảm ơn team Prestige Planner đã hỗ trợ âm thanh rất nhiệt tình hôm vừa rồi nhé. Mọi người ai cũng khen loa nghe rõ và micro không bị hú.',
        time: '23 Th10 18:00',
        status: 'read'
      },
      {
        id: 'm42',
        sender: 'me',
        text: 'Dạ em cảm ơn chị Linh và quý công ty đã tin tưởng lựa chọn dịch vụ của bên em ạ!',
        time: '23 Th10 18:05',
        status: 'read'
      }
    ]
  }
];

// Mock initial conversations for Organizer role
const INITIAL_ORGANIZER_CONVERSATIONS = [
  {
    id: 'conv-o-1',
    partnerId: 'v-1',
    partnerName: 'Prestige Sound & Stage Solutions',
    partnerRole: 'Nhà cung cấp Dịch vụ (Vendor)',
    partnerCompany: 'Đại diện: Lê Phan Quốc Đại (Kỹ sư âm thanh)',
    partnerAvatar: 'PS',
    partnerPhone: '0908 123 456',
    partnerEmail: 'contact@prestigesound.vn',
    partnerOnline: true,
    eventName: 'TechFest Vietnam 2026 - Innovation Summit',
    eventDate: '15/11/2026 - 17/11/2026',
    eventVenue: 'Trung tâm Hội chợ và Triển lãm Sài Gòn (SECC), Q.7, TP.HCM',
    servicePackage: 'Gói Âm thanh - Ánh sáng Sân khấu Line Array 1200 khách',
    contractValue: '₫68,000,000',
    contractStatus: 'ĐÃ KÝ HỢP ĐỒNG',
    unreadCount: 1,
    hasQuote: true,
    hasContract: true,
    lastMessageTime: '14:26',
    messages: [
      {
        id: 'mo1',
        sender: 'me',
        text: 'Chào anh Đại, bên em đang chốt layout âm thanh cho sân khấu chính của sự kiện TechFest 2026.',
        time: '13:45',
        status: 'read'
      },
      {
        id: 'mo2',
        sender: 'partner',
        text: 'Chào anh Tuấn! Bên em đã nhận thông số sảnh chính SECC 1.200 khách rồi ạ. Dàn loa Line Array JBL VTX bên em đủ công suất phủ đều toàn sảnh.',
        time: '13:50',
        status: 'read'
      },
      {
        id: 'mo3',
        sender: 'me',
        text: 'Tuyệt vời. Anh có thể gửi lại bảng báo giá chi tiết và sơ đồ bố trí loa (Sound Plot) cho ban kỹ thuật bên em xem trước được không?',
        time: '14:02',
        status: 'read'
      },
      {
        id: 'mo4',
        sender: 'partner',
        type: 'quote',
        quoteData: {
          packageName: 'Gói Âm thanh Line Array Hội nghị 1200 Pax',
          price: '₫68,000,000',
          items: [
            'Hệ thống 12 Loa Line Array JBL VTX A8 & 4 Sub G28',
            'Mixer Digital Yamaha CL5 + Rio3224-D2',
            '8 Micro không dây Shure Axient Digital cao cấp',
            'Đội ngũ 3 Kỹ sư âm thanh & Kỹ thuật viên trực 3 ngày'
          ]
        },
        time: '14:15',
        status: 'read'
      },
      {
        id: 'mo5',
        sender: 'me',
        text: 'Bên em duyệt phương án này nhé! Lịch khảo sát mặt bằng tại sảnh A SECC lúc 09:00 sáng Thứ Sáu này anh nhé.',
        time: '14:24',
        status: 'read'
      },
      {
        id: 'mo6',
        sender: 'partner',
        text: 'Dạ vâng anh Tuấn, em đã ghi nhận lịch hẹn sáng Thứ Sáu. Đội ngũ kỹ thuật bên em sẽ có mặt đúng giờ kèm máy đo âm học phòng!',
        time: '14:26',
        status: 'delivered'
      }
    ]
  },
  {
    id: 'conv-o-2',
    partnerId: 'v-2',
    partnerName: 'StageMaster Pro LED & Event Decor',
    partnerRole: 'Nhà cung cấp Dịch vụ (Vendor)',
    partnerCompany: 'Đại diện: Vũ Hoàng Long (Giám đốc Kỹ thuật)',
    partnerAvatar: 'SM',
    partnerPhone: '0918 333 777',
    partnerEmail: 'sales@stagemaster.vn',
    partnerOnline: true,
    eventName: 'TechFest Vietnam 2026 - Innovation Summit',
    eventDate: '15/11/2026 - 17/11/2026',
    eventVenue: 'Trung tâm Triển lãm SECC, Q.7',
    servicePackage: 'Màn hình LED P2.5 độ nét cao 12m x 4m & Khung Truss Sân khấu',
    contractValue: '₫52,000,000',
    contractStatus: 'CHỜ DUYỆT BÁO GIÁ',
    unreadCount: 0,
    hasQuote: true,
    hasContract: false,
    lastMessageTime: '11:15',
    messages: [
      {
        id: 'mo21',
        sender: 'me',
        text: 'Chào StageMaster, bên mình cần màn hình LED P2.5 tỷ lệ 21:9 cho sân khấu TechFest 2026.',
        time: '10:30',
        status: 'read'
      },
      {
        id: 'mo22',
        sender: 'partner',
        text: 'Dạ chào Ban tổ chức! Màn LED P2.5 bên em có tần số quét 3840Hz, quay phim 4K không bao giờ bị sọc nhiễu. Em gửi kích thước khuyến nghị 12m x 4m.',
        time: '11:15',
        status: 'read'
      }
    ]
  },
  {
    id: 'conv-o-3',
    partnerId: 'v-3',
    partnerName: 'Hoàng Kim Catering & Hospitality',
    partnerRole: 'Nhà cung cấp Dịch vụ (Vendor)',
    partnerCompany: 'Đại diện: Nguyễn Thị Mai (F&B Manager)',
    partnerAvatar: 'HK',
    partnerPhone: '0938 999 111',
    partnerEmail: 'mai.nguyen@hoangkimcatering.vn',
    partnerOnline: false,
    eventName: 'Hội nghị Khách hàng Doanh nhân 2026',
    eventDate: '02/12/2026',
    eventVenue: 'Gem Center, Quận 1, TP.HCM',
    servicePackage: 'Tiệc Teabreak Cao cấp & Bàn VIP Canape 400 Khách',
    contractValue: '₫42,000,000',
    contractStatus: 'ĐÃ XÁC NHẬN',
    unreadCount: 0,
    hasQuote: true,
    hasContract: true,
    lastMessageTime: 'Hôm qua',
    messages: [
      {
        id: 'mo31',
        sender: 'partner',
        text: 'Em chào BTC, menu tiệc trà gồm 10 loại bánh ngọt Pháp và trà hoa thảo mộc bên em đã chuẩn bị xong file mẫu.',
        time: 'Hôm qua 15:20',
        status: 'read'
      },
      {
        id: 'mo32',
        sender: 'me',
        text: 'Ok chị Mai, bên em chốt menu số 2 nhé. Đảm bảo nhân viên phục vụ mặc đồng phục chuẩn vest đen giúp em.',
        time: 'Hôm qua 15:45',
        status: 'read'
      }
    ]
  },
  {
    id: 'conv-o-4',
    partnerId: 'v-4',
    partnerName: 'Golden Lens Media & Livestream Studio',
    partnerRole: 'Nhà cung cấp Dịch vụ (Vendor)',
    partnerCompany: 'Đại diện: Đặng Quang Huy (Đạo diễn hình ảnh)',
    partnerAvatar: 'GL',
    partnerPhone: '0903 555 666',
    partnerEmail: 'contact@goldenlens.vn',
    partnerOnline: false,
    eventName: 'Gala Âm Nhạc & Countdown 2027',
    eventDate: '31/12/2026',
    eventVenue: 'Phố đi bộ Nguyễn Huệ, Quận 1',
    servicePackage: 'Livestream Đa góc máy 4K & Drone FPV Trên không',
    contractValue: '₫35,000,000',
    contractStatus: 'HOÀN THÀNH',
    unreadCount: 0,
    hasQuote: false,
    hasContract: true,
    lastMessageTime: '20 Th10',
    messages: [
      {
        id: 'mo41',
        sender: 'partner',
        text: 'Kịch bản phân cảnh 4 góc máy đã được đạo diễn duyệt xong rồi anh nhé.',
        time: '20 Th10 09:30',
        status: 'read'
      }
    ]
  }
];

const QUICK_REPLIES = [
  'Gửi báo giá chính thức kèm chiết khấu',
  'Xác nhận lịch khảo sát hiện trường lúc 09:00',
  'Đã nhận thông số kỹ thuật, bên em đang kiểm tra',
  'Vui lòng bổ sung thêm thông số công suất điện',
  'Hợp đồng đã được phê duyệt, đang làm thủ tục cọc'
];

const EMOJIS = ['👍', '🤝', '📋', '🎵', '🚀', '⭐', '❤️', '🙏', '⚡', '🎉'];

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

  const storageKey = `prestige_chat_conversations_v3_${currentRole}`;

  // State: Conversations list
  const [conversations, setConversations] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Could not read chat from localStorage', e);
    }
    return currentRole === 'VENDOR' ? INITIAL_VENDOR_CONVERSATIONS : INITIAL_ORGANIZER_CONVERSATIONS;
  });

  // State: Active selected conversation
  const [activeConvId, setActiveConvId] = useState(() => {
    return conversations[0]?.id || '';
  });

  const activeConversation = useMemo(() => {
    return conversations.find((c) => c.id === activeConvId) || conversations[0];
  }, [conversations, activeConvId]);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState('ALL'); // 'ALL' | 'UNREAD' | 'QUOTES' | 'CONTRACTS'

  // Chat message input state
  const [inputMessage, setInputMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isDetailSidebarOpen, setIsDetailSidebarOpen] = useState(false);

  // Modals state
  const [selectedQuoteDetail, setSelectedQuoteDetail] = useState(null);

  const messagesContainerRef = useRef(null);
  const fileInputRef = useRef(null);

  // Auto-scroll to bottom of messages inside container only (never scrolling the parent window)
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

  // Persist conversations
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(conversations));
    } catch (e) {
      console.warn('Could not save chat to localStorage', e);
    }
  }, [conversations, storageKey]);


  // Filtered conversations list
  const filteredConversations = useMemo(() => {
    return conversations.filter((conv) => {
      // Filter by search
      const query = searchQuery.trim().toLowerCase();
      const matchSearch =
        !query ||
        conv.partnerName.toLowerCase().includes(query) ||
        conv.partnerCompany.toLowerCase().includes(query) ||
        conv.eventName.toLowerCase().includes(query) ||
        conv.servicePackage.toLowerCase().includes(query);

      // Filter by tab
      if (filterTab === 'UNREAD') return matchSearch && conv.unreadCount > 0;
      if (filterTab === 'QUOTES') return matchSearch && conv.hasQuote;
      if (filterTab === 'CONTRACTS') return matchSearch && conv.hasContract;
      return matchSearch;
    });
  }, [conversations, searchQuery, filterTab]);

  // Select conversation and mark as read
  const handleSelectConversation = (convId) => {
    setActiveConvId(convId);
    setConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
    );
  };

  // Send message
  const handleSendMessage = (textToSend = inputMessage, customAttachment = null) => {
    const text = typeof textToSend === 'string' ? textToSend.trim() : '';
    if (!text && !customAttachment) return;

    const now = new Date();
    const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    const newMessage = {
      id: `m-${Date.now()}`,
      sender: 'me',
      text: text,
      time: timeStr,
      status: 'sent',
      attachment: customAttachment || undefined
    };

    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id === activeConvId) {
          return {
            ...conv,
            lastMessageTime: timeStr,
            messages: [...conv.messages, newMessage]
          };
        }
        return conv;
      })
    );

    setInputMessage('');
    setShowEmojiPicker(false);

    // Simulate partner typing and reply after 1.8s
    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      const partnerReplies = currentRole === 'VENDOR'
        ? [
            'Cảm ơn anh Đại! Bên em đã nhận thông tin và sẽ phản hồi lại ngay sau khi họp với ban giám đốc.',
            'Bên em đồng ý với phương án này, anh gửi thêm lịch phân bổ nhân sự kỹ thuật qua giúp em nhé.',
            'Dạ vâng, bên em đã note lại thông tin setup vào checklist điều phối sự kiện rồi ạ!',
            'Anh kiểm tra giúp em email nhé, kế toán vừa gửi xác nhận ủy nhiệm chi tiền cọc cho đơn vị anh.'
          ]
        : [
            'Dạ vâng anh Tuấn, đội ngũ Prestige Planner cam kết chất lượng âm thanh - ánh sáng tốt nhất cho sự kiện của anh!',
            'Bên em đã chuẩn bị sẵn sàng toàn bộ thiết bị dự phòng (backup) theo đúng tiêu chuẩn hợp đồng.',
            'Dạ anh yên tâm, 08:30 sáng Thứ Sáu kỹ thuật bên em sẽ có mặt tại sảnh chính để test tín hiệu cùng BTC.',
            'Bên em vừa cập nhật lại file báo giá có thêm ưu đãi chiết khấu 5% cho khách hàng thân thiết rồi ạ!'
          ];

      const replyText = partnerReplies[Math.floor(Math.random() * partnerReplies.length)];
      const replyTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

      const replyMessage = {
        id: `m-reply-${Date.now()}`,
        sender: 'partner',
        text: replyText,
        time: replyTime,
        status: 'delivered'
      };

      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id === activeConvId) {
            return {
              ...conv,
              lastMessageTime: replyTime,
              messages: [...conv.messages, replyMessage]
            };
          }
          return conv;
        })
      );
    }, 1800);
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Simulate file upload
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const attachment = {
      name: file.name,
      size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
      type: file.type.includes('image') ? 'image' : 'pdf'
    };

    handleSendMessage(`Đã gửi tệp đính kèm: ${file.name}`, attachment);
    toast.success(`Đã gửi tệp: ${file.name}`);
  };


  const handleExitChat = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(currentRole === 'VENDOR' ? '/vendor/dashboard' : '/organizer/dashboard');
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-50 dark:bg-slate-950 select-none">
      {/* ======================================================== */}
      {/* TOP FULL-SCREEN MESSENGER NAVIGATION BAR                 */}
      {/* ======================================================== */}
      <header className="flex h-14 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 sm:px-6 shadow-2xs backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 shrink-0 z-30">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExitChat}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-100 hover:text-primary transition dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            title="Quay lại trang trước"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Quay lại</span>
          </button>

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-800" />

          <div className="flex items-center gap-2.5">
            <img src={logo} alt="Prestige Planner" className="h-7 w-auto object-contain" />
            <span className="hidden md:inline-block text-xs font-bold text-slate-400">
              | Hệ thống Chat & Trao đổi trực tiếp
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-100/80 px-3 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-950/60 dark:border-indigo-900/80 dark:text-indigo-300">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>
              {currentRole === 'VENDOR' ? 'Tài khoản: Nhà cung cấp (Vendor)' : 'Tài khoản: Ban Tổ Chức (Organizer)'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleExitChat}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition dark:border-slate-800 dark:text-slate-400 cursor-pointer"
            title="Đóng cửa sổ Chat toàn màn hình"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* ======================================================== */}
      {/* MAIN CHAT WORKSPACE (Fills entire screen below header)    */}
      {/* ======================================================== */}
      <div className="flex flex-1 min-h-0 w-full overflow-hidden">
        {/* ======================================================== */}
        {/* 1. LEFT SIDEBAR: CONVERSATIONS LIST                      */}
        {/* ======================================================== */}
        <div className="flex w-72 sm:w-80 shrink-0 flex-col border-r border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-sm z-10 min-w-0">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-primary to-indigo-600 text-white shadow-md shadow-primary/25">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-black tracking-tight text-slate-900 dark:text-white">
                  Tin nhắn & Trao đổi
                </h2>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  Vai trò: {currentRole === 'VENDOR' ? 'Đối tác Vendor' : 'Nhà tổ chức'}
                </span>
              </div>
            </div>

            <button
              onClick={() => toast.success('Đã làm mới danh sách cuộc hội thoại!')}
              title="Làm mới"
              className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-800 transition dark:border-slate-800"
            >
              <Sparkles className="h-4 w-4 text-primary" />
            </button>
          </div>

          {/* Search bar */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm kiếm đối tác, sự kiện, gói dịch vụ..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs font-medium outline-none transition focus:border-primary focus:bg-white dark:border-slate-800 dark:bg-slate-800/60 dark:text-white"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                ✕
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'UNREAD', label: 'Chưa đọc' },
              { id: 'QUOTES', label: 'Báo giá' },
              { id: 'CONTRACTS', label: 'Hợp đồng' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterTab(tab.id)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition whitespace-nowrap ${
                  filterTab === tab.id
                    ? 'bg-primary text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 no-scrollbar">
          {filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-slate-400">
              <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-30" />
              <p className="text-xs font-medium">Không tìm thấy cuộc hội thoại nào phù hợp</p>
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const isSelected = conv.id === activeConvId;
              const lastMsg = conv.messages[conv.messages.length - 1];

              return (
                <div
                  key={conv.id}
                  onClick={() => handleSelectConversation(conv.id)}
                  className={`relative flex items-start gap-3 p-4 cursor-pointer transition-all hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                    isSelected
                      ? 'bg-primary/5 dark:bg-primary/10 border-l-4 border-primary'
                      : ''
                  }`}
                >
                  {/* Avatar with Status indicator */}
                  <div className="relative shrink-0">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-sm font-black text-white shadow-sm">
                      {conv.partnerAvatar}
                    </div>
                    {conv.partnerOnline && (
                      <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <h4 className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {conv.partnerName}
                      </h4>
                      <span className="text-[10px] font-bold text-slate-400">
                        {conv.lastMessageTime}
                      </span>
                    </div>

                    <p className="text-[11px] font-medium text-slate-500 truncate mb-1.5">
                      {conv.partnerCompany}
                    </p>

                    {/* Context Tag: Event & Service */}
                    <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-300 max-w-full truncate mb-1">
                      <Calendar className="h-3 w-3 text-primary shrink-0" />
                      <span className="truncate">{conv.eventName}</span>
                    </div>

                    {/* Last message preview */}
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate flex items-center gap-1">
                      {lastMsg?.sender === 'me' && (
                        <span className="text-primary font-bold">Bạn:</span>
                      )}
                      {lastMsg?.type === 'quote' ? (
                        <span className="text-emerald-600 font-bold">📋 Báo giá dịch vụ</span>
                      ) : lastMsg?.attachment ? (
                        <span className="text-indigo-600 font-bold">📎 [Tệp đính kèm]</span>
                      ) : (
                        lastMsg?.text || 'Bắt đầu cuộc trò chuyện...'
                      )}
                    </p>
                  </div>

                  {/* Unread Badge */}
                  {conv.unreadCount > 0 && (
                    <span className="shrink-0 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-black text-white shadow-xs animate-pulse">
                      {conv.unreadCount}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. CENTER PANEL: ACTIVE CHAT STREAM                      */}
      {/* ======================================================== */}
      <div className="flex flex-1 flex-col overflow-hidden bg-slate-50/50 dark:bg-slate-950 min-w-0 max-w-full">
        {activeConversation ? (
          <>
            {/* Top Bar */}
            <div className="flex items-center justify-between border-b border-slate-200/80 bg-white/95 px-6 py-3.5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90 shadow-xs z-10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-sm font-black text-white shadow-sm">
                    {activeConversation.partnerAvatar}
                  </div>
                  {activeConversation.partnerOnline && (
                    <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                      {activeConversation.partnerName}
                    </h3>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                      {activeConversation.partnerRole}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate flex items-center gap-1.5">
                    <span>{activeConversation.partnerCompany}</span>
                    <span>•</span>
                    <span className={activeConversation.partnerOnline ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
                      {activeConversation.partnerOnline ? 'Đang trực tuyến' : 'Ngoại tuyến'}
                    </span>
                  </p>
                </div>
              </div>

              {/* Header Right Actions */}
              <div className="flex items-center gap-2">

                <button
                  type="button"
                  onClick={() => setIsDetailSidebarOpen(!isDetailSidebarOpen)}
                  className={`rounded-xl border p-2 transition ${
                    isDetailSidebarOpen
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800'
                  }`}
                  title={isDetailSidebarOpen ? 'Thu gọn thông tin sự kiện' : 'Mở rộng thông tin sự kiện'}
                >
                  <Info className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Event & Service Context Ribbon */}
            <div className="flex items-center justify-between gap-3 border-b border-indigo-100 bg-gradient-to-r from-indigo-50/80 via-purple-50/50 to-blue-50/80 px-6 py-2.5 text-xs text-slate-700 dark:border-indigo-950 dark:from-indigo-950/30 dark:to-purple-950/20 dark:text-slate-300">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-primary text-white text-[10px] font-black shrink-0">
                  ⚡
                </span>
                <span className="font-bold text-slate-900 dark:text-white truncate">
                  {activeConversation.eventName}
                </span>
                <span className="text-slate-400">|</span>
                <span className="text-slate-600 dark:text-slate-400 truncate">
                  Gói: <strong className="text-primary font-semibold">{activeConversation.servicePackage}</strong>
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-800 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-400">
                  {activeConversation.contractStatus} ({activeConversation.contractValue})
                </span>
              </div>
            </div>

            {/* Messages Scroll Area */}
            <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 no-scrollbar">
              {/* Date divider */}
              <div className="flex items-center justify-center my-2">
                <span className="rounded-full bg-slate-200/70 dark:bg-slate-800 px-3 py-1 text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  Hôm nay
                </span>
              </div>

              {activeConversation.messages.map((msg) => {
                const isMe = msg.sender === 'me';

                return (
                  <div
                    key={msg.id}
                    className={`flex items-end gap-2.5 ${isMe ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isMe && (
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-xs font-black text-white shrink-0 shadow-xs mb-1">
                        {activeConversation.partnerAvatar}
                      </div>
                    )}

                    <div
                      className={`relative max-w-lg rounded-[22px] px-4 py-3 shadow-xs ${
                        isMe
                          ? 'bg-gradient-to-r from-primary to-indigo-600 text-white rounded-br-none'
                          : 'bg-white text-slate-800 border border-slate-200/80 rounded-bl-none dark:bg-slate-900 dark:border-slate-800 dark:text-white'
                      }`}
                    >
                      {/* Quote Card inside chat */}
                      {msg.type === 'quote' && msg.quoteData ? (
                        <div className="space-y-2.5 text-left mb-1">
                          <div className="flex items-center justify-between border-b border-white/20 pb-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-100">
                              📋 Báo giá dịch vụ chính thức
                            </span>
                            <span className="text-base font-black text-amber-300">
                              {msg.quoteData.price}
                            </span>
                          </div>
                          <p className="text-xs font-bold">{msg.quoteData.packageName}</p>
                          <ul className="text-[11px] space-y-1 text-indigo-50/90 list-disc list-inside">
                            {msg.quoteData.items.map((it, idx) => (
                              <li key={idx} className="truncate">{it}</li>
                            ))}
                          </ul>
                          <button
                            type="button"
                            onClick={() => setSelectedQuoteDetail(msg.quoteData)}
                            className="mt-2 w-full rounded-xl bg-white/20 hover:bg-white/30 py-1.5 text-center text-xs font-bold text-white transition backdrop-blur-xs"
                          >
                            Xem chi tiết bảng dự toán & bóc tách
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs sm:text-sm font-normal leading-relaxed whitespace-pre-wrap">
                          {msg.text}
                        </p>
                      )}

                      {/* Attachment Card */}
                      {msg.attachment && (
                        <div
                          className={`mt-2.5 flex items-center justify-between gap-3 rounded-xl p-2.5 border ${
                            isMe
                              ? 'bg-black/15 border-white/10 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-800 dark:bg-slate-800 dark:border-slate-700 dark:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="h-6 w-6 text-red-400 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">{msg.attachment.name}</p>
                              <span className="text-[10px] opacity-75">{msg.attachment.size}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toast.success(`Đang tải file ${msg.attachment.name}...`)}
                            className="rounded-lg p-1.5 hover:bg-white/20 transition shrink-0"
                            title="Tải tệp"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                        </div>
                      )}

                      {/* Timestamp & read status */}
                      <div
                        className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                          isMe ? 'text-indigo-200' : 'text-slate-400'
                        }`}
                      >
                        <span>{msg.time}</span>
                        {isMe && (
                          <span>
                            {msg.status === 'read' ? (
                              <CheckCheck className="h-3 w-3 text-cyan-300 inline" />
                            ) : (
                              <Check className="h-3 w-3 inline" />
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Partner Typing Indicator */}
              {isTyping && (
                <div className="flex items-center gap-2 text-slate-400 text-xs italic">
                  <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-600">
                    {activeConversation.partnerAvatar}
                  </div>
                  <div className="flex items-center gap-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-2 shadow-xs">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce" />
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce [animation-delay:0.2s]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce [animation-delay:0.4s]" />
                    <span className="ml-2 text-[11px] font-semibold text-slate-500">
                      {activeConversation.partnerName} đang soạn tin...
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Reply Suggestions */}
            <div className="border-t border-slate-200/60 bg-white/70 px-6 py-2 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/60">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                <span className="text-[10px] font-black uppercase text-slate-400 shrink-0 flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-primary" /> Mẫu nhanh:
                </span>
                {QUICK_REPLIES.map((reply, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleSendMessage(reply)}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-600 shadow-2xs hover:border-primary hover:text-primary transition whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            </div>

            {/* Input Bar */}
            <div className="relative border-t border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              {/* Emojis Popup */}
              {showEmojiPicker && (
                <div className="absolute bottom-full left-4 mb-2 flex items-center gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-800 animate-in fade-in zoom-in-95 duration-150">
                  {EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        setInputMessage((prev) => prev + emoji);
                        setShowEmojiPicker(false);
                      }}
                      className="rounded-xl p-2 text-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                {/* File Upload Button */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl p-2.5 text-slate-500 hover:bg-slate-100 hover:text-primary transition dark:hover:bg-slate-800"
                  title="Đính kèm tệp PDF / hình ảnh"
                >
                  <Paperclip className="h-5 w-5" />
                </button>

                {/* Emoji toggle */}
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                  className={`rounded-xl p-2.5 transition ${
                    showEmojiPicker
                      ? 'text-primary bg-primary/10'
                      : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title="Biểu cảm"
                >
                  <Smile className="h-5 w-5" />
                </button>

                {/* Main text input */}
                <div className="relative flex-1">
                  <textarea
                    rows={1}
                    placeholder="Nhập nội dung tin nhắn trao đổi... (Enter để gửi, Shift+Enter xuống dòng)"
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    onKeyDown={handleKeyPress}
                    className="w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs sm:text-sm font-medium outline-none transition focus:border-primary focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                {/* Send Button */}
                <button
                  type="button"
                  onClick={() => handleSendMessage()}
                  disabled={!inputMessage.trim()}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-white shadow-md shadow-primary/25 hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition active:scale-95"
                  title="Gửi tin nhắn"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex h-full items-center justify-center p-8 text-center text-slate-400">
            <div>
              <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-30 text-primary" />
              <h3 className="text-base font-bold text-slate-700">Chọn cuộc trò chuyện</h3>
              <p className="text-xs text-slate-400 mt-1">Chọn đối tác từ danh sách bên trái để bắt đầu trao đổi chi tiết</p>
            </div>
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* 3. RIGHT PANEL: PARTNER & EVENT DETAILS (COLLAPSIBLE)    */}
      {/* ======================================================== */}
      {isDetailSidebarOpen && activeConversation && (
        <div className="flex w-80 shrink-0 flex-col border-l border-slate-200/80 bg-white p-5 overflow-y-auto no-scrollbar dark:border-slate-800 dark:bg-slate-900 shadow-sm z-10 space-y-5">
          {/* Partner Card */}
          <div className="text-center pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-3xl bg-gradient-to-br from-indigo-500 to-purple-600 text-xl font-black text-white shadow-md shadow-indigo-500/20 mb-3">
              {activeConversation.partnerAvatar}
            </div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              {activeConversation.partnerName}
            </h3>
            <p className="text-xs font-semibold text-primary mt-0.5">
              {activeConversation.partnerRole}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {activeConversation.partnerCompany}
            </p>

            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-bold text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Đã xác thực danh tính trên Sàn
            </div>
          </div>

          {/* Contact Details */}
          <div className="space-y-3">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Thông tin liên hệ
            </h4>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
                <span className="text-slate-500 font-medium">Hotline / Zalo:</span>
                <span className="font-bold text-slate-900 dark:text-white">{activeConversation.partnerPhone}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
                <span className="text-slate-500 font-medium">Email:</span>
                <span className="font-bold text-slate-900 dark:text-white truncate max-w-[160px]">{activeConversation.partnerEmail}</span>
              </div>
            </div>
          </div>

          {/* Event Context Card */}
          <div className="space-y-3">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Sự kiện đang hợp tác
            </h4>
            <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/50 to-purple-50/30 p-3.5 space-y-2 text-xs dark:border-indigo-950 dark:from-slate-800 dark:to-slate-800/60">
              <p className="font-bold text-slate-900 dark:text-white leading-snug">
                {activeConversation.eventName}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>{activeConversation.eventDate}</span>
              </div>
              <div className="flex items-start gap-1.5 text-[11px] text-slate-500">
                <MapPin className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                <span className="line-clamp-2">{activeConversation.eventVenue}</span>
              </div>
            </div>
          </div>

          {/* Contract & Financials */}
          <div className="space-y-3">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Giá trị hợp đồng dự kiến
            </h4>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-1.5 text-xs dark:border-emerald-950 dark:bg-emerald-950/20">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">Trạng thái:</span>
                <span className="font-black text-emerald-700 dark:text-emerald-400">
                  {activeConversation.contractStatus}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">Tổng ngân sách:</span>
                <span className="text-base font-black text-slate-900 dark:text-white">
                  {activeConversation.contractValue}
                </span>
              </div>
            </div>
          </div>

          {/* Shared Files & Documents */}
          <div className="space-y-2.5">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Tài liệu & Hồ sơ kỹ thuật
            </h4>
            <div className="space-y-1.5 text-xs">
              {[
                { name: 'Hop_dong_nguyen_tac_dich_vu.pdf', size: '1.8 MB' },
                { name: 'Technical_Rider_Audio_Lighting.pdf', size: '4.2 MB' },
                { name: 'So_do_mat_bang_sanh_SECC.dwg', size: '8.5 MB' }
              ].map((doc, idx) => (
                <div
                  key={idx}
                  onClick={() => toast.success(`Đang mở tài liệu: ${doc.name}`)}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 hover:bg-slate-50 cursor-pointer transition dark:border-slate-800 dark:hover:bg-slate-800/60"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 text-primary shrink-0" />
                    <span className="truncate text-slate-700 dark:text-slate-300 font-semibold">{doc.name}</span>
                  </div>
                  <Download className="h-3.5 w-3.5 text-slate-400 shrink-0 hover:text-primary" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      </div>



      {/* ======================================================== */}
      {/* 5. MODAL: QUOTE DETAIL BREAKDOWN                         */}
      {/* ======================================================== */}
      {selectedQuoteDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-lg rounded-[28px] border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary">
                  BÁO GIÁ CHI TIẾT
                </span>
                <h3 className="text-base font-black text-slate-900 dark:text-white mt-1">
                  {selectedQuoteDetail.packageName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQuoteDetail(null)}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="my-5 space-y-3">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Hạng mục thiết bị & nhân sự cung cấp:
              </h4>
              <div className="space-y-2 text-xs">
                {selectedQuoteDetail.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-2.5 text-slate-800 dark:text-slate-200"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-center dark:border-indigo-950 dark:bg-indigo-950/20">
                <span className="text-xs font-medium text-slate-500">Tổng chi phí gói trọn gói:</span>
                <p className="text-2xl font-black text-primary mt-0.5">
                  {selectedQuoteDetail.price}
                </p>
                <span className="text-[10px] text-slate-400">Đã bao gồm thuế GTGT và kỹ thuật viên trực hiện trường</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedQuoteDetail(null);
                  toast.success('Đã tải xuống bảng dự toán PDF thành công!');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
              >
                <Download className="h-4 w-4" />
                Tải bản PDF
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedQuoteDetail(null);
                  handleSendMessage('Bên em đồng ý duyệt phương án báo giá này. Hãy tiến hành soạn thảo hợp đồng chính thức nhé!');
                  toast.success('Đã gửi phản hồi chấp thuận báo giá!');
                }}
                className="rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary/95 transition"
              >
                Chấp thuận báo giá này
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatPage;
