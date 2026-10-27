import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Copy,
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
  Ticket,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  RefreshCw,
  XCircle,
  Calendar,
  Info
} from 'lucide-react';
import { registrationService } from '@/services/attendee/registrationService';
import { useAuth } from '@/stores/useAuth';
import { eventPath } from '@/lib/eventPath';

const formatCurrency = (val) => {
  if (val === undefined || val === null) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
};

const formatDate = (dateStr) => {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  return d.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
};

const BANK_BIN_MAP = {
  '970422': 'MB Bank (Quân đội)',
  '970436': 'Vietcombank',
  '970407': 'Techcombank',
  '970418': 'BIDV',
  '970405': 'Agribank',
  '970432': 'VPBank',
  '970416': 'ACB',
  '970423': 'TPBank'
};

const resolveBankName = (bin) => {
  if (!bin) return 'Ngân hàng thụ hưởng';
  return BANK_BIN_MAP[String(bin)] || `Ngân hàng (BIN: ${bin})`;
};

const ticketsReady = (reg) => {
  const tickets = Array.isArray(reg?.tickets) ? reg.tickets : [];
  return (
    tickets.length > 0 &&
    tickets.every(
      (t) =>
        ['ACTIVE', 'USED'].includes(t.status) &&
        typeof t.qrCodeToken === 'string' &&
        t.qrCodeToken.trim().length > 0
    )
  );
};

