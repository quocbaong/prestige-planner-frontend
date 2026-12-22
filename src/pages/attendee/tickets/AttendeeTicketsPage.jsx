import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { createPortal } from 'react-dom';
import ConfirmActionModal from '@/components/modals/ConfirmActionModal';
import { QRCodeSVG } from 'qrcode.react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Share2,
  Download,
  MapPin,
  Calendar,
  Clock,
  Wallet,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
  Tag,
  Search,
  ChevronRight,
  ChevronLeft,
  Layers,
  XCircle,
  MessageSquare,
  Send,
  RefreshCw,
  ShieldCheck,
  Undo2,
  Copy,
  Check,
  Mail,
  User,
  Sparkles,
  Lock,
  X,
  Video,
  Laptop,
  QrCode,
  WifiOff
} from 'lucide-react';
import { useAuth } from '@/stores/AuthContext';
import { registrationService } from '@/services/attendee/registrationService';
import { ticketService, syncOnlineTicketAssignments } from '@/services/attendee/ticketService';
import { TOPIC_LABELS } from '@/services/core/chatService';
import { chatSocket } from '@/services/core/chatSocket';
import { eventPath } from '@/lib/eventPath';
import {
  nextRefreshDelayMs,
  mapQrError,
  formatCheckedIn,
  getSecondsRemaining,
  resolveLocalExpiresAtMs,
  isQrStale,
  NETWORK_RETRY_DELAY_MS,
  getTransferErrorMessage,
} from '@/lib/checkin/dynamicQr';

const categoryMap = {
  MUSIC: { label: 'ÂM NHẠC', icon: 'music_note', color: 'from-pink-500 to-rose-600', text: 'text-rose-500', bg: 'bg-rose-50' },
  TECH: { label: 'CÔNG NGHỆ', icon: 'lan', color: 'from-blue-500 to-indigo-600', text: 'text-indigo-500', bg: 'bg-indigo-50' },
  FOOD: { label: 'ẨM THỰC', icon: 'restaurant', color: 'from-amber-500 to-orange-600', text: 'text-orange-500', bg: 'bg-orange-50' },
  ART: { label: 'NGHỆ THUẬT', icon: 'palette', color: 'from-purple-500 to-violet-600', text: 'text-violet-500', bg: 'bg-violet-50' },
  BUSINESS: { label: 'DOANH NGHIỆP', icon: 'rocket_launch', color: 'from-emerald-500 to-teal-600', text: 'text-emerald-500', bg: 'bg-emerald-50' },
  SPORTS: { label: 'THỂ THAO', icon: 'sports_soccer', color: 'from-sky-500 to-blue-600', text: 'text-sky-500', bg: 'bg-sky-50' },
  EDUCATION: { label: 'GIÁO DỤC', icon: 'school', color: 'from-cyan-500 to-blue-500', text: 'text-cyan-600', bg: 'bg-cyan-50' },
  ENTERTAINMENT: { label: 'GIẢI TRÍ', icon: 'celebration', color: 'from-fuchsia-500 to-pink-600', text: 'text-fuchsia-500', bg: 'bg-fuchsia-50' },
  OTHER: { label: 'KHÁC', icon: 'event', color: 'from-slate-500 to-slate-700', text: 'text-slate-600', bg: 'bg-slate-50' }
};

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
};

const formatTime = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit'
  });
};

const formatDateTime = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit'
  });
  const datePart = date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  return `${time} - ${datePart}`;
};

const formatPrice = (price) => {
  if (price === undefined || price === null || price === 0) return 'Miễn phí';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price);
};

const getTicketStatusBadge = (status) => {
  switch (status) {
    case 'ACTIVE':
      return (
        <div className="bg-emerald-100/80 text-emerald-800 px-2.5 py-0.5 rounded-full flex items-center gap-1 text-[10px] font-black uppercase">
          <CheckCircle2 className="w-3 h-3 text-emerald-700" />
          <span>Hợp lệ</span>
        </div>
      );
    case 'USED':
      return (
        <div className="bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 text-[10px] font-black uppercase">
          <Clock className="w-3 h-3 text-slate-600" />
          <span>Đã check-in</span>
        </div>
      );
    case 'CANCELLED':
      return (
        <div className="bg-rose-100 text-rose-800 px-2.5 py-0.5 rounded-full flex items-center gap-1 text-[10px] font-black uppercase">
          <XCircle className="w-3 h-3 text-rose-700" />
          <span>Đã hủy</span>
        </div>
      );
    case 'REFUNDED':
      return (
        <div className="bg-purple-100 text-purple-800 px-2.5 py-0.5 rounded-full flex items-center gap-1 text-[10px] font-black uppercase">
          <AlertCircle className="w-3 h-3 text-purple-700" />
          <span>Đã hoàn</span>
        </div>
      );
    default:
      return (
        <div className="bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full flex items-center gap-1 text-[10px] font-black uppercase">
          <Clock className="w-3 h-3 text-amber-700" />
          <span>{status || 'Chờ kích hoạt'}</span>
        </div>
      );
  }
};

const getEffectiveBuyerEmail = (user, reg) => {
  return (
    user?.email ||
    reg?.attendeeEmail ||
    (() => {
      try {
        return JSON.parse(localStorage.getItem('user') || '{}')?.email || '';
      } catch {
        return '';
      }
    })() ||
    ''
  ).toLowerCase().trim();
};

const isEventOnline = (reg) => {
  if (!reg) return false;
  if (reg.isOnline === true) return true;
  if (reg.onlinePlatform) return true;
  const venue = (reg.eventVenue || reg.venue || '').toLowerCase();
  const title = (reg.eventTitle || '').toLowerCase();
  return (
    venue.includes('trực tuyến') ||
    venue.includes('online') ||
    venue.includes('zoom') ||
    venue.includes('teams') ||
    venue.includes('meet') ||
    title.includes('trực tuyến') ||
    title.includes('online') ||
    title.includes('webinar')
  );
};

