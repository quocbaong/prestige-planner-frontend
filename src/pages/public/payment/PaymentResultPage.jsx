import { QRCodeSVG } from 'qrcode.react';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  QrCode,
  Ticket,
  ArrowRight,
  RefreshCw,
  Calendar,
  MapPin,
  ExternalLink,
  ShieldCheck,
  Home
} from 'lucide-react';
import { registrationService } from '@/services/attendee/registrationService';
import { useAuth } from '@/stores/useAuth';

const formatPrice = (val) => {
  if (val === undefined || val === null) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
};

const PaymentResultPage = () => {
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  // State: 'checking' | 'success' | 'pending' | 'cancelled' | 'refunded' | 'unauthorized' | 'error'
  const [pageState, setPageState] = useState('checking');
  const [registration, setRegistration] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [pollAttempt, setPollAttempt] = useState(0);

  const pollTimerRef = useRef(null);
  const isUnmountedRef = useRef(false);

  // Retrieve pending registration identifier (do not use PayOS payment link id from ?id=)
  const registrationId =
    sessionStorage.getItem('pendingRegistrationId') ||
    searchParams.get('registrationId');

  const eventId =
    sessionStorage.getItem('pendingEventId') ||
    searchParams.get('eventId');

  const payosStatusParam = searchParams.get('status'); // 'success' | 'cancel' (advisory only)

  useEffect(() => {
    isUnmountedRef.current = false;
    const queryRegId = searchParams.get('registrationId');
    const queryEventId = searchParams.get('eventId');
    if (queryRegId) {
      sessionStorage.setItem('pendingRegistrationId', queryRegId);
    }
    if (queryEventId) {
      sessionStorage.setItem('pendingEventId', queryEventId);
    }
    return () => {
      isUnmountedRef.current = true;
      clearTimeout(pollTimerRef.current);
    };
  }, [searchParams]);

  const startPolling = useCallback(async (targetId) => {
    clearTimeout(pollTimerRef.current);

    let attempts = 0;
    const maxAttempts = 35; // 30s initial + 1m extended = ~35 attempts total

    const check = async () => {
      if (isUnmountedRef.current) return;
      attempts++;
      setPollAttempt(attempts);

      try {
        const response = await registrationService.getMyRegistrationDetail(targetId);
        const found = response.data;

        if (found) {
          setRegistration(found);

          // 1. Terminal: CONFIRMED
          if (found.status === 'CONFIRMED') {
            const tickets = Array.isArray(found.tickets) ? found.tickets : [];
            const allReady = tickets.length > 0 && tickets.every(t =>
              ['ACTIVE', 'USED'].includes(t.status)
              && typeof t.qrCodeToken === 'string'
              && t.qrCodeToken.trim().length > 0
            );

            if (allReady) {
              setPageState('success');
              sessionStorage.removeItem('pendingRegistrationId');
              return;
            }
            // If CONFIRMED but tickets are still being issued/QR generated, keep polling!
          }

          // 2. Terminal: CANCELLED
          if (found.status === 'CANCELLED') {
            setPageState('cancelled');
            sessionStorage.removeItem('pendingRegistrationId');
            return;
          }

          // 3. Terminal: REFUNDED
          if (found.status === 'REFUNDED') {
            setPageState('refunded');
            sessionStorage.removeItem('pendingRegistrationId');
            return;
          }
        } else if (attempts >= 5 && payosStatusParam === 'cancel') {
          setPageState('cancelled');
          return;
        }

        // Continue polling if not reached max attempts
        if (attempts < maxAttempts) {
          const delay = attempts <= 15 ? 2000 : 5000;
          pollTimerRef.current = setTimeout(check, delay);
        } else {
          // Polling timeout: status still PENDING
          setPageState('pending');
        }
      } catch (err) {
        console.error('Payment polling error:', err);
        if (err.response?.status === 401) {
          setPageState('unauthorized');
          return;
        }
        if (attempts < maxAttempts) {
          pollTimerRef.current = setTimeout(check, 3000);
        } else {
          setPageState('pending');
        }
      }
    };

    check();
  }, [payosStatusParam]);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setPageState('unauthorized');
      return;
    }

    if (!registrationId) {
      if (payosStatusParam === 'cancel') {
        setPageState('cancelled');
      } else {
        setPageState('error');
        setErrorMessage('Không tìm thấy thông tin đơn đăng ký. Vui lòng kiểm tra danh sách trong mục Vé của tôi.');
      }
      return;
    }

    setPageState('checking');
    startPolling(registrationId);
  }, [user, authLoading, registrationId, payosStatusParam, startPolling]);

  const handleManualRetry = () => {
    if (!registrationId) return;
    setPageState('checking');
    startPolling(registrationId);
  };

  const handleCreateNewPaymentLink = async () => {
    if (!registration?.id) return;
    try {
      setPageState('checking');
      setErrorMessage('');
      const res = await registrationService.createPaymentLink(registration.id);
      const data = res.data || {};

      // 1. PENDING + paymentUrl -> Redirect to PayOS
      if (data.status === 'PENDING' && data.paymentUrl) {
        window.location.assign(data.paymentUrl);
        return;
      }

      // 2. PAID / SUCCEEDED -> Payment already completed; re-poll to show success and QR
      if (data.status === 'PAID' || data.status === 'SUCCEEDED') {
        startPolling(registration.id);
        return;
      }

      // 3. PENDING without URL -> Link is being minted concurrently; wait 1-2s and retry
      if (data.status === 'PENDING' && !data.paymentUrl) {
        setErrorMessage('Liên kết thanh toán đang được hệ thống tạo. Vui lòng chờ 1-2 giây rồi thử lại.');
        setPageState('pending');
        return;
      }

      // 4. NEEDS_REVIEW / AMOUNT_MISMATCH -> Needs manual review
      if (data.status === 'NEEDS_REVIEW' || data.status === 'AMOUNT_MISMATCH') {
        setErrorMessage('Giao dịch đang được đối soát do cần kiểm tra thêm. Vui lòng liên hệ hỗ trợ kèm mã đơn.');
        setPageState('pending');
        return;
      }

      // Fallback if URL is returned under another status
      if (data.paymentUrl) {
        window.location.assign(data.paymentUrl);
        return;
      }

      setErrorMessage(data.message || 'Chưa thể tạo liên kết thanh toán. Vui lòng thử lại sau.');
      setPageState('pending');
    } catch (err) {
      console.error('Create payment link error:', err);
      setErrorMessage(err.response?.data?.message || 'Có lỗi xảy ra khi tạo lại liên kết thanh toán.');
      setPageState('pending');
    }
  };

  const handleCancelRegistration = async () => {
    if (!registration?.id) return;
    try {
      const evId = registration.eventId || eventId;
      await registrationService.cancelRegistration(evId, registration.id);
      setPageState('cancelled');
      sessionStorage.removeItem('pendingRegistrationId');
    } catch (err) {
      console.error('Cancel registration error:', err);
      alert('Không thể hủy đơn đăng ký. Vui lòng thử lại sau.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between font-sans text-slate-800 dark:text-slate-100">
      {/* Top Simple Navigation */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-black text-xl text-indigo-600 dark:text-indigo-400">
            <span className="p-2 bg-indigo-50 dark:bg-indigo-950/60 rounded-xl">
              <Ticket className="w-5 h-5" />
            </span>
            Prestige Planner
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to="/events"
              className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white transition px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Khám phá sự kiện
            </Link>
            <Link
              to="/attendee/tickets"
              className="text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-3.5 py-1.5 rounded-lg hover:bg-indigo-100 transition"
            >
              Vé của tôi
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-12 flex flex-col justify-center">
        <AnimatePresence mode="wait">
          {/* STATE 1: CHECKING / POLLING */}
          {pageState === 'checking' && (
            <Motion.div
              key="checking"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-100 dark:border-slate-800 text-center space-y-6"
            >
              <div className="relative w-20 h-20 mx-auto">
                <div className="absolute inset-0 rounded-full border-4 border-indigo-100 dark:border-indigo-950/60"></div>
                <div className="absolute inset-0 rounded-full border-4 border-indigo-600 border-t-transparent animate-spin"></div>
                <div className="absolute inset-0 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <ShieldCheck className="w-8 h-8" />
                </div>
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                  Đang xác thực thanh toán
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed max-w-md mx-auto">
                  Hệ thống đang đối soát dữ liệu với cổng PayOS và ngân hàng. Vui lòng giữ tab này trong vài giây...
                </p>
              </div>

              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                <Motion.div
                  className="bg-indigo-600 h-full rounded-full"
                  initial={{ width: '10%' }}
                  animate={{ width: `${Math.min(95, pollAttempt * 6 + 15)}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>

              <div className="flex items-center justify-center gap-2 text-xs text-slate-400 font-semibold">
                <Clock className="w-3.5 h-3.5 animate-spin" />
                <span>Lần kiểm tra thứ {pollAttempt}...</span>
              </div>
            </Motion.div>
          )}

          {/* STATE 2: SUCCESS */}
          {pageState === 'success' && (
            <Motion.div
              key="success"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-100 dark:border-slate-800 space-y-6"
            >
              <div className="text-center space-y-3">
                <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center mx-auto shadow-lg shadow-emerald-100/50">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                  Thanh toán thành công!
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-sm">
                  Đơn hàng và vé điện tử của bạn đã được kích hoạt thành công.
                </p>
              </div>

              {/* Order & Event Summary Card */}
              {registration && (
                <div className="bg-slate-50 dark:bg-slate-800/60 p-6 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-4">
                  <div className="border-b border-slate-200/60 dark:border-slate-700 pb-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Sự kiện</span>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {registration.eventTitle || 'Sự kiện Prestige Planner'}
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block font-medium">Mã đăng ký</span>
                      <span className="font-bold text-slate-900 dark:text-slate-200 font-mono">
                        {registration.orderNumber || `#${String(registration.id).substring(0, 8).toUpperCase()}`}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-medium">Tổng tiền</span>
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">
                        {formatPrice(registration.finalAmount)}
                      </span>
                    </div>
                  </div>

                  {/* Issued Tickets List */}
                  {Array.isArray(registration.tickets) && registration.tickets.length > 0 && (
                    <div className="pt-3 border-t border-slate-200/60 dark:border-slate-700 space-y-2.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                        Vé đã phát ({registration.tickets.length})
                      </span>
                      {registration.tickets.map((t, idx) => (
                        <div
                          key={t.id || idx}
                          className="flex items-center justify-between p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/50 dark:border-slate-800"
                        >
                          <div className="flex items-center gap-3">
                            {t.qrImageUrl ? (
                              <img src={t.qrImageUrl} alt="QR Code" className="w-10 h-10 rounded-lg object-contain bg-white p-0.5 border border-slate-200" />
                            ) : t.qrCodeToken ? (
                              <div className="p-1 bg-white rounded-lg border border-slate-200 shadow-sm shrink-0">
                                <QRCodeSVG value={t.qrCodeToken} size={36} />
                              </div>
                            ) : (
                              <span className="p-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-lg">
                                <QrCode className="w-5 h-5" />
                              </span>
                            )}
                            <div>
                              <p className="font-bold text-slate-900 dark:text-white text-xs">
                                {t.ticketTypeName || 'Vé tham dự'}
                              </p>
                              <p className="text-[11px] text-slate-400 font-mono">
                                {t.ticketCode || `#${String(t.id).substring(0, 8)}`}
                              </p>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 font-bold text-[10px] rounded-full">
                            {t.status || 'ACTIVE'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-col gap-3 pt-2">
                <Link
                  to="/attendee/tickets"
                  className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition shadow-lg shadow-indigo-100 dark:shadow-none flex items-center justify-center gap-2"
                >
                  <Ticket className="w-4 h-4" />
                  Xem vé trong mục Vé của tôi
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {eventId && (
                  <Link
                    to={`/events/${eventId}`}
                    className="w-full py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-2xl transition text-center"
                  >
                    Quay lại trang sự kiện
                  </Link>
                )}
              </div>
            </Motion.div>
          )}

          {/* STATE 3: PENDING (Delayed Webhook) */}
          {pageState === 'pending' && (
            <Motion.div
              key="pending"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-100 dark:border-slate-800 text-center space-y-6"
            >
              <div className="w-16 h-16 bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-2xl flex items-center justify-center mx-auto shadow-lg shadow-amber-100/50">
                <Clock className="w-9 h-9" />
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                  Đang chờ cổng thanh toán xác nhận
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed max-w-md mx-auto">
                  Giao dịch của bạn đã được ghi nhận. PayOS đang xử lý webhook chuyển khoản. Bạn có thể kiểm tra lại hoặc quay lại mục Vé của tôi sau vài phút.
                </p>
                {errorMessage && (
                  <p className="text-xs text-rose-500 font-semibold">{errorMessage}</p>
                )}
              </div>

              <div className="flex flex-col gap-3 pt-2">
                <button
                  onClick={handleManualRetry}
                  className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition shadow-lg shadow-indigo-100 dark:shadow-none flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  Kiểm tra lại trạng thái
                </button>
                {registration && Number(registration.finalAmount) > 0 && (
                  <button
                    onClick={handleCreateNewPaymentLink}
                    className="w-full py-3 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-bold text-xs rounded-2xl transition"
                  >
                    Mở lại trang thanh toán PayOS
                  </button>
                )}
                <Link
                  to="/attendee/tickets"
                  className="w-full py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-2xl transition text-center"
                >
                  Đến trang Vé của tôi
                </Link>
                {registration && (
                  <button
                    onClick={handleCancelRegistration}
                    className="w-full py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 font-bold text-xs rounded-2xl transition"
                  >
                    Hủy đơn hàng này
                  </button>
                )}
              </div>
            </Motion.div>
          )}

          {/* STATE 4: CANCELLED OR FAILED */}
          {pageState === 'cancelled' && (
            <Motion.div
              key="cancelled"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-100 dark:border-slate-800 text-center space-y-6"
            >
              <div className="w-16 h-16 bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto shadow-lg shadow-rose-100/50">
                <XCircle className="w-9 h-9" />
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                  Giao dịch chưa hoàn tất
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed max-w-md mx-auto">
                  Bạn đã hủy thanh toán hoặc phiên giao dịch đã hết hạn. Vé giữ chỗ đã được giải phóng.
                </p>
                <p className="text-xs text-slate-400">
                  Lưu ý: Nếu tài khoản của bạn đã bị trừ tiền, vui lòng liên hệ bộ phận hỗ trợ kèm mã đăng ký để được hoàn tiền.
                </p>
              </div>

              <div className="flex flex-col gap-3 pt-2">
                {eventId ? (
                  <Link
                    to={`/events/${eventId}`}
                    className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition shadow-lg shadow-indigo-100 dark:shadow-none flex items-center justify-center gap-2"
                  >
                    Thử đăng ký lại
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                ) : (
                  <Link
                    to="/events"
                    className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition shadow-lg shadow-indigo-100 dark:shadow-none flex items-center justify-center gap-2"
                  >
                    Khám phá sự kiện khác
                  </Link>
                )}
                <Link
                  to="/support"
                  className="w-full py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-2xl transition text-center"
                >
                  Liên hệ hỗ trợ
                </Link>
              </div>
            </Motion.div>
          )}

          {/* STATE: REFUNDED */}
          {pageState === 'refunded' && (
            <Motion.div
              key="refunded"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-100 dark:border-slate-800 text-center space-y-6"
            >
              <div className="w-16 h-16 bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 rounded-2xl flex items-center justify-center mx-auto shadow-lg shadow-purple-100/50">
                <CheckCircle2 className="w-9 h-9" />
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                  Đơn hàng đã được hoàn tiền
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed max-w-md mx-auto">
                  Khoản tiền cho đơn hàng này đã được hệ thống xử lý hoàn trả. Tiền sẽ được chuyển về tài khoản thanh toán gốc của bạn theo quy định của ngân hàng.
                </p>
              </div>

              {registration && (
                <div className="bg-slate-50 dark:bg-slate-800/60 p-5 rounded-2xl border border-slate-100 dark:border-slate-800 text-left space-y-2.5 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Sự kiện:</span>
                    <span className="font-bold text-slate-900 dark:text-white max-w-[220px] truncate">
                      {registration.eventTitle || 'Sự kiện Prestige Planner'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Mã đơn:</span>
                    <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                      {registration.orderNumber || `#${String(registration.id).substring(0, 8).toUpperCase()}`}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-slate-200/60 dark:border-slate-700">
                    <span className="text-slate-400">Số tiền hoàn:</span>
                    <span className="font-black text-purple-600 dark:text-purple-400 text-sm font-mono">
                      {formatPrice(registration.finalAmount)}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-3 pt-2">
                <Link
                  to="/attendee/tickets"
                  className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition shadow-lg shadow-indigo-100 dark:shadow-none flex items-center justify-center gap-2"
                >
                  <Ticket className="w-4 h-4" />
                  Xem danh sách vé của tôi
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {eventId ? (
                  <Link
                    to={`/events/${eventId}`}
                    className="w-full py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-2xl transition text-center"
                  >
                    Xem lại sự kiện
                  </Link>
                ) : (
                  <Link
                    to="/events"
                    className="w-full py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-2xl transition text-center"
                  >
                    Khám phá sự kiện khác
                  </Link>
                )}
              </div>
            </Motion.div>
          )}

          {/* STATE 5: UNAUTHORIZED */}
          {pageState === 'unauthorized' && (
            <Motion.div
              key="unauthorized"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-100 dark:border-slate-800 text-center space-y-6"
            >
              <div className="w-16 h-16 bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-2xl flex items-center justify-center mx-auto">
                <AlertTriangle className="w-9 h-9" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                  Phiên đăng nhập đã hết hạn
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-sm max-w-sm mx-auto">
                  Vui lòng đăng nhập lại để xem kết quả thanh toán và tải mã vé QR.
                </p>
              </div>
              <Link
                to="/login"
                state={{ from: `/payment-result${window.location.search}` }}
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition block text-center shadow-lg shadow-indigo-100 dark:shadow-none"
              >
                Đăng nhập lại
              </Link>
            </Motion.div>
          )}

          {/* STATE 6: ERROR */}
          {pageState === 'error' && (
            <Motion.div
              key="error"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-100 dark:border-slate-800 text-center space-y-6"
            >
              <div className="w-16 h-16 bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto">
                <AlertTriangle className="w-9 h-9" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                  Không thể kiểm tra đơn hàng
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-sm max-w-sm mx-auto">
                  {errorMessage || 'Đã xảy ra sự cố trong quá trình đối soát kết quả giao dịch.'}
                </p>
              </div>
              <Link
                to="/attendee/tickets"
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition block text-center"
              >
                Về danh sách vé của tôi
              </Link>
            </Motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Simple Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-6 text-center text-xs text-slate-400">
        <p>© 2026 Prestige Planner. Nền tảng quản lý và tổ chức sự kiện chuyên nghiệp.</p>
      </footer>
    </div>
  );
};

export default PaymentResultPage;