const CheckoutPage = () => {
  const { registrationId: paramRegId } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const registrationId = paramRegId || sessionStorage.getItem('pendingRegistrationId');

  const [registration, setRegistration] = useState(null);
  const [paymentAuth, setPaymentAuth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedField, setCopiedField] = useState(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isCancelled, setIsCancelled] = useState(false);
  const [isRefunded, setIsRefunded] = useState(false);
  const [isReview, setIsReview] = useState(false);
  const [reviewMessage, setReviewMessage] = useState('');

  // Timer countdown: 30 minutes from creation
  const [timeLeft, setTimeLeft] = useState(30 * 60);

  const pollTimerRef = useRef(null);
  const isUnmountedRef = useRef(false);
  const isPollingRef = useRef(false);

  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
      isPollingRef.current = false;
      clearTimeout(pollTimerRef.current);
    };
  }, []);

  // Copy to clipboard helper
  const handleCopy = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    setCopiedField(fieldName);
    setTimeout(() => {
      if (!isUnmountedRef.current) setCopiedField(null);
    }, 2000);
  };

  // Polling loop to detect when Webhook confirms payment
  const startPolling = useCallback(async (targetId) => {
    clearTimeout(pollTimerRef.current);
    if (isPollingRef.current) return;
    isPollingRef.current = true;

    const check = async () => {
      if (isUnmountedRef.current) {
        isPollingRef.current = false;
        return;
      }
      try {
        const response = await registrationService.getMyRegistrations();
        const list = Array.isArray(response.data) ? response.data : [];
        const found = list.find((r) => String(r.id) === String(targetId));

        if (found) {
          setRegistration(found);

          if (found.status === 'CONFIRMED') {
            if (ticketsReady(found)) {
              setIsSuccess(true);
              sessionStorage.removeItem('pendingRegistrationId');
              isPollingRef.current = false;
              return;
            }
          }

          if (found.status === 'CANCELLED') {
            setIsCancelled(true);
            sessionStorage.removeItem('pendingRegistrationId');
            isPollingRef.current = false;
            return;
          }

          if (found.status === 'REFUNDED') {
            setIsRefunded(true);
            sessionStorage.removeItem('pendingRegistrationId');
            isPollingRef.current = false;
            return;
          }
        }

        // Retry polling every 2.5 seconds
        if (!isUnmountedRef.current && !isSuccess && !isCancelled && !isRefunded && !isReview) {
          pollTimerRef.current = setTimeout(check, 2500);
        } else {
          isPollingRef.current = false;
        }
      } catch (err) {
        console.error('Polling checkout error:', err);
        if (!isUnmountedRef.current && !isSuccess && !isCancelled && !isRefunded && !isReview) {
          pollTimerRef.current = setTimeout(check, 4000);
        } else {
          isPollingRef.current = false;
        }
      }
    };

    check();
  }, [isSuccess, isCancelled, isRefunded, isReview]);

  // Initial load
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate(`/login?redirect=/checkout/${registrationId}`, { replace: true });
      return;
    }

    if (!registrationId) {
      setError('Không tìm thấy mã đơn hàng. Vui lòng kiểm tra lại trong mục Vé của tôi.');
      setLoading(false);
      return;
    }

    const initCheckout = async () => {
      try {
        setLoading(true);
        setError('');

        // 1. Fetch registration detail
        const myRegsRes = await registrationService.getMyRegistrations();
        const list = Array.isArray(myRegsRes.data) ? myRegsRes.data : [];
        const found = list.find((r) => String(r.id) === String(registrationId));

        if (!found) {
          setError('Không tìm thấy thông tin đơn đăng ký.');
          setLoading(false);
          return;
        }

        setRegistration(found);

        // Check if already confirmed
        if (found.status === 'CONFIRMED') {
          if (ticketsReady(found)) {
            setIsSuccess(true);
            setLoading(false);
            return;
          }

          // Confirmed by PayOS, but ticket-service is still generating QR codes
          setRegistration(found);
          startPolling(registrationId);
          setLoading(false);
          return;
        }

        if (found.status === 'CANCELLED') {
          setIsCancelled(true);
          setLoading(false);
          return;
        }

        if (found.status === 'REFUNDED') {
          setIsRefunded(true);
          setLoading(false);
          return;
        }

        // 2. Fetch payment authorization details (PayOS QR, account info)
        const payRes = await registrationService.createPaymentLink(registrationId);
        const authData = payRes.data || {};
        setPaymentAuth(authData);

        // Handle edge-case authData statuses
        if (authData.status === 'NEEDS_REVIEW' || authData.status === 'AMOUNT_MISMATCH') {
          setReviewMessage(authData.message || 'Giao dịch đang được bộ phận tài chính đối soát do cần kiểm tra thêm. Vui lòng liên hệ hỗ trợ kèm mã đơn.');
          setIsReview(true);
          setLoading(false);
          return;
        }

        if (authData.status === 'CANCELLED' || authData.status === 'EXPIRED' || authData.status === 'FAILED') {
          setIsCancelled(true);
          setLoading(false);
          return;
        }

        // If authData is already PAID/SUCCEEDED, background polling below will immediately confirm it

        // Calculate countdown timer using expiredAt (epoch seconds) if present
        if (authData.expiredAt) {
          const nowSec = Math.floor(Date.now() / 1000);
          const remaining = Math.max(0, authData.expiredAt - nowSec);
          setTimeLeft(remaining);
        } else if (found.createdAt) {
          const createdTime = new Date(found.createdAt).getTime();
          const elapsedSeconds = Math.floor((Date.now() - createdTime) / 1000);
          const remaining = Math.max(0, 30 * 60 - elapsedSeconds);
          setTimeLeft(remaining);
        }

        // 3. Start background polling
        startPolling(registrationId);
      } catch (err) {
        console.error('Failed to init checkout:', err);
        setError(err.response?.data?.message || 'Không thể tải thông tin thanh toán.');
      } finally {
        setLoading(false);
      }
    };

    initCheckout();
  }, [user, authLoading, registrationId, navigate, startPolling]);

  // Refresh payment link (generates fresh order code / expiredAt after V11)
  const handleRefreshPaymentLink = async () => {
    if (!registration?.id) return;
    try {
      setLoading(true);
      setError('');
      const payRes = await registrationService.createPaymentLink(registration.id);
      const authData = payRes.data || {};
      setPaymentAuth(authData);

      if (authData.status === 'NEEDS_REVIEW' || authData.status === 'AMOUNT_MISMATCH') {
        setReviewMessage(authData.message || 'Giao dịch đang được bộ phận tài chính đối soát do cần kiểm tra thêm. Vui lòng liên hệ hỗ trợ kèm mã đơn.');
        setIsReview(true);
        setLoading(false);
        return;
      }

      if (authData.status === 'CANCELLED' || authData.status === 'EXPIRED' || authData.status === 'FAILED') {
        setIsCancelled(true);
        setLoading(false);
        return;
      }

      if (authData.expiredAt) {
        const nowSec = Math.floor(Date.now() / 1000);
        const remaining = Math.max(0, authData.expiredAt - nowSec);
        setTimeLeft(remaining);
      } else {
        setTimeLeft(30 * 60);
      }

      isPollingRef.current = false;
      startPolling(registration.id);
    } catch (err) {
      console.error('Failed to refresh payment link:', err);
      setError(err.response?.data?.message || 'Không thể tạo lại liên kết thanh toán.');
    } finally {
      setLoading(false);
    }
  };

  // Timer countdown interval
  useEffect(() => {
    if (isSuccess || isCancelled || isRefunded || isReview || timeLeft <= 0) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isSuccess, isCancelled, isRefunded, isReview, timeLeft]);

  // Cancel registration
  const handleCancel = async () => {
    if (!registration || !window.confirm('Bạn có chắc chắn muốn hủy đơn hàng này không?')) return;
    try {
      setLoading(true);
      await registrationService.cancelRegistration(registration.eventId, registration.id);
      setIsCancelled(true);
      sessionStorage.removeItem('pendingRegistrationId');
    } catch (err) {
      console.error('Cancel order error:', err);
      alert('Không thể hủy đơn hàng. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-600 rounded-full animate-spin mb-4"></div>
        <h3 className="text-base font-extrabold text-slate-800 dark:text-slate-200">
          Đang khởi tạo cổng thanh toán PayOS...
        </h3>
        <p className="text-xs text-slate-400 mt-1">Vui lòng chờ trong giây lát</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-3xl flex items-center justify-center mb-4 shadow-sm">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">Không thể tải thanh toán</h2>
        <p className="text-slate-500 text-xs max-w-sm mb-6">{error}</p>
        <div className="flex gap-3">
          <Link
            to="/attendee/tickets"
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
          >
            Về Vé của tôi
          </Link>
          <Link
            to="/events"
            className="px-5 py-2.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition"
          >
            Khám phá sự kiện khác
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fafafc] dark:bg-slate-950 font-sans text-slate-800 dark:text-slate-100 flex flex-col justify-between">
      {/* Top Header */}
      <header className="border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(-1)}
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition text-slate-500"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              <span className="p-2 bg-indigo-50 dark:bg-indigo-950/60 rounded-xl text-indigo-600 dark:text-indigo-400">
                <ShieldCheck className="w-5 h-5" />
              </span>
              <div>
                <h1 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
                  Thanh toán đơn hàng
                </h1>
                <p className="text-[10px] text-slate-400 font-medium">Bảo chứng bởi VietQR & Cổng PayOS</p>
              </div>
            </div>
          </div>

          {!isSuccess && !isCancelled && !isRefunded && !isReview && (
            <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900/60 px-3.5 py-1.5 rounded-xl">
              <Clock className="w-4 h-4 text-amber-600 animate-spin" />
              <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                Giữ chỗ: <span className="font-mono font-black">{formatTimer(timeLeft)}</span>
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-6xl mx-auto px-6 py-8 flex-1 w-full">
        {/* SUCCESS VIEW */}
        {isSuccess ? (
          <Motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-xl mx-auto bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-100 dark:border-slate-800 text-center space-y-6"
          >
            <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-3xl flex items-center justify-center mx-auto shadow-lg shadow-emerald-100/50">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">Thanh toán thành công!</h2>
              <p className="text-slate-500 text-xs">Vé điện tử của bạn đã được kích hoạt sẵn sàng check-in.</p>
            </div>

            {registration && (
              <div className="bg-slate-50 dark:bg-slate-800/60 p-5 rounded-2xl border border-slate-100 dark:border-slate-800 text-left space-y-3 text-xs">
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px] block">Sự kiện</span>
                  <p className="font-extrabold text-slate-900 dark:text-white text-sm">{registration.eventTitle}</p>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-700">
                  <span className="text-slate-400">Tổng tiền đã thanh toán:</span>
                  <span className="font-mono font-black text-emerald-600 text-sm">
                    {formatCurrency(registration.finalAmount)}
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 pt-2">
              <Link
                to="/attendee/tickets"
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-2xl transition shadow-lg shadow-indigo-100 flex items-center justify-center gap-2"
              >
                <Ticket className="w-4 h-4" />
                Xem vé và mã QR trong mục Vé của tôi
                <ArrowRight className="w-4 h-4" />
              </Link>
              {registration?.eventId && (
                <Link
                  to={eventPath({ id: registration.eventId, slug: registration.eventSlug })}
                  className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-2xl transition text-center"
                >
                  Quay lại trang sự kiện
                </Link>
              )}
            </div>
          </Motion.div>
        ) : isCancelled ? (
          /* CANCELLED VIEW */
          <Motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-md mx-auto bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-xl border border-slate-100 dark:border-slate-800 text-center space-y-5"
          >
            <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-3xl flex items-center justify-center mx-auto">
              <XCircle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white">Đơn hàng đã hủy</h2>
            <p className="text-slate-500 text-xs leading-relaxed">
              Phiên thanh toán đã kết thúc hoặc liên kết không còn hiệu lực. Vé giữ chỗ đã được giải phóng. Bạn có thể chọn lại vé để đăng ký mới.
            </p>
            <Link
              to="/events"
              className="w-full py-3.5 bg-indigo-600 text-white font-black text-xs rounded-2xl block shadow-sm"
            >
              Khám phá sự kiện khác
            </Link>
          </Motion.div>
        ) : isRefunded ? (
          /* REFUNDED VIEW */
          <Motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-md mx-auto bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-xl border border-slate-100 dark:border-slate-800 text-center space-y-5"
          >
            <div className="w-16 h-16 bg-purple-100 dark:bg-purple-950/60 text-purple-600 rounded-3xl flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-black text-slate-900 dark:text-white">Đơn hàng đã được hoàn tiền</h2>
              <p className="text-slate-500 text-xs leading-relaxed max-w-sm mx-auto">
                Khoản thanh toán cho đơn hàng này đã được xử lý hoàn tiền về tài khoản ngân hàng gốc của bạn.
              </p>
            </div>
            {registration && (
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-100 text-xs space-y-1.5 text-left">
                <div className="flex justify-between">
                  <span className="text-slate-400">Sự kiện:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[200px]">{registration.eventTitle}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Số tiền hoàn:</span>
                  <span className="font-mono font-black text-purple-600">{formatCurrency(registration.finalAmount)}</span>
                </div>
              </div>
            )}
            <div className="flex flex-col gap-2.5 pt-1">
              <Link
                to="/attendee/tickets"
                className="w-full py-3.5 bg-indigo-600 text-white font-black text-xs rounded-2xl block shadow-sm"
              >
                Về danh sách vé của tôi
              </Link>
            </div>
          </Motion.div>
        ) : isReview ? (
          /* REVIEW / AMOUNT_MISMATCH VIEW */
          <Motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-md mx-auto bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-xl border border-slate-100 dark:border-slate-800 text-center space-y-5"
          >
            <div className="w-16 h-16 bg-amber-100 dark:bg-amber-950/60 text-amber-600 rounded-3xl flex items-center justify-center mx-auto shadow-sm">
              <Clock className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-black text-slate-900 dark:text-white">Giao dịch đang được đối soát</h2>
              <p className="text-slate-500 text-xs leading-relaxed max-w-sm mx-auto">
                {reviewMessage || 'Giao dịch của bạn đang được bộ phận tài chính kiểm tra đối soát thủ công.'}
              </p>
              <p className="text-[11px] text-slate-400">
                Vui lòng liên hệ bộ phận hỗ trợ kèm mã đơn đăng ký #{String(registration?.id).substring(0, 8).toUpperCase()} để được trợ giúp.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              <Link
                to="/support"
                className="w-full py-3.5 bg-indigo-600 text-white font-black text-xs rounded-2xl block shadow-sm"
              >
                Liên hệ hỗ trợ
              </Link>
              <Link
                to="/attendee/tickets"
                className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-2xl block transition"
              >
                Về danh sách vé của tôi
              </Link>
            </div>
          </Motion.div>
        ) : (
          /* 2-COLUMN CHECKOUT LAYOUT */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT COLUMN: ORDER & EVENT DETAILS (5 COLS) */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border border-slate-200/80 dark:border-slate-800 space-y-5">
                {/* Event Banner & Info */}
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-1 rounded-lg">
                    {registration?.eventCategory || 'SỰ KIỆN'}
                  </span>
                  <h2 className="text-lg font-black text-slate-900 dark:text-white mt-2 leading-snug">
                    {registration?.eventTitle || 'Sự kiện'}
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5 font-medium">
                    <Calendar className="w-3.5 h-3.5" />
                    {formatDate(registration?.eventStartDate)}
                  </p>
                  {registration?.eventVenue && (
                    <p className="text-xs text-slate-400 mt-0.5 font-medium">
                      Địa điểm: {registration.eventVenue}
                    </p>
                  )}
                </div>

                {/* Ticket Items List */}
                <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    Chi tiết vé đặt
                  </span>
                  {registration?.tickets?.map((t, idx) => (
                    <div
                      key={t.id || idx}
                      className="flex justify-between items-center p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="p-1.5 bg-indigo-100/70 text-indigo-700 rounded-lg">
                          <Ticket className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{t.ticketTypeName || 'Vé thường'}</p>
                          <p className="text-[10px] text-slate-400 font-mono">#{t.ticketCode}</p>
                        </div>
                      </div>
                      <span className="font-black text-slate-800 dark:text-slate-200 font-mono">
                        {formatCurrency(t.ticketPrice)}
                      </span>
                    </div>
                  ))}
                  {registration?.notes && (
                    <p className="text-[11px] text-slate-400 italic bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl border border-dashed border-slate-200">
                      Ghi chú: {registration.notes}
                    </p>
                  )}
                </div>

                {/* Amount Summary */}
                <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-500">
                    <span>Mã đơn đăng ký:</span>
                    <span className="font-mono font-bold text-indigo-600">
                      #{String(registration?.id).substring(0, 8).toUpperCase()}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-700">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">Tổng thanh toán:</span>
                    <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                      {formatCurrency(registration?.finalAmount)}
                    </span>
                  </div>
                </div>

                {/* Cancel Button */}
                <div className="pt-2">
                  <button
                    onClick={handleCancel}
                    className="w-full py-2.5 bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded-xl font-bold text-xs transition"
                  >
                    Hủy đơn hàng này
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: PAYOS VIETQR & TRANSFER HUB (7 COLS) */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-sm border border-slate-200/80 dark:border-slate-800 space-y-6">
                
                {/* CASE A: LINK EXPIRED (timeLeft === 0) */}
                {timeLeft === 0 ? (
                  <div className="py-8 text-center space-y-4">
                    <div className="w-16 h-16 bg-rose-100 dark:bg-rose-950/60 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
                      <Clock className="w-8 h-8" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-xl font-black text-slate-900 dark:text-white">
                        Phiên thanh toán đã hết hạn
                      </h3>
                      <p className="text-slate-500 text-xs max-w-sm mx-auto leading-relaxed">
                        Thời gian giữ chỗ thanh toán 30 phút đã kết thúc. Vui lòng bấm làm mới để hệ thống sinh mã VietQR mới tiếp tục giữ chỗ vé.
                      </p>
                    </div>
                    <button
                      onClick={handleRefreshPaymentLink}
                      className="px-6 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-xs font-black transition shadow-lg shadow-indigo-100 flex items-center justify-center gap-2 mx-auto"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Tạo lại mã thanh toán mới
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="text-center space-y-1">
                      <h2 className="text-xl font-black text-slate-900 dark:text-white">
                        Quét mã VietQR để thanh toán
                      </h2>
                      <p className="text-xs text-slate-400">
                        Mở ứng dụng Ngân hàng bất kỳ để quét mã và hoàn tất chuyển khoản
                      </p>
                    </div>

                    {/* Pre-V11 Link Warning (If qrCode & bank info missing from old database row) */}
                    {!paymentAuth?.qrCode && !paymentAuth?.accountNumber && paymentAuth?.paymentUrl && (
                      <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/40 rounded-2xl space-y-3 text-xs">
                        <div className="flex gap-2.5 text-amber-800 dark:text-amber-300">
                          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                          <p className="leading-relaxed">
                            Liên kết thanh toán này được tạo từ phiên trước khi nâng cấp mã VietQR trực tiếp. Bạn có thể làm mới để nhận mã VietQR tại đây hoặc mở trang gốc của PayOS.
                          </p>
                        </div>
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={handleRefreshPaymentLink}
                            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-[11px] transition flex items-center gap-1.5"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Làm mới lấy mã VietQR
                          </button>
                          <a
                            href={paymentAuth.paymentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-[11px] transition flex items-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Mở trang PayOS
                          </a>
                        </div>
                      </div>
                    )}

                    {/* QR Code Container */}
                    <div className="flex flex-col items-center justify-center p-6 bg-gradient-to-b from-slate-50 to-indigo-50/20 dark:from-slate-800/60 dark:to-indigo-950/20 rounded-3xl border border-slate-200/70 dark:border-slate-800">
                      <div className="p-4 bg-white rounded-3xl shadow-lg shadow-indigo-100/50 border border-slate-100 flex items-center justify-center">
                        {paymentAuth?.qrCode ? (
                          <QRCodeSVG
                            value={paymentAuth.qrCode}
                            size={210}
                            title="VietQR PayOS"
                            marginSize={2}
                            className="object-contain"
                          />
                        ) : paymentAuth?.bin && paymentAuth?.accountNumber ? (
                          <img
                            src={`https://img.vietqr.io/image/${paymentAuth.bin}-${paymentAuth.accountNumber}-compact2.png?amount=${paymentAuth.amount}&addInfo=${encodeURIComponent(paymentAuth.description || '')}&accountName=${encodeURIComponent(paymentAuth.accountName || '')}`}
                            alt="Mã VietQR PayOS"
                            className="w-52 h-52 object-contain rounded-xl"
                          />
                        ) : (
                          <div className="w-52 h-52 flex flex-col items-center justify-center text-center p-4">
                            <div className="w-8 h-8 border-2 border-indigo-500/20 border-t-indigo-600 rounded-full animate-spin mb-2"></div>
                            <p className="text-xs text-slate-400 font-bold">Đang tải mã VietQR...</p>
                          </div>
                        )}
                      </div>

                      {/* Pulsing listening indicator */}
                      <div className="mt-4 flex items-center gap-2 px-3 py-1 bg-indigo-50 dark:bg-indigo-950/50 rounded-full text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                        <span>Hệ thống đang tự động lắng nghe giao dịch chuyển khoản...</span>
                      </div>
                    </div>

                    {/* Transfer Info Breakdown (1-Click Copy) */}
                    <div className="space-y-3 bg-slate-50 dark:bg-slate-800/40 p-5 rounded-2xl border border-slate-100 dark:border-slate-800 text-xs">
                      {/* Ngân hàng */}
                      <div className="flex justify-between items-center py-1">
                        <span className="text-slate-400 font-medium">Ngân hàng:</span>
                        <span className="font-extrabold text-slate-800 dark:text-slate-200">
                          {paymentAuth?.bin ? resolveBankName(paymentAuth.bin) : 'Ngân hàng thụ hưởng PayOS'}
                        </span>
                      </div>

                      {/* Số tài khoản */}
                      {paymentAuth?.accountNumber && (
                        <div className="flex justify-between items-center py-1 border-t border-slate-200/50 dark:border-slate-700">
                          <span className="text-slate-400 font-medium">Số tài khoản:</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-slate-900 dark:text-white text-sm">
                              {paymentAuth.accountNumber}
                            </span>
                            <button
                              onClick={() => handleCopy(paymentAuth.accountNumber, 'acc')}
                              className="px-2 py-0.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg text-[10px] font-bold text-indigo-600 hover:bg-slate-50 transition flex items-center gap-1"
                            >
                              {copiedField === 'acc' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                              {copiedField === 'acc' ? 'Đã sao chép' : 'Sao chép'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Chủ tài khoản */}
                      {paymentAuth?.accountName && (
                        <div className="flex justify-between items-center py-1 border-t border-slate-200/50 dark:border-slate-700">
                          <span className="text-slate-400 font-medium">Chủ tài khoản:</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200 uppercase">
                            {paymentAuth.accountName}
                          </span>
                        </div>
                      )}

                      {/* Số tiền */}
                      <div className="flex justify-between items-center py-1 border-t border-slate-200/50 dark:border-slate-700">
                        <span className="text-slate-400 font-medium">Số tiền chính xác:</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-emerald-600 text-sm">
                            {formatCurrency(paymentAuth?.amount || registration?.finalAmount)}
                          </span>
                          <button
                            onClick={() => handleCopy(paymentAuth?.amount || registration?.finalAmount, 'amt')}
                            className="px-2 py-0.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg text-[10px] font-bold text-indigo-600 hover:bg-slate-50 transition flex items-center gap-1"
                          >
                            {copiedField === 'amt' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            {copiedField === 'amt' ? 'Đã sao chép' : 'Sao chép'}
                          </button>
                        </div>
                      </div>

                      {/* Nội dung chuyển khoản */}
                      {paymentAuth?.description && (
                        <div className="flex justify-between items-center py-1 border-t border-slate-200/50 dark:border-slate-700">
                          <div>
                            <span className="text-slate-400 font-medium block">Nội dung chuyển khoản:</span>
                            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                              (Bắt buộc ghi đúng để khớp đơn)
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-indigo-600 dark:text-indigo-400 text-sm bg-indigo-50 dark:bg-indigo-950 px-2 py-0.5 rounded">
                              {paymentAuth.description}
                            </span>
                            <button
                              onClick={() => handleCopy(paymentAuth.description, 'desc')}
                              className="px-2 py-0.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg text-[10px] font-bold text-indigo-600 hover:bg-slate-50 transition flex items-center gap-1"
                            >
                              {copiedField === 'desc' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                              {copiedField === 'desc' ? 'Đã sao chép' : 'Sao chép'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Direct PayOS Link Fallback (Only as subtle secondary action) */}
                    {paymentAuth?.paymentUrl && (
                      <div className="pt-2">
                        <a
                          href={paymentAuth.paymentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-700 dark:text-slate-400 font-medium text-xs rounded-xl transition flex items-center justify-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Mở trang thanh toán dự phòng của PayOS
                        </a>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Simple Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-6 text-center text-xs text-slate-400">
        <p>© 2026 Prestige Planner. Giao dịch được bảo vệ an toàn bởi cổng thanh toán PayOS.</p>
      </footer>
    </div>
  );
};

export default CheckoutPage;