const renderTicketQrDisplay = (
  ticket,
  isSingle = true,
  assignedCompanion = null,
  onRevoke = null,
  onOpenTransfer = null,
  onCopyMagicLink = null,
  isCopied = false,
  ticketIndex = 0,
  currentUserEmail = '',
  isOnline = false,
  onJoinWaitingRoom = null,
  platform = '',
  qrState = null,
  dynamicSecondsLeft = 0,
  isNetworkOnline = true,
  onRetryQr = null,
  activeQrTicketId = null
) => {
  void ticketIndex;
  void platform;
  const isPending = ticket.status === 'PENDING';
  const isUsed = ticket.status === 'USED' || (isSingle && qrState?.status === 'checked_in');
  const isInvalid = ticket.status === 'CANCELLED' || ticket.status === 'REFUNDED';

  if (isInvalid) {
    return (
      <div className={`flex flex-col items-center justify-center bg-slate-100 rounded-3xl border border-slate-200/80 p-4 text-center shrink-0 ${isSingle ? 'w-44 h-44 sm:w-52 sm:h-52' : 'w-24 h-24'}`}>
        <XCircle className={`text-rose-500 mb-1.5 ${isSingle ? 'w-8 h-8' : 'w-5 h-5'}`} />
        <span className="text-[11px] font-black text-rose-600 leading-tight">
          {ticket.status === 'CANCELLED' ? 'Vé đã bị hủy' : 'Vé đã hoàn tiền'}
        </span>
        <span className="text-[9px] text-slate-400 mt-1">Không thể sử dụng check-in</span>
      </div>
    );
  }

  if (isPending) {
    return (
      <div className={`flex flex-col items-center justify-center bg-amber-50/70 rounded-3xl border border-amber-200/80 p-4 text-center shrink-0 ${isSingle ? 'w-44 h-44 sm:w-52 sm:h-52' : 'w-24 h-24'}`}>
        <div className="w-8 h-8 border-2 border-amber-500/20 border-t-amber-500 rounded-full animate-spin mb-2"></div>
        <span className="text-[11px] font-black text-amber-800 leading-tight">
          Vé đang được phát
        </span>
        <span className="text-[9px] text-amber-600/80 mt-1">Hệ thống đang chuẩn bị vé...</span>
      </div>
    );
  }

  // SINGLE OWNERSHIP: Only hide QR/Ticket if assigned to a DIFFERENT companion
  const normalizedBuyerEmail = (currentUserEmail || '').toLowerCase().trim();
  const companionEmail = (assignedCompanion?.email || '').toLowerCase().trim();
  const isTransferredToOther = Boolean(
    (assignedCompanion &&
      companionEmail &&
      assignedCompanion.isAssigned !== false &&
      normalizedBuyerEmail &&
      companionEmail !== normalizedBuyerEmail) ||
    (isSingle && qrState?.status === 'transferred')
  );
  const transferredRecipientEmail = assignedCompanion?.email || ticket.holderEmail || 'người nhận';

  if (isTransferredToOther) {
    if (!isSingle) {
      return (
        <div className={`w-18 h-18 sm:w-20 sm:h-20 ${isOnline ? 'bg-sky-50 border-sky-200/80' : 'bg-indigo-50 border-indigo-200/80'} border rounded-2xl flex flex-col items-center justify-center p-2 text-center shrink-0 shadow-2xs`}>
          <div className={`w-7 h-7 rounded-xl ${isOnline ? 'bg-sky-100 text-sky-600' : 'bg-indigo-100 text-indigo-600'} flex items-center justify-center mb-1`}>
            {isOnline ? <Video className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
          </div>
          <span className={`text-[9px] font-black ${isOnline ? 'text-sky-700' : 'text-indigo-700'} leading-tight uppercase tracking-wider`}>
            {isOnline ? 'Đã gửi vé' : 'Đã chuyển'}
          </span>
        </div>
      );
    }

    if (isOnline) {
      return (
        <div className="flex flex-col items-center justify-center bg-sky-50/60 border border-sky-200 rounded-3xl p-5 text-center shrink-0 w-full max-w-[280px]">
          <div className="w-11 h-11 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center mb-2 shadow-2xs">
            <Video className="w-5 h-5" />
          </div>
          <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[9px] font-black uppercase tracking-wider mb-1.5">
            Vé trực tuyến đã chuyển giao
          </span>
          <p className="text-xs font-black text-slate-900 leading-tight">
            Đã gửi cho:
          </p>
          <p className="text-[11px] font-bold text-indigo-700 truncate max-w-[190px] mb-1">
            {assignedCompanion.email}
          </p>
          <p className="text-[9px] text-slate-400 leading-relaxed mb-3">
            Người nhận đăng nhập để vào phòng chờ sự kiện.
          </p>

          <div className="flex items-center gap-1.5 w-full">
            <button
              type="button"
              onClick={onRevoke}
              className="flex-1 py-1.5 px-2 bg-white border border-rose-200 hover:bg-rose-50 text-rose-600 rounded-xl text-[10px] font-bold transition flex items-center justify-center gap-1 shadow-2xs cursor-pointer active:scale-95"
              title="Thu hồi quyền tham dự về tài khoản của bạn"
            >
              <Undo2 className="w-3 h-3" />
              <span>Thu hồi</span>
            </button>
            <button
              type="button"
              onClick={onCopyMagicLink}
              className="flex-1 py-1.5 px-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[10px] font-bold transition flex items-center justify-center gap-1 shadow-2xs cursor-pointer active:scale-95"
              title="Sao chép link phòng chờ ảo gửi bạn qua tin nhắn"
            >
              {isCopied ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
              <span>{isCopied ? 'Đã chép' : 'Copy link'}</span>
            </button>
          </div>
        </div>
      );
    }

    // OFFLINE transferred ticket
    return (
      <div className="flex flex-col items-center justify-center bg-indigo-50/60 border border-indigo-200 rounded-3xl p-5 text-center shrink-0 w-full max-w-[280px]">
        <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center mb-2 shadow-2xs">
          <Send className="w-5 h-5" />
        </div>
        <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[9px] font-black uppercase tracking-wider mb-1.5">
          Đã chuyển cho {transferredRecipientEmail}
        </span>
        <p className="text-[11px] font-bold text-indigo-700 truncate max-w-[180px] mb-1">
          {transferredRecipientEmail}
        </p>
        <p className="text-[9px] text-slate-400 leading-relaxed mb-3">
          Mã QR chỉ hiển thị cho người nhận qua liên kết trong email để chống quét đúp tại cổng.
        </p>

        <div className="flex items-center gap-1.5 w-full">
          <button
            type="button"
            onClick={onRevoke}
            className="flex-1 py-1.5 px-2 bg-white border border-rose-200 hover:bg-rose-50 text-rose-600 rounded-xl text-[10px] font-bold transition flex items-center justify-center gap-1 shadow-2xs cursor-pointer"
            title="Rút lại mã QR về máy của bạn"
          >
            <Undo2 className="w-3 h-3" />
            <span>Thu hồi</span>
          </button>
        </div>
      </div>
    );
  }

  // NON-TRANSFERRED TICKET:
  if (isOnline) {
    if (!isSingle) {
      return (
        <div className="w-18 h-18 sm:w-20 sm:h-20 bg-slate-900 border border-slate-700 rounded-2xl flex flex-col items-center justify-center p-2 text-center shrink-0 shadow-sm text-white">
          <div className="w-7 h-7 rounded-xl bg-indigo-600 text-white flex items-center justify-center mb-1 shadow-2xs">
            <Video className="w-3.5 h-3.5" />
          </div>
          <span className="text-[9px] font-black text-indigo-200 leading-tight uppercase tracking-wider">
            Trực tuyến
          </span>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center shrink-0 w-full max-w-[300px] bg-gradient-to-b from-indigo-950 via-slate-900 to-indigo-950 text-white rounded-3xl p-5 border border-indigo-800/60 shadow-xl shadow-indigo-950/40 relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-28 h-28 bg-sky-500/20 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-28 h-28 bg-purple-500/20 rounded-full blur-2xl pointer-events-none" />

        <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-[9px] font-black uppercase tracking-wider mb-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>Sự kiện trực tuyến</span>
        </div>

        <div className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-indigo-600 to-sky-500 flex items-center justify-center text-white mb-2 shadow-md shadow-indigo-500/30">
          <Laptop className="w-6 h-6" />
        </div>

        <h4 className="text-xs font-black text-white text-center mb-1">
          Phòng chờ trực tuyến
        </h4>
        <p className="text-[9.5px] text-slate-300 text-center font-medium mb-3 leading-relaxed px-1">
          Cổng phòng họp mở trước 30 phút. Bảo mật xác thực tài khoản & kiểm soát 1 phiên xem duy nhất.
        </p>

        {/* Action Button: VÀO PHÒNG CHỜ SỰ KIỆN */}
        <button
          type="button"
          onClick={onJoinWaitingRoom}
          className="w-full py-2.5 px-3.5 bg-gradient-to-r from-indigo-500 via-indigo-600 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/40 cursor-pointer active:scale-95 group"
        >
          <Video className="w-3.5 h-3.5 group-hover:scale-110 transition-transform" />
          <span>VÀO PHÒNG CHỜ SỰ KIỆN</span>
          <ExternalLink className="w-3 h-3 text-indigo-200" />
        </button>

        {/* Transfer button for online ticket */}
        {!isUsed && onOpenTransfer && (
          <button
            type="button"
            onClick={onOpenTransfer}
            className="w-full mt-2 py-1.5 px-2 bg-white/10 hover:bg-white/15 border border-white/15 text-indigo-200 hover:text-white rounded-xl text-[10px] font-bold transition flex items-center justify-center gap-1 cursor-pointer"
          >
            <Send className="w-3 h-3" />
            <span>Chuyển quyền tham dự cho bạn bè</span>
          </button>
        )}
      </div>
    );
  }

  // OFFLINE NON-TRANSFERRED TICKET (API-driven Dynamic QR)
  const checkedInLabel = formatCheckedIn(qrState?.checkedInAt || ticket.checkedInAt);

  if (isUsed) {
    if (!isSingle) {
      return (
        <div className="w-18 h-18 sm:w-20 sm:h-20 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col items-center justify-center p-2 text-center shrink-0">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 mb-1" />
          <span className="text-[8.5px] font-black text-emerald-700 leading-tight">
            {checkedInLabel}
          </span>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center bg-emerald-50/70 border border-emerald-200 rounded-3xl p-5 text-center shrink-0 w-full max-w-[250px] min-h-[176px]">
        <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mb-2.5">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <span className="bg-emerald-600 text-white font-black text-[11px] px-3.5 py-1.5 rounded-full shadow-sm tracking-wide">
          {checkedInLabel}
        </span>
        <span className="text-[10px] text-slate-500 mt-2 font-medium">
          Vé đã được soát tại cổng
        </span>
      </div>
    );
  }

  if (!isSingle) {
    const canShowLiveMiniQr =
      Boolean(ticket.id) &&
      Boolean(activeQrTicketId) &&
      String(ticket.id) === String(activeQrTicketId) &&
      isNetworkOnline &&
      qrState?.status === 'ready' &&
      Boolean(qrState.payload);

    if (canShowLiveMiniQr) {
      return (
        <div className="bg-white p-2 rounded-2xl border border-slate-200/80 shadow-2xs shrink-0 flex items-center justify-center">
          <QRCodeSVG
            value={qrState.payload}
            title="Check-in Dynamic QR Code"
            marginSize={1}
            className="w-16 h-16 sm:w-18 sm:h-18 object-contain"
          />
        </div>
      );
    }

    return (
      <div className="w-18 h-18 sm:w-20 sm:h-20 bg-indigo-50/70 border border-indigo-200/80 rounded-2xl flex flex-col items-center justify-center p-2 text-center shrink-0">
        <QrCode className="w-5 h-5 text-indigo-600 mb-1" />
        <span className="text-[9px] font-black text-indigo-700 leading-tight uppercase">
          QR động
        </span>
      </div>
    );
  }

  if (!isNetworkOnline || qrState?.status === 'network_error') {
    return (
      <div className="flex flex-col items-center justify-center bg-amber-50/70 border border-amber-200 rounded-3xl p-5 text-center shrink-0 w-full max-w-[250px] min-h-[176px]">
        <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mb-2">
          <WifiOff className="w-5 h-5" />
        </div>
        <p className="text-xs font-black text-slate-800 leading-snug">
          Cần kết nối mạng để hiển thị mã QR
        </p>
        <p className="text-[10px] text-slate-500 mt-1 mb-3">
          Mã QR động được cấp từ máy chủ khi trực tuyến.
        </p>
        {onRetryQr && (
          <button
            type="button"
            onClick={onRetryQr}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black transition cursor-pointer"
          >
            Thử lại
          </button>
        )}
      </div>
    );
  }

  if (qrState?.status === 'forbidden' || qrState?.status === 'invalid') {
    return (
      <div className="flex flex-col items-center justify-center bg-rose-50/70 border border-rose-200 rounded-3xl p-5 text-center shrink-0 w-full max-w-[250px] min-h-[176px]">
        <AlertCircle className="w-7 h-7 text-rose-500 mb-2" />
        <p className="text-xs font-black text-rose-700 leading-snug">
          {qrState.status === 'forbidden'
            ? 'Không có quyền xem mã QR vé này'
            : 'Vé không hợp lệ để check-in'}
        </p>
      </div>
    );
  }

  if (qrState?.status !== 'ready' || !qrState?.payload) {
    return (
      <div className="flex flex-col items-center justify-center bg-white border border-slate-200/80 rounded-3xl p-5 text-center shrink-0 w-full max-w-[250px] min-h-[176px]">
        <div className="w-9 h-9 border-3 border-indigo-500/20 border-t-indigo-600 rounded-full animate-spin mb-2" />
        <span className="text-[11px] font-bold text-slate-500">Đang lấy mã QR động...</span>
      </div>
    );
  }

  const progressBase = Math.max(1, qrState.ttlSeconds || dynamicSecondsLeft || 1);
  const progressPercent = Math.max(0, Math.min(100, (dynamicSecondsLeft / progressBase) * 100));

  return (
    <div className="flex flex-col items-center shrink-0 w-full max-w-[250px]">
      <div className="relative flex items-center justify-center shrink-0">
        <div className="bg-white p-2.5 rounded-2xl shadow-md shadow-indigo-100/50 border border-slate-100 flex items-center justify-center transition relative overflow-hidden">
          <QRCodeSVG
            value={qrState.payload}
            title="Check-in Dynamic QR Code"
            marginSize={1}
            className="w-32 h-32 sm:w-36 sm:h-36 object-contain"
          />

          {/* Animated live scanline effect to prove live dynamic screen */}
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-indigo-500/10 to-transparent pointer-events-none rounded-2xl animate-pulse" />
        </div>
      </div>

      <div className="w-full mt-2 space-y-1">
        <div className="flex items-center justify-between text-[11px] px-1 font-bold">
          <span className="text-slate-400 flex items-center gap-1 text-[10.5px]">
            <RefreshCw className="w-3 h-3 animate-spin text-indigo-600" />
            <span>Mã QR đổi sau:</span>
          </span>
          <span className={`font-mono font-black ${dynamicSecondsLeft <= 5 ? 'text-rose-600' : 'text-indigo-600'}`}>
            {dynamicSecondsLeft}s
          </span>
        </div>

        <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-1000 rounded-full ${
              dynamicSecondsLeft <= 5 ? 'bg-rose-500' : 'bg-gradient-to-r from-indigo-500 to-purple-600'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
};


const AttendeeTicketsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [registrations, setRegistrations] = useState([]);
  const [selectedReg, setSelectedReg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTicketIndex, setActiveTicketIndex] = useState(0);
  const [ticketViewMode, setTicketViewMode] = useState('single');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [contactTopic, setContactTopic] = useState('TICKET_INFO');
  const [contactMessage, setContactMessage] = useState('');

  const handleOpenContactModal = () => {
    setIsContactModalOpen(true);
  };

  const handleSendOrganizerMessage = (e, regTarget) => {
    e?.preventDefault();
    const target = regTarget || selectedReg || registrations[0];
    if (!target?.eventId) return;
    const trimmed = contactMessage.trim();
    setIsContactModalOpen(false);
    setContactMessage('');
    navigate('/attendee/chat', {
      state: {
        event: { id: target.eventId, title: target.eventTitle },
        topic: contactTopic || 'TICKET_INFO',
        ...(trimmed ? { initialMessage: trimmed } : {}),
      },
    });
  };

  // API-driven Dynamic QR Code State
  const [isNetworkOnline, setIsNetworkOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [qrState, setQrState] = useState({
    status: 'idle',
    payload: '',
    ttlSeconds: 0,
    expiresAt: null,
    checkedInAt: null,
  });
  const [dynamicSecondsLeft, setDynamicSecondsLeft] = useState(0);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [isTabVisible, setIsTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );
  const [copiedIndex, setCopiedIndex] = useState(null);

  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = document.visibilityState !== 'hidden';
      if (visible) {
        setQrState((prev) => (prev.status === 'ready' || prev.status === 'loading') && isQrStale(prev.expiresAt)
          ? { ...prev, status: 'loading', payload: '', expiresAt: null } : prev);
      }
      setIsTabVisible(visible);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsNetworkOnline(true);
    const handleOffline = () => setIsNetworkOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const markTicketUsedLocally = useCallback((ticketId, checkedInAt) => {
    const targetId = String(ticketId);
    const stamp = checkedInAt || new Date().toISOString();
    const applyUsed = (reg) => ({
      ...reg,
      tickets: Array.isArray(reg.tickets)
        ? reg.tickets.map((t) =>
            String(t.id) === targetId ? { ...t, status: 'USED', checkedInAt: stamp } : t
          )
        : reg.tickets,
    });
    setRegistrations((prev) => prev.map(applyUsed));
    setSelectedReg((prev) => (prev ? applyUsed(prev) : prev));
  }, []);

  useEffect(() => {
    if (!user?.id) return undefined;
    const release = chatSocket.acquire(user.id);
    const unsub = chatSocket.on('ticket:checked-in', (payload) => {
      if (!payload?.ticketId) return;
      markTicketUsedLocally(payload.ticketId, payload.checkedInAt);
    });
    return () => {
      unsub();
      release();
    };
  }, [user?.id, markTicketUsedLocally]);

  // Companion Assignment / Transfer State
  const [assignmentsMap, setAssignmentsMap] = useState({});
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferTicketIndex, setTransferTicketIndex] = useState(null);
  const [transferEmail, setTransferEmail] = useState('');
  const [transferName, setTransferName] = useState('');
  const [transferError, setTransferError] = useState('');
  const [transferLoading, setTransferLoading] = useState(false);

  // Load assignments for active registration
  useEffect(() => {
    if (selectedReg?.id) {
      const key = `ticket_assignments_${selectedReg.id}`;
      const stored = JSON.parse(localStorage.getItem(key) || '[]');
      const map = {};

      const currentBuyerEmail = getEffectiveBuyerEmail(user, selectedReg);

      // Clean up any stale self-assignments stored in localStorage from earlier bugs
      if (currentBuyerEmail && Array.isArray(stored)) {
        const cleaned = stored.filter(item => {
          const itemEmail = (item?.email || '').toLowerCase().trim();
          return itemEmail && itemEmail !== currentBuyerEmail;
        });
        if (cleaned.length !== stored.length) {
          localStorage.setItem(key, JSON.stringify(cleaned));
        }
      }

      stored.forEach(item => {
        const itemEmail = (item?.email || '').toLowerCase().trim();
        // Ignore any assignment if it belongs to the buyer themselves!
        if (item.ticketIndex !== undefined && item.isAssigned && itemEmail) {
          if (currentBuyerEmail && itemEmail === currentBuyerEmail) {
            return;
          }
          map[item.ticketIndex] = item;
        }
      });

      if (Array.isArray(selectedReg.tickets)) {
        selectedReg.tickets.forEach((t, idx) => {
          const tEmail = (t.holderEmail || '').toLowerCase().trim();
          // Only mark as companion assignment if holderEmail is present AND is NOT the buyer's own email!
          if (tEmail && currentBuyerEmail && tEmail !== currentBuyerEmail) {
            map[idx] = {
              ticketIndex: idx,
              isSelf: false,
              isAssigned: true,
              email: t.holderEmail,
              name: t.holderName || ''
            };
          }
        });
      }

      setAssignmentsMap(map);

      // Auto sync online tickets to backend if any are pending
      if (isEventOnline(selectedReg)) {
        syncOnlineTicketAssignments(selectedReg, user).catch(() => {});
      }
    }
  }, [selectedReg?.id, selectedReg?.tickets, user?.email, selectedReg?.attendeeEmail]);

  const handleRevoke = async (ticketIndex) => {
    if (!selectedReg?.id) return;
    const currentTicket = selectedReg?.tickets?.[ticketIndex];

    try {
      if (currentTicket?.ticketCode) {
        await ticketService.revokeTransfer(currentTicket.ticketCode, {
          eventTitle: selectedReg?.eventTitle || 'Sự kiện',
          senderName: user?.fullName || user?.name || selectedReg?.attendeeName || 'Người mua vé'
        });
      }

      const key = `ticket_assignments_${selectedReg.id}`;
      const stored = JSON.parse(localStorage.getItem(key) || '[]');
      const updated = stored.filter(item => item.ticketIndex !== ticketIndex);
      localStorage.setItem(key, JSON.stringify(updated));

      setAssignmentsMap(prev => {
        const next = { ...prev };
        delete next[ticketIndex];
        return next;
      });

      setSelectedReg(prev => {
        if (!prev || !Array.isArray(prev.tickets)) return prev;
        const updatedTickets = prev.tickets.map((t, idx) =>
          idx === ticketIndex ? { ...t, holderEmail: null, holderName: null } : t
        );
        return { ...prev, tickets: updatedTickets };
      });

      toast.success('Đã thu hồi vé về tài khoản chính thành công!');
    } catch (err) {
      console.error('Lỗi thu hồi vé:', err);
      toast.error(getTransferErrorMessage(err, 'Không thể thu hồi vé. Vui lòng thử lại.'));
    }
  };

  const handleOpenTransferModal = (ticketIndex) => {
    setTransferTicketIndex(ticketIndex);
    setTransferEmail('');
    setTransferName('');
    setTransferError('');
    setIsTransferModalOpen(true);
  };

  const handleConfirmTransfer = async () => {
    if (!transferEmail.trim()) {
      setTransferError('Vui lòng nhập email người nhận vé.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(transferEmail.trim())) {
      setTransferError('Email không hợp lệ.');
      return;
    }

    const currentBuyerEmail = getEffectiveBuyerEmail(user, selectedReg);
    if (transferEmail.trim().toLowerCase() === currentBuyerEmail) {
      setTransferError('Đây là email tài khoản của bạn (chủ sở hữu vé). Bạn không cần chuyển vé cho chính mình.');
      return;
    }

    const currentTicket = selectedReg?.tickets?.[transferTicketIndex];
    if (!currentTicket) {
      setTransferError('Không tìm thấy thông tin vé cần chuyển.');
      return;
    }

    try {
      setTransferLoading(true);
      setTransferError('');

      const targetEmail = transferEmail.trim();
      const targetName = transferName.trim();
      const senderDisplayName = user?.fullName || user?.name || selectedReg?.attendeeName || 'Bạn bè';

      // 1. Call backend to update holder_email in DB and send email directly
      const isOnline = isEventOnline(selectedReg);
      await ticketService.transferTicket(currentTicket.ticketCode, {
        recipientEmail: targetEmail,
        recipientName: targetName,
        senderName: senderDisplayName,
        eventTitle: selectedReg?.eventTitle || 'Sự kiện',
        venue: selectedReg?.eventVenue || selectedReg?.venue || '',
        startDate: selectedReg?.eventStartDate || selectedReg?.startDate || '',
        seatNumber: currentTicket?.seatLabel || currentTicket?.seatKey || currentTicket?.seatNumber || '',
        isOnline: isOnline,
        eventId: selectedReg?.eventId || selectedReg?.event?.id || ''
      });

      // 2. Persist in localStorage for instant caching
      const key = `ticket_assignments_${selectedReg.id}`;
      const stored = JSON.parse(localStorage.getItem(key) || '[]');
      const existingIdx = stored.findIndex(i => i.ticketIndex === transferTicketIndex);
      const newEntry = {
        ticketIndex: transferTicketIndex,
        isSelf: false,
        isAssigned: true,
        email: targetEmail,
        name: targetName
      };
      if (existingIdx >= 0) {
        stored[existingIdx] = newEntry;
      } else {
        stored.push(newEntry);
      }
      localStorage.setItem(key, JSON.stringify(stored));

      // 3. Update state
      setAssignmentsMap(prev => ({ ...prev, [transferTicketIndex]: newEntry }));

      setSelectedReg(prev => {
        if (!prev || !Array.isArray(prev.tickets)) return prev;
        const updatedTickets = prev.tickets.map((t, idx) =>
          idx === transferTicketIndex ? { ...t, holderEmail: targetEmail, holderName: targetName } : t
        );
        return { ...prev, tickets: updatedTickets };
      });

      if (isOnline) {
        toast.success(`Đã chuyển quyền tham dự và gửi link phòng chờ trực tuyến tới ${targetEmail}!`);
      } else {
        toast.success(`Đã chuyển vé và gửi email kèm mã QR động tới ${targetEmail}!`);
      }
      setIsTransferModalOpen(false);
    } catch (err) {
      console.error('Lỗi chuyển vé:', err);
      setTransferError(getTransferErrorMessage(err, 'Không thể chuyển vé. Vui lòng thử lại.'));
    } finally {
      setTransferLoading(false);
    }
  };

  const handleCopyMagicLink = (ticket, companion, idx) => {
    if (!isEventOnline(selectedReg)) return;
    const email = companion?.email || '';
    const url = `${window.location.origin}/events/${selectedReg?.eventId}/room?email=${encodeURIComponent(email)}`;
    navigator.clipboard.writeText(url);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2500);
  };

  const handleContinuePayment = (reg) => {
    if (!reg?.id) return;
    navigate(`/checkout/${reg.id}`);
  };

  const [cancelRegTarget, setCancelRegTarget] = useState(null);

  const handleCancelReg = (reg) => {
    if (!reg?.id) return;
    setCancelRegTarget(reg);
  };

  const confirmCancelReg = async () => {
    const reg = cancelRegTarget;
    if (!reg?.id) return;
    try {
      setIsProcessingPayment(true);
      await registrationService.cancelRegistration(reg.eventId, reg.id);
      const response = await registrationService.getMyRegistrations();
      const data = response.data || [];
      setRegistrations(data);
      const updated = data.find(r => r.id === reg.id);
      setSelectedReg(updated || (data.length > 0 ? data[0] : null));
      setCancelRegTarget(null);
      toast.success('Đã hủy đơn đăng ký vé.');
    } catch (err) {
      console.error('Failed to cancel registration:', err);
      toast.error('Không thể hủy đơn đăng ký. Vui lòng thử lại sau.');
    } finally {
      setIsProcessingPayment(false);
    }
  };

  useEffect(() => {
    const fetchRegistrations = async () => {
      try {
        setLoading(true);
        const response = await registrationService.getMyRegistrations();
        const data = response.data || [];
        setRegistrations(data);

        const searchParams = new URLSearchParams(location.search);
        const queryRegistrationId = searchParams.get('registrationId');
        const selectedId = location.state?.selectedRegId || queryRegistrationId;
        if (selectedId) {
          const matched = data.find(r => String(r.id) === String(selectedId));
          if (matched) {
            setSelectedReg(matched);
            return;
          }
        }

        if (data.length > 0) {
          setSelectedReg(data[0]);
        }
      } catch (err) {
        console.error('Error fetching registrations:', err);
        setError('Không thể tải danh sách vé. Vui lòng thử lại sau.');
      } finally {
        setLoading(false);
      }
    };
    fetchRegistrations();
  }, [location.state, location.search]);

  useEffect(() => {
    setActiveTicketIndex(0);
  }, [selectedReg?.id]);

  const activeRegForHook = selectedReg || registrations[0] || null;
  const isOnlineEventForHook = isEventOnline(activeRegForHook);
  const activeTicketsForHook = activeRegForHook?.tickets || [];
  const currentTicketForHook = activeTicketsForHook[activeTicketIndex] || activeTicketsForHook[0] || null;
  const currentCompanionForHook = assignmentsMap[activeTicketIndex];
  const currentBuyerEmailForHook = getEffectiveBuyerEmail(user, activeRegForHook);
  const isCurrentTransferredForHook = Boolean(
    currentCompanionForHook &&
      currentCompanionForHook.email &&
      currentCompanionForHook.email.toLowerCase().trim() !== currentBuyerEmailForHook
  );
  const currentTicketIdForHook = currentTicketForHook?.id || null;
  const currentTicketStatusForHook = currentTicketForHook?.status || '';
  const currentTicketCheckedInAtForHook = currentTicketForHook?.checkedInAt || null;
  const activeRegStatusForHook = activeRegForHook?.status || '';

  useEffect(() => {
    if (
      activeRegStatusForHook !== 'CONFIRMED' ||
      !currentTicketIdForHook ||
      isOnlineEventForHook ||
      isCurrentTransferredForHook
    ) {
      setQrState({
        status: isCurrentTransferredForHook ? 'transferred' : 'idle',
        payload: '',
        ttlSeconds: 0,
        expiresAt: null,
        checkedInAt: null,
      });
      return undefined;
    }

    if (currentTicketStatusForHook === 'USED') {
      setQrState({
        status: 'checked_in',
        payload: '',
        ttlSeconds: 0,
        expiresAt: null,
        checkedInAt: currentTicketCheckedInAtForHook,
      });
      return undefined;
    }

    if (currentTicketStatusForHook && currentTicketStatusForHook !== 'ACTIVE') {
      setQrState({
        status: 'invalid',
        payload: '',
        ttlSeconds: 0,
        expiresAt: null,
        checkedInAt: null,
      });
      return undefined;
    }

    if (!isTabVisible) return undefined;
    if (!isNetworkOnline) {
      setQrState({
        status: 'network_error',
        payload: '',
        ttlSeconds: 0,
        expiresAt: null,
        checkedInAt: null,
      });
      return undefined;
    }

    let cancelled = false;
    let refreshTimer = null;

    const fetchDynamicQr = async () => {
      setQrState((prev) =>
        prev.status === 'ready' && prev.payload && !isQrStale(prev.expiresAt)
          ? prev
          : {
              status: 'loading',
              payload: '',
              ttlSeconds: 0,
              expiresAt: prev.expiresAt,
              checkedInAt: null,
            }
      );

      try {
        const res = await ticketService.getDynamicQr(currentTicketIdForHook);
        if (cancelled) return;
        const data = res?.data || {};
        const localExpiresAt = resolveLocalExpiresAtMs(data);
        setQrState({
          status: 'ready',
          payload: data.payload || '',
          ttlSeconds: Number(data.ttlSeconds) || 0,
          expiresAt: localExpiresAt,
          checkedInAt: null,
        });
        setDynamicSecondsLeft(getSecondsRemaining(localExpiresAt));
        const delayMs = nextRefreshDelayMs(data);
        refreshTimer = setTimeout(fetchDynamicQr, delayMs);
      } catch (err) {
        if (cancelled) return;
        const mapped = mapQrError(err);
        if (mapped.kind === 'CHECKED_IN') {
          markTicketUsedLocally(currentTicketIdForHook, mapped.checkedInAt);
          setQrState({
            status: 'checked_in',
            payload: '',
            ttlSeconds: 0,
            expiresAt: null,
            checkedInAt: mapped.checkedInAt || currentTicketCheckedInAtForHook || null,
          });
        } else if (mapped.kind === 'TRANSFERRED') {
          setQrState({
            status: 'transferred',
            payload: '',
            ttlSeconds: 0,
            expiresAt: null,
            checkedInAt: null,
          });
        } else if (mapped.kind === 'FORBIDDEN') {
          setQrState({
            status: 'forbidden',
            payload: '',
            ttlSeconds: 0,
            expiresAt: null,
            checkedInAt: null,
          });
        } else if (mapped.kind === 'NETWORK') {
          refreshTimer = setTimeout(fetchDynamicQr, NETWORK_RETRY_DELAY_MS);
          setQrState({
            status: 'network_error',
            payload: '',
            ttlSeconds: 0,
            expiresAt: null,
            checkedInAt: null,
          });
        } else {
          setQrState({
            status: 'invalid',
            payload: '',
            ttlSeconds: 0,
            expiresAt: null,
            checkedInAt: null,
          });
        }
      }
    };

    fetchDynamicQr();

    return () => {
      cancelled = true;
      if (refreshTimer) clearTimeout(refreshTimer);
    };
  }, [
    activeRegStatusForHook,
    currentTicketIdForHook,
    currentTicketStatusForHook,
    currentTicketCheckedInAtForHook,
    isOnlineEventForHook,
    isCurrentTransferredForHook,
    isNetworkOnline,
    isTabVisible,
    refreshNonce,
    markTicketUsedLocally,
  ]);

  useEffect(() => {
    if (!isTabVisible || qrState.expiresAt == null) {
      setDynamicSecondsLeft(0);
      return undefined;
    }
    const update = () => {
      if (isQrStale(qrState.expiresAt)) {
        setQrState((prev) => prev.expiresAt === qrState.expiresAt
          ? { ...prev, status: 'loading', payload: '', expiresAt: null } : prev);
        setRefreshNonce((n) => n + 1);
        return;
      }
      setDynamicSecondsLeft(getSecondsRemaining(qrState.expiresAt));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [qrState.status, qrState.expiresAt, isTabVisible]);

  if (loading) {
    return (
      <div className="p-8 lg:p-12 flex flex-col items-center justify-center min-h-[500px] gap-4">
        <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-600 rounded-full animate-spin"></div>
        <p className="text-slate-400 text-xs font-bold uppercase tracking-wider">Đang tải vé của bạn...</p>
      </div>
    );
  }

  const filteredRegistrations = registrations.filter(reg =>
    reg.eventTitle?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (registrations.length === 0) {
    return (
      <div className="p-8 lg:p-12 flex flex-col items-center justify-center min-h-[600px] text-center bg-gradient-to-b from-white to-slate-50/50">
        <div className="w-24 h-24 bg-gradient-to-tr from-indigo-500 to-purple-600 rounded-3xl flex items-center justify-center text-white mb-8 shadow-xl shadow-indigo-200 animate-bounce">
          <span className="material-symbols-outlined text-5xl">confirmation_number</span>
        </div>
        <h2 className="text-3xl font-black text-slate-800 tracking-tight mb-3">Chưa có vé nào được đăng ký</h2>
        <p className="text-slate-500 text-sm max-w-[440px] mb-8 leading-relaxed font-medium">
          Bạn chưa sở hữu chiếc vé nào. Hãy tham gia ngay các sự kiện âm nhạc, công nghệ và nghệ thuật đỉnh cao để nhận vé điện tử của bạn!
        </p>
        <button
          onClick={() => navigate('/events')}
          className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white px-10 py-4.5 rounded-2xl font-black text-sm shadow-xl shadow-indigo-100 transition-all hover:scale-105 active:scale-95 flex items-center cursor-pointer"
        >
          <span>Khám phá sự kiện ngay</span>
        </button>
      </div>
    );
  }

  const activeReg = selectedReg || registrations[0];
  const catInfo = categoryMap[activeReg.eventCategory] || categoryMap.OTHER;

  return (
    <div className="pt-3 lg:pt-4 pb-6 px-4 sm:px-6 lg:px-8 flex flex-col min-h-[calc(100vh-64px)] xl:h-[calc(100vh-64px)] xl:overflow-hidden bg-[#fbfcff]">
      <style dangerouslySetInnerHTML={{__html: `
        @media print {
          body { background: white !important; margin: 0 !important; padding: 0 !important; }
          body * { visibility: hidden !important; }
          #printable-ticket-card, #printable-ticket-card * { visibility: visible !important; }
          #printable-ticket-card { position: absolute !important; left: 50% !important; top: 20px !important; transform: translateX(-50%) !important; width: 100% !important; max-width: 580px !important; border: 1px solid #e2e8f0 !important; border-radius: 24px !important; box-shadow: none !important; margin: 0 !important; height: auto !important; overflow: visible !important; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        }
      `}} />

      <div className="relative p-4 sm:p-5 lg:p-6 rounded-[28px] bg-white border border-slate-100/80 shadow-[0_15px_40px_rgba(92,70,229,0.03)] overflow-hidden flex-shrink-0">
        <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-br from-indigo-500/5 via-purple-500/5 to-transparent rounded-full blur-3xl -z-10" />
        <div className="absolute -left-12 -top-12 w-48 h-48 bg-pink-500/5 rounded-full blur-3xl -z-10" />

        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 lg:gap-6 relative z-10">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="flex items-center gap-1.5 text-[10px] font-black text-emerald-600 bg-emerald-50/70 border border-emerald-100/30 px-3 py-1 rounded-full uppercase tracking-wider shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {registrations.length} Vé hoạt động
              </span>
            </div>

            <div className="space-y-1">
              <h1 className="text-2xl lg:text-3xl font-black text-slate-900 tracking-tight leading-none">
                Vé của tôi
              </h1>
              <p className="text-xs font-semibold text-slate-450 leading-relaxed max-w-none">
                Nơi quản lý vé thông minh của bạn. Hãy chọn một sự kiện bất kỳ để xem nhanh thông tin chi tiết và xuất trình mã QR Check-in.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full xl:w-auto shrink-0">
            <button
              onClick={() => navigate('/events')}
              className="flex-1 xl:flex-none flex items-center justify-center bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white px-5 py-2.5 rounded-xl font-bold text-xs transition-all active:scale-95 shadow-md shadow-indigo-100/60 cursor-pointer"
            >
              <span>Khám phá thêm</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 lg:gap-6 flex-1 min-h-0 mt-4 lg:mt-5">
        <div className="xl:col-span-4 flex flex-col h-full min-h-0 space-y-4">
          <div className="space-y-3 flex-shrink-0">
            <h3 className="text-lg font-black text-slate-800 tracking-tight">Hóa đơn của bạn</h3>
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm sự kiện bằng tên..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg py-3.5 pl-12 pr-4 text-xs font-semibold placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-500 transition-all"
              />
            </div>
          </div>

          <div className="space-y-3 flex-1 min-h-0 overflow-y-auto pr-2 no-scrollbar">
            {filteredRegistrations.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-2xl border border-slate-100 p-6">
                <p className="text-slate-400 text-xs font-bold">Không tìm thấy hóa đơn nào</p>
              </div>
            ) : (
              filteredRegistrations.map((reg) => {
                const isActive = activeReg.id === reg.id;
                const dateStr = reg.confirmedAt || reg.createdAt;
                const regCat = categoryMap[reg.eventCategory] || categoryMap.OTHER;
                return (
                  <div
                    key={reg.id}
                    onClick={() => setSelectedReg(reg)}
                    className={`p-5 rounded-2xl border transition-all duration-300 relative group cursor-pointer ${isActive
                      ? 'bg-gradient-to-r from-indigo-50/50 via-white to-indigo-50/10 border-2 border-indigo-600 shadow-md shadow-indigo-100/45 border-l-4 border-l-indigo-600'
                      : 'bg-white border-slate-200 hover:border-slate-350 hover:shadow-sm border-l-4 border-l-transparent'
                      }`}
                  >
                    <div className="flex justify-between items-center gap-2 mb-2.5">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-lg uppercase tracking-wider ${
                          reg.status === 'CONFIRMED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : reg.status === 'CANCELLED'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : reg.status === 'REFUNDED'
                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                          {reg.status === 'CONFIRMED'
                            ? 'Đã xác thực'
                            : reg.status === 'CANCELLED'
                            ? 'Đã hủy'
                            : reg.status === 'REFUNDED'
                            ? 'Đã hoàn tiền'
                            : 'Chờ thanh toán'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full bg-gradient-to-r ${regCat.color}`} />
                          <span className="text-[10px] text-slate-700 font-black tracking-wide uppercase">
                            {regCat.label}
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-700 font-black shrink-0">
                        {formatDateTime(dateStr)}
                      </span>
                    </div>
                    <h4 className="font-black text-slate-900 text-[14px] line-clamp-2 leading-snug group-hover:text-indigo-600 transition-colors">
                      {reg.eventTitle || 'Sự kiện'}
                    </h4>
                    <div className="flex justify-between items-center pt-3.5 mt-3.5 border-t border-slate-200">
                      <div className="flex items-center gap-1.5 text-slate-750 font-extrabold">
                        <span className="material-symbols-outlined text-[16px] text-slate-600">confirmation_number</span>
                        <span className="text-xs">{reg.tickets?.length || 0} vé</span>
                      </div>
                      <span className="text-slate-900 font-black text-sm tracking-tight">
                        {formatPrice(reg.finalAmount)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="xl:col-span-5 flex flex-col h-full min-h-0 space-y-4">
          <div id="printable-ticket-card" className="bg-white rounded-[32px] sm:rounded-[40px] overflow-hidden shadow-xl shadow-slate-100 border border-slate-200/80 flex flex-col h-full min-h-0 relative">
            <div className="relative w-full h-[115px] sm:h-[125px] overflow-hidden shrink-0 bg-slate-950 flex flex-col justify-end p-5 sm:p-6">
              {activeReg.eventBannerUrl ? (
                <img
                  src={activeReg.eventBannerUrl}
                  alt=""
                  onError={(e) => { e.target.style.display = 'none'; }}
                  className="absolute inset-0 w-full h-full object-cover opacity-65"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-tr from-slate-900 via-indigo-950 to-slate-900 opacity-90" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent z-10" />
              <div className="relative z-20 space-y-1.5">
                <span className={`px-2.5 py-0.5 rounded-md text-[9px] font-black text-white uppercase tracking-widest bg-gradient-to-r ${catInfo.color} shadow-xs inline-block`}>
                  {catInfo.label}
                </span>
                <h3 className="text-lg sm:text-xl font-black text-white leading-tight tracking-tight line-clamp-1">
                  {activeReg.eventTitle}
                </h3>
              </div>
            </div>

            {/* 2. Sleek Ticket Notch Separator */}
            <div className="relative flex items-center justify-between shrink-0 bg-white">
              {/* Left Cutout */}
              <div className="w-3.5 h-6 bg-[#fbfcff] rounded-r-full border-y border-r border-slate-200 -ml-0.5" />
              {/* Dashed Line */}
              <div className="flex-1 border-t-2 border-dashed border-slate-200 mx-3" />
              {/* Right Cutout */}
              <div className="w-3.5 h-6 bg-[#fbfcff] rounded-l-full border-y border-l border-slate-200 -mr-0.5" />
            </div>

            {/* 3. Ticket Navigation & View Mode Switcher (if multiple tickets) */}
            {activeReg.status === 'CONFIRMED' && activeReg.tickets && activeReg.tickets.length > 1 && (
              <div className="px-5 py-2.5 bg-white border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 max-w-[62%]">
                  {activeReg.tickets.map((t, idx) => (
                    <button
                      key={t.id || idx}
                      onClick={() => {
                        setActiveTicketIndex(idx);
                        setTicketViewMode('single');
                      }}
                      className={`px-3 py-1 rounded-xl text-xs font-black transition-all flex items-center gap-1 shrink-0 cursor-pointer ${
                        ticketViewMode === 'single' && activeTicketIndex === idx
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'bg-slate-100 hover:bg-slate-200/70 text-slate-600'
                      }`}
                    >
                      <span>Vé #{idx + 1}</span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center bg-slate-100 rounded-xl p-0.5 shrink-0">
                  <button
                    onClick={() => setTicketViewMode('single')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                      ticketViewMode === 'single'
                        ? 'bg-white text-indigo-700 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Từng vé
                  </button>
                  <button
                    onClick={() => setTicketViewMode('list')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer ${
                      ticketViewMode === 'list'
                        ? 'bg-white text-indigo-700 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    <span>Tất cả ({activeReg.tickets.length})</span>
                  </button>
                </div>
              </div>
            )}

            {/* 4. QR Codes / Tickets Listing inside */}
            <div className="p-4 sm:p-5 pt-3.5 flex-1 min-h-0 overflow-y-auto pr-2 flex flex-col bg-white">

              {activeReg.status === 'PENDING' && (
                <div className="p-6 bg-gradient-to-br from-amber-50/80 to-orange-50/30 border border-amber-300 rounded-3xl flex items-start gap-4 shadow-sm shadow-amber-100/40">
                  <AlertCircle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-3.5 flex-1">
                    <div className="space-y-1">
                      <h5 className="font-black text-amber-900 text-sm tracking-tight">Giao dịch chờ thanh toán</h5>
                      <p className="text-amber-800/80 text-xs leading-relaxed font-semibold">
                        Đăng ký của bạn chưa hoàn tất thanh toán qua PayOS. Vui lòng tiếp tục thanh toán để nhận vé điện tử và mã QR check-in.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        disabled={isProcessingPayment}
                        onClick={() => handleContinuePayment(activeReg)}
                        className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl font-black text-xs transition-all shadow-md shadow-emerald-200/65 inline-flex items-center gap-1.5"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        {isProcessingPayment ? 'Đang chuyển hướng...' : 'Thanh toán qua PayOS'}
                      </button>
                      <button
                        disabled={isProcessingPayment}
                        onClick={() => handleCancelReg(activeReg)}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2.5 rounded-xl font-bold text-xs transition"
                      >
                        Hủy đơn
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeReg.status === 'CANCELLED' && (
                <div className="p-6 bg-rose-50 border border-rose-200 rounded-3xl flex items-start gap-4">
                  <AlertCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-3 flex-1">
                    <h5 className="font-black text-rose-900 text-sm">Đơn đăng ký đã hủy</h5>
                    <p className="text-rose-700 text-xs font-medium">
                      Đơn hàng này đã bị hủy hoặc phiên thanh toán đã hết hạn. Vé giữ chỗ đã được giải phóng lại kho vé.
                    </p>
                    <button
                      onClick={() => navigate(eventPath({ id: activeReg.eventId, slug: activeReg.eventSlug }))}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl font-black text-xs transition shadow-sm"
                    >
                      Đặt vé lại
                    </button>
                  </div>
                </div>
              )}

              {activeReg.status === 'REFUNDED' && (
                <div className="p-6 bg-purple-50 border border-purple-200 rounded-3xl flex items-start gap-4">
                  <CheckCircle2 className="w-6 h-6 text-purple-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 flex-1">
                    <h5 className="font-black text-purple-900 text-sm">Đã hoàn tiền</h5>
                    <p className="text-purple-700 text-xs font-medium">
                      Khoản thanh toán cho đơn vé này đã được hệ thống hoàn tiền thành công.
                    </p>
                  </div>
                </div>
              )}

              {activeReg.status === 'CONFIRMED' && activeReg.tickets && (
                ticketViewMode === 'single' ? (
                  (() => {
                    const currentTicket = activeReg.tickets[activeTicketIndex] || activeReg.tickets[0];
                    const companion = assignmentsMap[activeTicketIndex];
                    const currentBuyerEmail = getEffectiveBuyerEmail(user, activeReg);
                    const isAssigned = Boolean(companion && companion.email && companion.email.toLowerCase().trim() !== currentBuyerEmail);
                    const isTicketUsed = currentTicket.status === 'USED';
                    const isOnline = isEventOnline(activeReg);

                    return (
                      <div className="w-full flex flex-col items-center p-4 sm:p-5 bg-gradient-to-b from-slate-50/80 to-indigo-50/20 rounded-3xl border border-slate-200/70 shadow-sm shrink-0 my-auto">
                        {/* QR Code container */}
                        {renderTicketQrDisplay(
                          currentTicket,
                          true,
                          companion,
                          () => handleRevoke(activeTicketIndex),
                          () => handleOpenTransferModal(activeTicketIndex),
                          () => handleCopyMagicLink(currentTicket, companion, activeTicketIndex),
                          copiedIndex === activeTicketIndex,
                          activeTicketIndex,
                          currentBuyerEmail,
                          isOnline,
                          () => navigate(`/events/${activeReg.eventId}/room`),
                          activeReg.onlinePlatform,
                          qrState,
                          dynamicSecondsLeft,
                          isNetworkOnline,
                          () => setRefreshNonce((n) => n + 1),
                          currentTicket?.id || null
                        )}

                        {/* Ticket Details */}
                        <div className="text-center space-y-1 my-1.5">
                          {activeReg.tickets.length > 1 && (
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                              Vé {activeTicketIndex + 1}/{activeReg.tickets.length}
                            </span>
                          )}
                          <p className="text-xl sm:text-2xl font-black text-indigo-700 tracking-tight font-mono select-all">
                            #{currentTicket.ticketCode}
                          </p>

                          <div className="flex items-center justify-center gap-2 pt-0.5 flex-wrap">
                            <span className="inline-block px-3 py-1 bg-indigo-100/80 text-indigo-800 text-[11px] font-black rounded-xl uppercase tracking-wider">
                              {currentTicket.ticketTypeName}
                            </span>
                            {(currentTicket.seatLabel || currentTicket.seatKey) && (
                              <span className="inline-block px-3 py-1 bg-amber-100 text-amber-900 text-[11px] font-black rounded-xl">
                                {currentTicket.seatLabel || currentTicket.seatKey}
                              </span>
                            )}
                            {getTicketStatusBadge(currentTicket.status)}
                            {isOnline && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-sky-100 text-sky-800 text-[10px] font-black rounded-lg uppercase tracking-wider">
                                <Video className="w-3 h-3 text-sky-600" />
                                <span>Online</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Transfer button for single offline ticket */}
                        {!isTicketUsed && !isAssigned && !isOnline && (
                          <div className="w-full max-w-[210px] mt-1 mb-1">
                            <button
                              type="button"
                              onClick={() => handleOpenTransferModal(activeTicketIndex)}
                              className="w-full py-1.5 px-3 bg-white hover:bg-indigo-50/80 border border-indigo-200 text-indigo-600 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
                            >
                              <Send className="w-3 h-3" />
                              <span>Chuyển vé cho bạn bè</span>
                            </button>
                          </div>
                        )}

                        {/* Navigation controls if multiple tickets */}
                        {activeReg.tickets.length > 1 && (
                          <div className="flex items-center justify-between w-full pt-3 border-t border-slate-200/70 shrink-0">
                            <button
                              onClick={() => setActiveTicketIndex(prev => Math.max(0, prev - 1))}
                              disabled={activeTicketIndex === 0}
                              className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 shadow-sm transition"
                            >
                              <ChevronLeft className="w-4 h-4" />
                              <span>Vé trước</span>
                            </button>

                            <div className="flex items-center gap-1.5">
                              {activeReg.tickets.map((_, dotIdx) => (
                                <button
                                  key={dotIdx}
                                  onClick={() => setActiveTicketIndex(dotIdx)}
                                  className={`h-2 rounded-full transition-all ${
                                    activeTicketIndex === dotIdx 
                                      ? 'w-6 bg-indigo-600' 
                                      : 'w-2 bg-slate-300 hover:bg-slate-400'
                                  }`}
                                />
                              ))}
                            </div>

                            <button
                              onClick={() => setActiveTicketIndex(prev => Math.min(activeReg.tickets.length - 1, prev + 1))}
                              disabled={activeTicketIndex === activeReg.tickets.length - 1}
                              className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 shadow-sm transition"
                            >
                              <span>Vé sau</span>
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  /* List View: All tickets stacked cleanly and comfortably */
                  <div className="flex flex-col gap-3 flex-1">
                    {activeReg.tickets.map((t, idx) => {
                      const companion = assignmentsMap[idx];
                      const currentBuyerEmail = getEffectiveBuyerEmail(user, activeReg);
                      const isAssigned = Boolean(companion && companion.email && companion.email.toLowerCase().trim() !== currentBuyerEmail);

                      return (
                        <div
                          key={t.id || idx}
                          className="flex items-center justify-between gap-3 p-3.5 bg-slate-50/90 border border-slate-200/80 rounded-2xl shrink-0 shadow-2xs hover:border-indigo-300 transition"
                        >
                          <div className="flex items-center gap-3.5 min-w-0 flex-1">
                            {renderTicketQrDisplay(
                              t,
                              false,
                              companion,
                              () => handleRevoke(idx),
                              () => handleOpenTransferModal(idx),
                              () => handleCopyMagicLink(t, companion, idx),
                              copiedIndex === idx,
                              idx,
                              currentBuyerEmail,
                              isEventOnline(activeReg),
                              () => navigate(`/events/${activeReg.eventId}/room`),
                              activeReg.onlinePlatform,
                              qrState,
                              dynamicSecondsLeft,
                              isNetworkOnline,
                              () => setRefreshNonce((n) => n + 1),
                              currentTicketIdForHook
                            )}

                            <div className="text-left min-w-0 flex-1 flex flex-col justify-center gap-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                                  Vé #{idx + 1}
                                </span>
                                {getTicketStatusBadge(t.status)}
                                <span className="inline-block px-2 py-0.5 bg-indigo-50 border border-indigo-100 text-indigo-700 text-[10px] font-black rounded-md uppercase tracking-wider">
                                  {t.ticketTypeName}
                                </span>
                                {isAssigned && (
                                  <span
                                    className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[9px] font-bold truncate max-w-[140px]"
                                    title={`Đã gửi: ${companion.email}`}
                                  >
                                    Đã gửi: {companion.email}
                                  </span>
                                )}
                              </div>
                              <p className="text-sm sm:text-base font-black text-indigo-700 font-mono tracking-tight select-all">
                                #{t.ticketCode}
                              </p>
                              {(t.seatLabel || t.seatKey) && (
                                <span className="inline-block mt-1 px-2.5 py-0.5 bg-amber-100 text-amber-900 text-[11px] font-black rounded-lg">
                                  {t.seatLabel || t.seatKey}
                                </span>
                              )}
                              {isAssigned && (
                                <div className="flex items-center gap-1.5 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => handleRevoke(idx)}
                                    className="text-rose-600 hover:text-rose-700 font-bold hover:underline cursor-pointer"
                                    title={isEventOnline(activeReg) ? "Thu hồi quyền truy cập phòng họp" : "Thu hồi mã QR về máy bạn"}
                                  >
                                    Thu hồi
                                  </button>
                                  {isEventOnline(activeReg) && (
                                    <>
                                      <span className="text-slate-300">•</span>
                                      <button
                                        type="button"
                                        onClick={() => handleCopyMagicLink(t, companion, idx)}
                                        className="text-indigo-600 hover:text-indigo-700 font-bold hover:underline cursor-pointer"
                                        title="Sao chép link phòng chờ ảo"
                                      >
                                        {copiedIndex === idx ? 'Đã chép link' : 'Copy link'}
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setActiveTicketIndex(idx);
                              setTicketViewMode('single');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/80 text-indigo-600 font-black text-xs shrink-0 transition shadow-2xs cursor-pointer flex items-center gap-1 ml-2 active:scale-95"
                            title="Xem riêng mã QR của vé này"
                          >
                            <span>Xem vé</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </div>

            {/* Ticket Footer details */}
            <div className="px-6 py-3 bg-white flex justify-between items-center text-[10px] font-bold text-slate-400 shrink-0 border-t border-slate-100">
              <span>{isEventOnline(activeReg) ? 'Phòng họp ảo Prestige Planner' : 'Hệ thống Prestige Planner'}</span>
              <span>{isEventOnline(activeReg) ? 'Bảo mật phiên trực tuyến 24/7' : 'Hỗ trợ check-in 24/7'}</span>
            </div>
          </div>
        </div>

        {/* Right Column: Schedule Details & Smart Wallets */}

        <div className="xl:col-span-3 flex flex-col h-full min-h-0 overflow-y-auto no-scrollbar gap-6">

          {/* Detailed Schedule info */}
          <div className="bg-white p-6 rounded-[32px] border border-slate-200/80 shadow-sm space-y-6 flex-shrink-0">
            <h3 className="text-lg font-black text-slate-900 tracking-tight">Chi tiết lịch trình</h3>

            <div className="space-y-6">
              <div className="flex gap-4">
                <div className="w-11 h-11 bg-indigo-50/70 border border-indigo-100/60 rounded-xl flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5 text-indigo-600" />
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-black text-slate-700 uppercase tracking-wider">Thời gian bắt đầu</p>
                  <p className="text-[14.5px] font-black text-slate-900 leading-snug">
                    {formatDate(activeReg.eventStartDate) || 'Đang cập nhật'}
                  </p>
                  <p className="text-xs text-slate-700 font-extrabold">
                    {formatTime(activeReg.eventStartDate)} - {formatTime(activeReg.eventEndDate)}
                  </p>
                </div>
              </div>

              <div className="flex gap-4 pt-6 border-t border-slate-200">
                <div className={`w-11 h-11 ${isEventOnline(activeReg) ? 'bg-sky-50/70 border-sky-100/60 text-sky-600' : 'bg-purple-50/70 border-purple-100/60 text-purple-600'} border rounded-xl flex items-center justify-center shrink-0`}>
                  {isEventOnline(activeReg) ? <Video className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
                </div>
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className={`text-[10px] font-black ${isEventOnline(activeReg) ? 'text-sky-700' : 'text-slate-700'} uppercase tracking-wider`}>
                      {isEventOnline(activeReg) ? 'Hình thức tham dự' : 'Địa điểm tổ chức'}
                    </p>
                    {isEventOnline(activeReg) && (
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[9px] font-black rounded-full uppercase">
                        Trực tuyến
                      </span>
                    )}
                  </div>
                  <p className="text-[14.5px] font-black text-slate-900 leading-snug">
                    {activeReg.eventVenue || (isEventOnline(activeReg) ? 'Họp trực tuyến qua Prestige Live' : 'Đang cập nhật')}
                  </p>
                  {isEventOnline(activeReg) ? (
                    <div className="pt-1 space-y-2">
                      <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                        Tham dự trực tiếp trên trình duyệt web qua phòng chờ ảo bảo mật cao.
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate(`/events/${activeReg.eventId}/room`)}
                        className="w-full py-2 px-3 bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white rounded-xl font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
                      >
                        <Laptop className="w-3.5 h-3.5" />
                        <span>Vào phòng chờ sự kiện</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 font-medium">
                      Vui lòng có mặt tại địa điểm trước giờ bắt đầu 15-30 phút để hoàn tất thủ tục check-in.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Support Integration */}
          <div className="pt-2 flex-shrink-0">
            <button
              type="button"
              onClick={handleOpenContactModal}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3.5 rounded-2xl flex items-center justify-center gap-2.5 font-black transition-all active:scale-95 text-xs shadow-md shadow-indigo-200/70 cursor-pointer"
            >
              <MessageSquare className="w-4.5 h-4.5 text-white" />
              <span>Liên hệ Ban tổ chức</span>
            </button>
          </div>
        </div>

      </div>

      {/* Contact Event Organizer Modal */}
      {isContactModalOpen && activeReg && (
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
                <h3 className="text-base font-black text-slate-900">Liên hệ Ban tổ chức sự kiện</h3>
                <p className="text-xs text-slate-500 truncate">{activeReg.eventTitle}</p>
              </div>
            </div>

            <form onSubmit={(e) => handleSendOrganizerMessage(e, activeReg)} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Chủ đề hỗ trợ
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
                  Nội dung cần hỗ trợ
                </label>
                <textarea
                  rows={4}
                  placeholder="Nhập câu hỏi về vé, mã QR check-in, lịch trình sự kiện hoặc yêu cầu hỗ trợ hoàn/đổi vé..."
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  className="w-full p-3 text-sm rounded-none border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 transition"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                <button
                  type="button"
                  onClick={(e) => handleSendOrganizerMessage(e, activeReg)}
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

      {/* Companion Ticket Transfer Modal */}
      {isTransferModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  {isEventOnline(activeReg) ? <Video className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                </div>
                <h4 className="font-black text-slate-900 text-sm">
                  {isEventOnline(activeReg)
                    ? `Chuyển quyền tham dự Online ${transferTicketIndex !== null ? `#${transferTicketIndex + 1}` : ''}`
                    : `Chuyển vé ${transferTicketIndex !== null ? `#${transferTicketIndex + 1}` : ''} cho bạn bè`}
                </h4>
              </div>
              <button
                onClick={() => setIsTransferModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mb-4 leading-relaxed font-medium">
              {isEventOnline(activeReg)
                ? 'Nhập email bạn bè để chuyển quyền tham gia sự kiện trực tuyến. Người nhận sẽ đăng nhập vào phòng chờ ảo (/events/:id/room) bằng chính tài khoản email này.'
                : 'Nhập email bạn bè để gửi vé. Mã QR trên máy của bạn sẽ được chuyển giao và hiển thị trực tiếp trên thiết bị của bạn bè qua Magic Link.'}
            </p>

            <div className="space-y-3 mb-5">
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                  Họ tên người nhận
                </label>
                <input
                  type="text"
                  value={transferName}
                  onChange={(e) => setTransferName(e.target.value)}
                  placeholder="Nguyễn Văn B"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                  Email người nhận <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  value={transferEmail}
                  onChange={(e) => {
                    setTransferEmail(e.target.value);
                    setTransferError('');
                  }}
                  placeholder="friend@example.com"
                  className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs font-semibold outline-none focus:bg-white ${
                    transferError ? 'border-rose-400' : 'border-slate-200 focus:border-indigo-500'
                  }`}
                />
                {transferError && (
                  <p className="text-[11px] font-bold text-rose-500 mt-1">{transferError}</p>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={transferLoading}
                onClick={() => setIsTransferModalOpen(false)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={transferLoading}
                onClick={handleConfirmTransfer}
                className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-200 cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
              >
                {transferLoading ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Đang gửi email...</span>
                  </>
                ) : (
                  <span>Xác nhận chuyển</span>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      <ConfirmActionModal
        isOpen={Boolean(cancelRegTarget)}
        onClose={() => !isProcessingPayment && setCancelRegTarget(null)}
        onConfirm={confirmCancelReg}
        actionType="suspend"
        badgeText="Xác nhận hủy vé"
        title="Hủy đơn đăng ký vé"
        eventName={cancelRegTarget?.eventTitle}
        message="Bạn có chắc chắn muốn hủy đơn đăng ký vé này không?"
        description="Thao tác này sẽ hủy đơn đăng ký hiện tại của bạn."
        confirmText="Xác nhận hủy"
        isLoading={isProcessingPayment}
      />
    </div>
  );
};

export default AttendeeTicketsPage;
