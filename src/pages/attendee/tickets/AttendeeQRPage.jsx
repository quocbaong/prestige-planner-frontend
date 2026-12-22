import React, { useState, useEffect, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useNavigate, useLocation } from 'react-router-dom';
import { QrCode, ArrowLeft, ChevronLeft, ChevronRight, CheckCircle2, Video, Laptop, RefreshCw, WifiOff, Send, AlertCircle } from 'lucide-react';
import { useAuth } from '@/stores/useAuth';
import { registrationService } from '@/services/attendee/registrationService';
import { ticketService, isEventOnline } from '@/services/attendee/ticketService';
import { chatSocket } from '@/services/core/chatSocket';
import {
  nextRefreshDelayMs,
  mapQrError,
  formatCheckedIn,
  getSecondsRemaining,
  resolveLocalExpiresAtMs,
  isQrStale,
  NETWORK_RETRY_DELAY_MS,
} from '@/lib/checkin/dynamicQr';

/* categoryMap is retained in the UI data contract for future ticket detail rendering. */
const categoryMap = {
  MUSIC: { label: 'ÂM NHẠC', color: 'from-pink-500 to-rose-600', text: 'text-rose-500', bg: 'bg-rose-50' },
  TECH: { label: 'CÔNG NGHỆ', color: 'from-blue-500 to-indigo-600', text: 'text-indigo-500', bg: 'bg-indigo-50' },
  FOOD: { label: 'ẨM THỰC', color: 'from-amber-500 to-orange-600', text: 'text-orange-500', bg: 'bg-orange-50' },
  ART: { label: 'NGHỆ THUẬT', color: 'from-purple-500 to-violet-600', text: 'text-violet-500', bg: 'bg-purple-50' },
  BUSINESS: { label: 'DOANH NGHIỆP', color: 'from-emerald-500 to-teal-600', text: 'text-emerald-500', bg: 'bg-emerald-50' },
  SPORTS: { label: 'THỂ THAO', color: 'from-sky-500 to-blue-600', text: 'text-sky-500', bg: 'bg-sky-50' },
  EDUCATION: { label: 'GIÁO DỤC', color: 'from-cyan-500 to-blue-500', text: 'text-cyan-600', bg: 'bg-cyan-50' },
  ENTERTAINMENT: { label: 'GIẢI TRÍ', color: 'from-fuchsia-500 to-pink-600', text: 'text-fuchsia-500', bg: 'bg-fuchsia-50' },
  OTHER: { label: 'KHÁC', color: 'from-slate-500 to-slate-700', text: 'text-slate-655', bg: 'bg-slate-50' }
};

