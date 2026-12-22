import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Calendar,
  MapPin,
  ShieldCheck,
  Ticket,
  Lock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Video,
  WifiOff,
} from 'lucide-react';
import { ticketService, isEventOnline } from '@/services/attendee/ticketService';
import { eventService } from '@/services/events/eventService';
import { nextRefreshDelayMs, getSecondsRemaining, resolveLocalExpiresAtMs, isQrStale, NETWORK_RETRY_DELAY_MS } from '@/lib/checkin/dynamicQr';
import {
  mapGuestQrResponse,
  mapGuestQrError,
  MISSING_LINK_MESSAGE,
  REVOKED_LINK_MESSAGE,
  NETWORK_ERROR_MESSAGE,
} from '@/lib/checkin/guestQr';

const GuestTicketViewPage = () => {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('t') || '').trim();

  const [viewState, setViewState] = useState({
    kind: token ? 'LOADING' : 'INVALID',
    ticket: null,
    payload: '',
    ttlSeconds: 0,
    expiresAt: null,
    checkedInAt: null,
    message: token ? '' : MISSING_LINK_MESSAGE,
  });
  const [eventInfo, setEventInfo] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [isTabVisible, setIsTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );

  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = document.visibilityState !== 'hidden';
      if (visible) {
        setViewState((prev) => prev.kind === 'ACTIVE' && isQrStale(prev.expiresAt)
          ? { ...prev, kind: 'LOADING', payload: '', expiresAt: null } : prev);
      }
      setIsTabVisible(visible);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  useEffect(() => {
    if (!token || !isTabVisible) return undefined;

    let cancelled = false;
    let refreshTimer = null;

    const fetchGuestQr = async () => {
      try {
        const res = await ticketService.getGuestQr(token);
        if (cancelled) return;

        const mapped = mapGuestQrResponse(res?.data);
        if (mapped.kind === 'ACTIVE') {
          const localExpiresAt = resolveLocalExpiresAtMs(res?.data);
          setViewState({
            kind: 'ACTIVE',
            ticket: mapped.ticket,
            payload: mapped.payload,
            ttlSeconds: mapped.ttlSeconds,
            expiresAt: localExpiresAt,
            checkedInAt: null,
            message: '',
          });
          setSecondsLeft(getSecondsRemaining(localExpiresAt));
          refreshTimer = setTimeout(fetchGuestQr, nextRefreshDelayMs(res?.data));
        } else if (mapped.kind === 'USED') {
          setViewState({
            kind: 'USED',
            ticket: mapped.ticket,
            payload: '',
            ttlSeconds: 0,
            expiresAt: null,
            checkedInAt: mapped.checkedInAt,
            message: mapped.message,
          });
        } else {
          setViewState({
            kind: 'INVALID',
            ticket: mapped.ticket,
            payload: '',
            ttlSeconds: 0,
            expiresAt: null,
            checkedInAt: null,
            message: mapped.message,
          });
        }
      } catch (err) {
        if (cancelled) return;
        const mappedErr = mapGuestQrError(err);
        if (mappedErr.kind === 'NETWORK') refreshTimer = setTimeout(fetchGuestQr, NETWORK_RETRY_DELAY_MS);
        setViewState((prev) => ({
          kind: mappedErr.kind,
          ticket: mappedErr.kind === 'NETWORK' ? prev.ticket : null,
          payload: '',
          ttlSeconds: 0,
          expiresAt: null,
          checkedInAt: null,
          message: mappedErr.message,
        }));
      }
    };

    fetchGuestQr();

    return () => {
      cancelled = true;
      if (refreshTimer) clearTimeout(refreshTimer);
    };
  }, [token, refreshNonce, isTabVisible]);

  const eventId = viewState.ticket?.eventId || null;

  useEffect(() => {
    if (!eventId) return undefined;
    let cancelled = false;

    eventService
      .getPublicEventDetail(eventId)
      .then((res) => {
        if (!cancelled) {
          setEventInfo(res?.data || null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEventInfo(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [eventId]);

  useEffect(() => {
    if (!isTabVisible || viewState.kind !== 'ACTIVE' || viewState.expiresAt == null) {
      return undefined;
    }
    const update = () => {
      if (isQrStale(viewState.expiresAt)) {
        setViewState((prev) => prev.expiresAt === viewState.expiresAt
          ? { ...prev, kind: 'LOADING', payload: '', expiresAt: null } : prev);
        setRefreshNonce((n) => n + 1);
        return;
      }
      setSecondsLeft(getSecondsRemaining(viewState.expiresAt));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [viewState.kind, viewState.expiresAt, isTabVisible]);

  const effectiveState = token
    ? viewState
    : {
        kind: 'INVALID',
        ticket: null,
        payload: '',
        ttlSeconds: 0,
        expiresAt: null,
        checkedInAt: null,
        message: MISSING_LINK_MESSAGE,
      };

  const ticket = effectiveState.ticket;
  const ticketCode = ticket?.ticketCode || '';
  const holderEmail = ticket?.holderEmail || '';
  const holderName = ticket?.holderName || '';
  const ticketTypeName = ticket?.ticketTypeName || '';
  const isOnline = eventInfo ? isEventOnline(eventInfo) : false;
  const eventTitle = eventInfo?.title || (effectiveState.kind === 'LOADING' ? 'Đang tải thông tin sự kiện...' : 'Vé tham dự sự kiện');
  const venue = eventInfo?.venue || eventInfo?.address || (isOnline ? 'Trực tuyến (Online)' : '');

  const totalSeconds = effectiveState.ttlSeconds > 0
    ? effectiveState.ttlSeconds
    : Math.max(secondsLeft, 1);
  const progressPercent = Math.min(100, Math.max(0, (secondsLeft / totalSeconds) * 100));

  const isHealthyBadge = effectiveState.kind === 'ACTIVE' || effectiveState.kind === 'USED' || effectiveState.kind === 'LOADING';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-6 font-sans select-none">
      {/* Top Header */}
      <header className="max-w-md mx-auto w-full flex items-center justify-between py-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/40">
            <Ticket className="w-4 h-4" />
          </div>
          <span className="font-black text-sm tracking-tight text-white">Prestige Ticket</span>
        </div>
        {effectiveState.kind === 'USED' ? (
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Đã check-in
          </span>
        ) : isHealthyBadge ? (
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            Vé chính chủ
          </span>
        ) : effectiveState.kind === 'REVOKED' ? (
          <span className="px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-400 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
            <Lock className="w-3.5 h-3.5" />
            Vé đã thu hồi
          </span>
        ) : effectiveState.kind === 'NETWORK' ? (
          <span className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
            <WifiOff className="w-3.5 h-3.5" />
            Mất kết nối
          </span>
        ) : (
          <span className="px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-400 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            Liên kết không hợp lệ
          </span>
        )}
      </header>

      {/* Main Ticket Pass Card */}
      <main className="max-w-md mx-auto w-full my-auto py-6">
        <div className="bg-slate-900 rounded-[32px] border border-slate-800 shadow-2xl overflow-hidden relative">
          {/* Header Banner */}
          <div className="p-6 bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-900 border-b border-slate-800">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-400 text-[10px] font-black uppercase tracking-wider border border-indigo-500/30">
                {isOnline ? 'Online Webinar' : ticketTypeName || 'Vé vào cổng chính thức'}
              </span>
              {ticketCode && (
                <span className="text-[11px] font-mono text-slate-400 font-bold">
                  #{ticketCode}
                </span>
              )}
            </div>

            <h1 className="text-xl font-black text-white tracking-tight leading-snug mb-3">
              {eventTitle}
            </h1>

            {(ticket?.seatLabel || ticket?.seatKey) && (
              <div className="mb-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 text-xs font-black">
                <span>Vị trí ghế: {ticket.seatLabel || ticket.seatKey}</span>
              </div>
            )}

            <div className="space-y-1.5 text-xs text-slate-300 font-medium">
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span>Vé có giá trị cho 01 người tham dự</span>
              </div>
              {isOnline ? (
                <div className="flex items-center gap-2">
                  <Video className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span className="text-indigo-300">Tham gia trực tuyến</span>
                </div>
              ) : venue ? (
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span className="truncate">{venue}</span>
                </div>
              ) : null}
            </div>
          </div>

          {/* Ticket Body */}
          {effectiveState.kind === 'LOADING' ? (
            <div className="p-10 flex flex-col items-center bg-white text-slate-900 text-center">
              <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mb-3" />
              <p className="text-xs font-bold text-slate-600">Đang xác thực liên kết vé...</p>
            </div>
          ) : effectiveState.kind === 'REVOKED' ? (
            <div className="p-8 flex flex-col items-center bg-white text-slate-900 text-center">
              <div className="w-16 h-16 rounded-3xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4 shadow-sm">
                <Lock className="w-8 h-8" />
              </div>
              <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black uppercase tracking-wider mb-2">
                Vé Đã Bị Thu Hồi
              </span>
              <h2 className="text-xl font-black text-slate-900 tracking-tight mb-2">
                Liên kết không còn tồn tại
              </h2>
              <p className="text-xs text-slate-500 max-w-sm leading-relaxed mb-6 font-medium">
                {effectiveState.message || REVOKED_LINK_MESSAGE}
              </p>
              <Link
                to="/"
                className="mt-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
              >
                Về trang chủ Prestige Planner
              </Link>
            </div>
          ) : effectiveState.kind === 'INVALID' ? (
            <div className="p-8 flex flex-col items-center bg-white text-slate-900 text-center">
              <div className="w-16 h-16 rounded-3xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4 shadow-sm">
                <AlertTriangle className="w-8 h-8" />
              </div>
              <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black uppercase tracking-wider mb-2">
                Liên kết không hợp lệ
              </span>
              <h2 className="text-lg font-black text-slate-900 tracking-tight mb-2">
                {effectiveState.message || MISSING_LINK_MESSAGE}
              </h2>
              <p className="text-xs text-slate-500 max-w-sm leading-relaxed mb-6 font-medium">
                Vui lòng mở đúng liên kết mới nhất được gửi qua email hoặc liên hệ người chuyển nhượng vé.
              </p>
              <Link
                to="/"
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
              >
                Về trang chủ Prestige Planner
              </Link>
            </div>
          ) : effectiveState.kind === 'NETWORK' ? (
            <div className="p-8 flex flex-col items-center bg-white text-slate-900 text-center">
              <div className="w-16 h-16 rounded-3xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mb-4 shadow-sm">
                <WifiOff className="w-8 h-8" />
              </div>
              <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black uppercase tracking-wider mb-2">
                Không có kết nối mạng
              </span>
              <p className="text-xs text-slate-600 max-w-sm leading-relaxed mb-5 font-semibold">
                {effectiveState.message || NETWORK_ERROR_MESSAGE}
              </p>
              <button
                type="button"
                onClick={() => setRefreshNonce((n) => n + 1)}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-sm flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Thử lại
              </button>
            </div>
          ) : (
            <div className="p-6 flex flex-col items-center bg-white text-slate-900">
              {(holderName || holderEmail) && (
                <div className="w-full flex items-center justify-between text-xs font-bold text-slate-500 mb-4 px-2 gap-2">
                  <span>Người thụ hưởng:</span>
                  <span className="text-indigo-700 truncate max-w-[220px]">
                    {holderEmail || holderName}
                  </span>
                </div>
              )}

              {isOnline ? (
                <div className="w-full flex flex-col items-center py-4 px-2 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-sky-500 to-indigo-600 text-white flex items-center justify-center mb-3 shadow-md shadow-sky-200">
                    <Video className="w-8 h-8" />
                  </div>
                  <span className="px-3 py-1 rounded-full bg-sky-100 text-sky-800 text-[10px] font-black uppercase tracking-wider mb-2 border border-sky-200/60">
                    Vé Tham Gia Trực Tuyến
                  </span>
                  <h3 className="text-lg font-black text-slate-900 tracking-tight mb-1">
                    Phòng chờ sự kiện
                  </h3>
                  <p className="text-xs text-slate-500 max-w-xs leading-relaxed mb-5 font-medium">
                    Bạn đã được trao quyền tham gia sự kiện. Nhấn nút dưới để vào phòng chờ.
                  </p>

                  <Link
                    to={
                      eventId
                        ? `/events/${eventId}/room?email=${encodeURIComponent(holderEmail)}`
                        : `/login?email=${encodeURIComponent(holderEmail)}`
                    }
                    className="w-full py-3.5 px-6 bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white font-black text-xs rounded-2xl shadow-lg shadow-indigo-200 transition active:scale-95 flex items-center justify-center gap-2"
                  >
                    <Video className="w-4 h-4" />
                    <span>VÀO PHÒNG CHỜ SỰ KIỆN →</span>
                  </Link>
                </div>
              ) : effectiveState.kind === 'USED' ? (
                <div className="w-full py-8 px-4 flex flex-col items-center text-center bg-emerald-50 rounded-3xl border border-emerald-200">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mb-3 shadow-md shadow-emerald-200">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-wider mb-2">
                    Check-in thành công
                  </span>
                  <p className="text-base font-black text-emerald-900">
                    {effectiveState.message}
                  </p>
                </div>
              ) : (
                <div className="relative p-4 bg-slate-50 rounded-3xl border-2 border-indigo-100 shadow-inner flex flex-col items-center">
                  <div className="relative bg-white p-3 rounded-2xl shadow-sm border border-slate-100">
                    <QRCodeSVG
                      value={effectiveState.payload}
                      size={200}
                      level="H"
                      marginSize={1}
                      className="rounded-lg transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-transparent via-indigo-500/10 to-transparent pointer-events-none rounded-2xl animate-pulse"></div>
                  </div>

                  <div className="w-full mt-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-500 flex items-center gap-1">
                        <RefreshCw className="w-3 h-3 animate-spin text-indigo-600" />
                        Mã QR đổi sau:
                      </span>
                      <span className={`font-mono font-black ${secondsLeft <= 5 ? 'text-rose-600' : 'text-indigo-600'}`}>
                        {secondsLeft}s
                      </span>
                    </div>

                    <div className="w-full h-1 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-1000 rounded-full ${
                          secondsLeft <= 5 ? 'bg-rose-500' : 'bg-indigo-600'
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Cut-out ticket notch effect */}
          <div className="relative h-6 bg-slate-900 flex items-center justify-between px-[-12px]">
            <div className="w-6 h-6 rounded-full bg-slate-950 -ml-3"></div>
            <div className="flex-1 border-t-2 border-dashed border-slate-700 mx-2"></div>
            <div className="w-6 h-6 rounded-full bg-slate-950 -mr-3"></div>
          </div>

          {/* Footer Info */}
          <div className="p-4 bg-slate-900 text-center text-[11px] text-slate-400">
            <p className="font-semibold">
              {isOnline
                ? 'Nhấn nút phía trên để tham gia phòng họp ảo'
                : 'Mở trực tiếp trên trình duyệt điện thoại để soát vé'}
            </p>
            <p className="text-slate-600 text-[10px] mt-0.5">Hệ sinh thái Quản lý Sự kiện Prestige Planner</p>
          </div>
        </div>
      </main>

      {/* Bottom Legal / Help */}
      <footer className="max-w-md mx-auto w-full text-center text-xs text-slate-500 pb-2">
        <p>Cần hỗ trợ? Vui lòng liên hệ Người mua hoặc Ban tổ chức sự kiện.</p>
      </footer>
    </div>
  );
};

export default GuestTicketViewPage;