const AttendeeQRPage = () => {
  void categoryMap;
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [registrations, setRegistrations] = useState([]);
  const [selectedReg, setSelectedReg] = useState(null);
  const [activeTicketIdx, setActiveTicketIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [, setError] = useState('');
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
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [isTabVisible, setIsTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );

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

  useEffect(() => {
    if (!user?.id) return undefined;
    const release = chatSocket.acquire(user.id);
    const unsub = chatSocket.on('ticket:checked-in', (payload) => {
      if (!payload?.ticketId) return;
      const targetId = String(payload.ticketId);
      const checkedInAt = payload.checkedInAt || new Date().toISOString();
      const applyCheckedIn = (reg) => ({
        ...reg,
        tickets: Array.isArray(reg.tickets)
          ? reg.tickets.map((t) =>
              String(t.id) === targetId
                ? { ...t, status: 'USED', checkedInAt }
                : t
            )
          : reg.tickets,
      });
      setRegistrations((prev) => prev.map(applyCheckedIn));
      setSelectedReg((prev) => (prev ? applyCheckedIn(prev) : prev));
    });
    return () => {
      unsub();
      release();
    };
  }, [user?.id]);

  useEffect(() => {
    const fetchRegistrations = async () => {
      try {
        setLoading(true);
        const response = await registrationService.getMyRegistrations();
        const data = response.data || [];

        // Filter out only CONFIRMED registrations with valid tickets
        const confirmedRegs = data.filter(r => r.status === 'CONFIRMED' && r.tickets && r.tickets.length > 0);
        setRegistrations(confirmedRegs);

        // Check if navigated with a specific registration from state
        const passedId = location.state?.selectedRegId;
        if (passedId) {
          const matched = confirmedRegs.find(r => r.id === passedId);
          if (matched) {
            setSelectedReg(matched);
            return;
          }
        }

        if (confirmedRegs.length > 0) {
          setSelectedReg(confirmedRegs[0]);
        }
      } catch (err) {
        console.error('Error fetching registrations:', err);
        setError('Không thể tải thông tin vé của bạn.');
      } finally {
        setLoading(false);
      }
    };
    fetchRegistrations();
  }, [location.state]);

  const activeRegForHook = selectedReg || registrations[0] || null;
  const ticketsForHook = activeRegForHook?.tickets || [];
  const currentTicketForHook = ticketsForHook[activeTicketIdx] || ticketsForHook[0] || null;
  const isOnlineEventForHook = isEventOnline(activeRegForHook);
  const currentTicketId = currentTicketForHook?.id || null;
  const currentTicketStatus = currentTicketForHook?.status || '';
  const currentTicketCheckedInAt = currentTicketForHook?.checkedInAt || null;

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
    if (!currentTicketId || isOnlineEventForHook) {
      setQrState({
        status: 'idle',
        payload: '',
        ttlSeconds: 0,
        expiresAt: null,
        checkedInAt: null,
      });
      return undefined;
    }

    if (currentTicketStatus === 'USED') {
      setQrState({
        status: 'checked_in',
        payload: '',
        ttlSeconds: 0,
        expiresAt: null,
        checkedInAt: currentTicketCheckedInAt,
      });
      return undefined;
    }

    if (currentTicketStatus && currentTicketStatus !== 'ACTIVE') {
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
        const res = await ticketService.getDynamicQr(currentTicketId);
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
        setSecondsLeft(getSecondsRemaining(localExpiresAt));
        const delayMs = nextRefreshDelayMs(data);
        refreshTimer = setTimeout(fetchDynamicQr, delayMs);
      } catch (err) {
        if (cancelled) return;
        const mapped = mapQrError(err);
        if (mapped.kind === 'CHECKED_IN') {
          markTicketUsedLocally(currentTicketId, mapped.checkedInAt);
          setQrState({
            status: 'checked_in',
            payload: '',
            ttlSeconds: 0,
            expiresAt: null,
            checkedInAt: mapped.checkedInAt || currentTicketCheckedInAt || null,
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
    currentTicketId,
    currentTicketStatus,
    currentTicketCheckedInAt,
    isOnlineEventForHook,
    isNetworkOnline,
    isTabVisible,
    refreshNonce,
    markTicketUsedLocally,
  ]);

  useEffect(() => {
    if (!isTabVisible || qrState.expiresAt == null) {
      setSecondsLeft(0);
      return undefined;
    }
    const update = () => {
      if (isQrStale(qrState.expiresAt)) {
        setQrState((prev) => prev.expiresAt === qrState.expiresAt
          ? { ...prev, status: 'loading', payload: '', expiresAt: null } : prev);
        setRefreshNonce((n) => n + 1);
        return;
      }
      setSecondsLeft(getSecondsRemaining(qrState.expiresAt));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [qrState.status, qrState.expiresAt, isTabVisible]);

  if (loading) {
    return <div className="bg-[#fbfcff] min-h-screen" />;
  }

  if (registrations.length === 0) {
    return (
      <div className="max-w-md mx-auto py-16 px-6 text-center bg-[#fbfcff] min-h-[600px] flex flex-col justify-center items-center">
        <div className="w-20 h-20 bg-indigo-50 text-indigo-600 rounded-[28px] border border-indigo-100 flex items-center justify-center mb-6 shadow-sm">
          <QrCode className="w-10 h-10" />
        </div>
        <h2 className="text-2xl font-black text-slate-900 mb-2 tracking-tight">Chưa có vé để Check-in</h2>
        <p className="text-slate-500 text-xs font-semibold leading-relaxed max-w-[320px] mb-8">
          Bạn cần có các đăng ký sự kiện đã thanh toán thành công để hiển thị mã QR Check-in tại quầy đón tiếp.
        </p>
        <button
          onClick={() => navigate('/events')}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-3.5 rounded-xl font-black text-xs shadow-md shadow-indigo-100 transition-all active:scale-95"
        >
          Khám phá sự kiện ngay
        </button>
      </div>
    );
  }

  const activeReg = selectedReg || registrations[0];
  const ticketsList = activeReg.tickets || [];
  const currentTicket = ticketsList[activeTicketIdx] || ticketsList[0];

  // Format dates
  const formatEventDate = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('vi-VN', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  };

  const progressBase = Math.max(1, qrState.ttlSeconds || secondsLeft || 1);
  const progressPercent = Math.max(0, Math.min(100, (secondsLeft / progressBase) * 100));

  return (
    <div className="bg-[#fbfcff] min-h-screen pb-20">
      <div className="max-w-2xl mx-auto py-8 px-6 animate-in fade-in slide-in-from-bottom-4 duration-700">

        {/* Navigation back header */}
        <div className="flex justify-between items-center mb-8">
          <button
            onClick={() => navigate(-1)}
            className="p-3 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-all shadow-sm flex items-center justify-center shrink-0 active:scale-95"
          >
            <ArrowLeft className="w-5 h-5 text-slate-800" />
          </button>

          <div className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full shadow-sm">
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
            <span className="text-[10px] font-black uppercase tracking-wider">Sẵn sàng Check-in</span>
          </div>
        </div>

        {/* Dropdown selector for event */}
        <div className="space-y-2 mb-8">
          <label className="block text-[10px] font-black text-slate-600 uppercase tracking-widest text-center">
            Chọn sự kiện check-in
          </label>
          <select
            value={activeReg.id}
            onChange={(e) => {
              const matched = registrations.find(r => r.id === e.target.value);
              if (matched) {
                setSelectedReg(matched);
                setActiveTicketIdx(0);
              }
            }}
            className="w-full bg-white border-2 border-slate-300 hover:border-slate-400 text-slate-900 rounded-2xl py-3 px-4 font-black text-xs transition-all focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            {registrations.map(r => (
              <option key={r.id} value={r.id}>
                {r.eventTitle}
              </option>
            ))}
          </select>
        </div>

        {/* Outer QR Code container / Online Virtual Venue */}
        {(
          activeReg.isOnline ||
          activeReg.onlinePlatform ||
          (activeReg.eventVenue && (
            activeReg.eventVenue.toLowerCase().includes('trực tuyến') ||
            activeReg.eventVenue.toLowerCase().includes('online') ||
            activeReg.eventVenue.toLowerCase().includes('zoom') ||
            activeReg.eventVenue.toLowerCase().includes('teams') ||
            activeReg.eventVenue.toLowerCase().includes('meet')
          )) ||
          (activeReg.eventTitle && (
            activeReg.eventTitle.toLowerCase().includes('trực tuyến') ||
            activeReg.eventTitle.toLowerCase().includes('online') ||
            activeReg.eventTitle.toLowerCase().includes('webinar')
          ))
        ) ? (
          <div className="flex flex-col items-center justify-center mb-8">
            <div className="w-[320px] bg-gradient-to-b from-indigo-950 via-slate-900 to-indigo-950 text-white rounded-[36px] shadow-xl border border-indigo-800/60 p-7 flex flex-col items-center text-center relative overflow-hidden mb-6">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-600 to-sky-500 flex items-center justify-center text-white mb-3 shadow-lg shadow-indigo-500/40">
                <Laptop className="w-8 h-8" />
              </div>
              <span className="px-3 py-1 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-black uppercase tracking-wider mb-2 border border-sky-400/30 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Sự kiện Trực tuyến
              </span>
              <h3 className="text-base font-black text-white mb-1">
                Phòng chờ trực tuyến
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed font-medium mb-4">
                Sự kiện tổ chức trực tuyến. Nhấn nút để vào phòng chờ bảo mật.
              </p>

              <button
                type="button"
                onClick={() => navigate(`/events/${activeReg.eventId}/room`)}
                className="w-full py-3 px-4 bg-gradient-to-r from-indigo-500 via-indigo-600 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white rounded-2xl text-xs font-black transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/50 cursor-pointer active:scale-95"
              >
                <Video className="w-4 h-4" />
                <span>VÀO PHÒNG CHỜ SỰ KIỆN →</span>
              </button>

              <p className="mt-3.5 text-sm font-black text-indigo-300 tracking-wider font-mono select-all">
                #{currentTicket?.ticketCode}
              </p>
            </div>

            {/* Ticket switcher */}
            {ticketsList.length > 1 && (
              <div className="flex items-center gap-3 bg-white border border-slate-200 shadow-sm p-1.5 rounded-xl mb-4">
                <button
                  onClick={() => setActiveTicketIdx(prev => Math.max(0, prev - 1))}
                  disabled={activeTicketIdx === 0}
                  className="p-1.5 hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:hover:bg-transparent rounded-lg transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-black text-slate-800">
                  Vé {activeTicketIdx + 1} / {ticketsList.length}
                </span>
                <button
                  onClick={() => setActiveTicketIdx(prev => Math.min(ticketsList.length - 1, prev + 1))}
                  disabled={activeTicketIdx === ticketsList.length - 1}
                  className="p-1.5 hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:hover:bg-transparent rounded-lg transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center mb-8">
            <div className="relative group mb-6">
              {/* Decorative Corner Scanning Corners */}
              <div className="absolute -top-4 -left-4 w-10 h-10 border-t-4 border-l-4 border-indigo-600 rounded-tl-2xl"></div>
              <div className="absolute -top-4 -right-4 w-10 h-10 border-t-4 border-r-4 border-indigo-600 rounded-tr-2xl"></div>
              <div className="absolute -bottom-4 -left-4 w-10 h-10 border-b-4 border-l-4 border-indigo-600 rounded-bl-2xl"></div>
              <div className="absolute -bottom-4 -right-4 w-10 h-10 border-b-4 border-r-4 border-indigo-600 rounded-br-2xl"></div>

              {/* QR Card Frame */}
              <div className="w-[320px] min-h-[340px] bg-white rounded-[36px] shadow-[0_15px_40px_rgba(0,0,0,0.04)] border border-slate-200/80 flex flex-col items-center justify-center p-6 sm:p-7 transition-transform duration-300 hover:scale-[1.01] relative overflow-hidden">
                {currentTicket?.status === 'USED' || qrState.status === 'checked_in' ? (
                  <div className="flex flex-col items-center justify-center text-center py-6 space-y-3">
                    <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                      <CheckCircle2 className="w-9 h-9" />
                    </div>
                    <span className="px-3.5 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-black tracking-wide shadow-sm">
                      {formatCheckedIn(qrState.checkedInAt || currentTicket?.checkedInAt)}
                    </span>
                    <p className="text-[11px] font-semibold text-slate-500 max-w-[220px]">
                      Vé này đã được soát tại cổng và không còn hiệu lực quét lại.
                    </p>
                  </div>
                ) : qrState.status === 'transferred' ? (
                  <div className="flex flex-col items-center justify-center text-center py-6 space-y-2.5">
                    <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center">
                      <Send className="w-7 h-7" />
                    </div>
                    <span className="px-3 py-1 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-black">
                      Đã chuyển cho {currentTicket?.holderEmail || 'người nhận'}
                    </span>
                    <p className="text-[11px] text-slate-500 max-w-[220px]">
                      Mã QR chỉ hiển thị cho người nhận vé qua liên kết trong email.
                    </p>
                  </div>
                ) : !isNetworkOnline || qrState.status === 'network_error' ? (
                  <div className="flex flex-col items-center justify-center text-center py-6 space-y-3">
                    <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center">
                      <WifiOff className="w-7 h-7" />
                    </div>
                    <p className="text-xs font-black text-slate-800">
                      Cần kết nối mạng để hiển thị mã QR
                    </p>
                    <p className="text-[11px] text-slate-500 max-w-[220px]">
                      Mã QR động được cấp trực tiếp từ máy chủ để chống gian lận.
                    </p>
                    <button
                      type="button"
                      onClick={() => setRefreshNonce((n) => n + 1)}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black transition cursor-pointer"
                    >
                      Thử lại
                    </button>
                  </div>
                ) : qrState.status === 'forbidden' || qrState.status === 'invalid' ? (
                  <div className="flex flex-col items-center justify-center text-center py-6 space-y-2.5">
                    <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center">
                      <AlertCircle className="w-7 h-7" />
                    </div>
                    <p className="text-xs font-black text-rose-700">
                      {qrState.status === 'forbidden'
                        ? 'Bạn không có quyền hiển thị mã QR của vé này'
                        : 'Vé không còn hiệu lực để check-in'}
                    </p>
                  </div>
                ) : qrState.status === 'ready' && qrState.payload ? (
                  <>
                    {/* QR Image */}
                    <div className="w-44 h-44 sm:w-48 sm:h-48 relative flex items-center justify-center">
                      <QRCodeSVG
                        value={qrState.payload}
                        title="Check-in QR Code"
                        marginSize={4}
                        className="w-full h-full object-contain"
                      />

                      {/* Dynamic scan line overlay */}
                      <div className="absolute left-0 right-0 h-0.5 bg-indigo-500/30 animate-pulse pointer-events-none"></div>
                    </div>

                    {/* Dynamic countdown timer row */}
                    <div className="w-full mt-3 space-y-1">
                      <div className="flex items-center justify-between text-[11px] px-1 font-bold">
                        <span className="text-slate-500 flex items-center gap-1.5">
                          <RefreshCw className="w-3 h-3 animate-spin text-indigo-600" />
                          <span>Mã QR đổi sau:</span>
                        </span>
                        <span className={`font-mono font-black ${secondsLeft <= 5 ? 'text-rose-600' : 'text-indigo-600'}`}>
                          {secondsLeft}s
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-1000 rounded-full ${
                            secondsLeft <= 5 ? 'bg-rose-500' : 'bg-gradient-to-r from-indigo-500 to-purple-600'
                          }`}
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center py-10 gap-3">
                    <div className="w-10 h-10 border-4 border-indigo-500/20 border-t-indigo-600 rounded-full animate-spin"></div>
                    <p className="text-[11px] font-bold text-slate-400">Đang lấy mã QR động...</p>
                  </div>
                )}

                {/* Ticket code readout */}
                <p className="mt-2 text-sm font-black text-indigo-700 tracking-tight font-mono select-all">
                  #{currentTicket?.ticketCode}
                </p>
                <div className="flex items-center justify-center gap-1.5 mt-1">
                  <span className="px-2 py-0.5 bg-indigo-50 border border-indigo-100 text-indigo-700 text-[10px] font-black rounded-md uppercase tracking-wider">
                    {currentTicket?.ticketTypeName || 'Vé'}
                  </span>
                  <span className={`px-2 py-0.5 border text-[10px] font-bold rounded-md uppercase tracking-wider ${
                    currentTicket?.status === 'USED' || qrState.status === 'checked_in'
                      ? 'bg-slate-100 text-slate-700 border-slate-200'
                      : qrState.status === 'transferred'
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-100'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-100'
                  }`}>
                    {currentTicket?.status === 'USED' || qrState.status === 'checked_in'
                      ? 'Đã check-in'
                      : qrState.status === 'transferred'
                      ? 'Đã chuyển'
                      : 'Hợp lệ'}
                  </span>
                </div>
              </div>
            </div>

            {/* Ticket switcher (if multiple tickets in this registration) */}
            {ticketsList.length > 1 && (
              <div className="flex items-center gap-3 bg-white border border-slate-200 shadow-sm p-1.5 rounded-xl mb-4">
                <button
                  onClick={() => setActiveTicketIdx(prev => Math.max(0, prev - 1))}
                  disabled={activeTicketIdx === 0}
                  className="p-1.5 hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:hover:bg-transparent rounded-lg transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-black text-slate-800">
                  Vé {activeTicketIdx + 1} / {ticketsList.length}
                </span>
                <button
                  onClick={() => setActiveTicketIdx(prev => Math.min(ticketsList.length - 1, prev + 1))}
                  disabled={activeTicketIdx === ticketsList.length - 1}
                  className="p-1.5 hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:hover:bg-transparent rounded-lg transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Live Ticket Details */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex justify-between items-start border-b border-slate-100 pb-3">
            <div>
              <p className="text-[10px] font-black text-slate-600 uppercase tracking-widest mb-1">Đăng ký của tôi</p>
              <h3 className="text-base font-black text-slate-950 leading-snug">{activeReg.eventTitle}</h3>
            </div>
            <span className="bg-indigo-50 text-indigo-700 px-3.5 py-1 rounded-lg border border-indigo-100 text-[9px] font-black uppercase tracking-wider">
              {currentTicket?.ticketTypeName || 'Standard'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[10px] font-black text-slate-455 uppercase tracking-widest mb-0.5">Người tham gia</p>
              <p className="text-xs font-black text-slate-800">{user?.fullName || "Nguyễn Văn Khách"}</p>
            </div>
            <div>
              <p className="text-[10px] font-black text-slate-455 uppercase tracking-widest mb-0.5">Mã đăng ký</p>
              <p className="text-xs font-black text-slate-800">{activeReg.orderNumber || `#${activeReg.id.toString().substring(0, 8).toUpperCase()}`}</p>
            </div>
            <div>
              <p className="text-[10px] font-black text-slate-455 uppercase tracking-widest mb-0.5">Thời gian diễn ra</p>
              <p className="text-xs font-bold text-slate-800 leading-snug">{formatEventDate(activeReg.eventStartDate)}</p>
            </div>
            <div>
              <p className="text-[10px] font-black text-slate-455 uppercase tracking-widest mb-0.5">Địa điểm</p>
              <p className="text-xs font-semibold text-slate-800 line-clamp-2 leading-relaxed">{activeReg.eventVenue || 'Đang cập nhật'}</p>
            </div>
          </div>
        </div>

        {/* Simple note card */}
        <div className="mt-6 p-5 bg-slate-50 border border-slate-200 rounded-2xl flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
          <p className="text-xs font-semibold text-slate-600 leading-relaxed">
            Mã QR này được cập nhật theo tài khoản của bạn. Vui lòng không chia sẻ mã này để tránh mất quyền check-in.
          </p>
        </div>

      </div>
    </div>
  );
};

export default AttendeeQRPage;
