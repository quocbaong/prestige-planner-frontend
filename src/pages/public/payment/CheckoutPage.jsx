import React, { useState, useEffect, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { motion as Motion } from 'framer-motion';
import {
  CheckCircle2,
  Copy,
  Check,
  Clock,
  AlertCircle,
  ShieldCheck,
  Ticket,
  ArrowLeft,
  ArrowRight,
  Building2,
  CreditCard,
  RefreshCw,
  XCircle,
  Calendar,
  MapPin,
  Mail,
  Phone,
  Sparkles,
  UserCheck,
  FileText,
  Info,
  Lock,
  QrCode
} from 'lucide-react';
import { registrationService } from '@/services/attendee/registrationService';
import { useAuth } from '@/stores/useAuth';
import { eventPath } from '@/lib/eventPath';

// Common Vietnamese NAPAS Bank BIN mapping for clear UX display & official BankHub logos
const BANK_BIN_MAP = {
  '970422': { code: 'MB', shortName: 'MBBank', fullName: 'Ngân hàng TMCP Quân đội (MB)' },
  '970436': { code: 'VCB', shortName: 'Vietcombank', fullName: 'Ngân hàng TMCP Ngoại thương Việt Nam' },
  '970407': { code: 'TCB', shortName: 'Techcombank', fullName: 'Ngân hàng TMCP Kỹ thương Việt Nam' },
  '970418': { code: 'BIDV', shortName: 'BIDV', fullName: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam' },
  '970415': { code: 'ICB', shortName: 'VietinBank', fullName: 'Ngân hàng TMCP Công thương Việt Nam' },
  '970405': { code: 'VBA', shortName: 'Agribank', fullName: 'Ngân hàng NN & PTNT Việt Nam' },
  '970432': { code: 'VPB', shortName: 'VPBank', fullName: 'Ngân hàng TMCP Việt Nam Thịnh Vượng' },
  '970416': { code: 'ACB', shortName: 'ACB', fullName: 'Ngân hàng TMCP Á Châu' },
  '970423': { code: 'TPB', shortName: 'TPBank', fullName: 'Ngân hàng TMCP Tiên Phong' },
  '970403': { code: 'STB', shortName: 'Sacombank', fullName: 'Ngân hàng TMCP Sài Gòn Thương Tín' },
  '970437': { code: 'HDB', shortName: 'HDBank', fullName: 'Ngân hàng TMCP Phát triển TP.HCM' },
  '970441': { code: 'VIB', shortName: 'VIB', fullName: 'Ngân hàng TMCP Quốc tế Việt Nam' },
  '970443': { code: 'SHB', shortName: 'SHB', fullName: 'Ngân hàng TMCP Sài Gòn - Hà Nội' },
  '970426': { code: 'MSB', shortName: 'MSB', fullName: 'Ngân hàng TMCP Hàng Hải Việt Nam' },
  '970448': { code: 'OCB', shortName: 'OCB', fullName: 'Ngân hàng TMCP Phương Đông' }
};

const resolveBankInfo = (bin) => {
  if (!bin) {
    return {
      code: '',
      shortName: 'Ngân hàng thụ hưởng',
      fullName: 'Hệ thống chuyển khoản nhanh Napas 247'
    };
  }
  return (
    BANK_BIN_MAP[String(bin).trim()] || {
      code: '',
      shortName: `Ngân hàng (BIN: ${bin})`,
      fullName: 'Chuyển khoản nhanh VietQR Napas 247'
    }
  );
};

const formatExactNumber = (val) => {
  if (val === undefined || val === null) return '0';
  return new Intl.NumberFormat('en-US').format(val);
};

const formatCurrency = (val) => {
  if (val === undefined || val === null) return '0 VND';
  return `${new Intl.NumberFormat('vi-VN').format(val)} VND`;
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

const formatTime = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit'
  });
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
  const [isSuccess, setIsSuccess] = useState(false);
  const [isCancelled, setIsCancelled] = useState(false);
  const [isRefunded, setIsRefunded] = useState(false);
  const [isReview, setIsReview] = useState(false);
  const [reviewMessage, setReviewMessage] = useState('');
  const [copiedField, setCopiedField] = useState(null);

  // Timer countdown: 30 minutes from creation
  const [timeLeft, setTimeLeft] = useState(30 * 60);

  const pollTimerRef = useRef(null);
  const isUnmountedRef = useRef(false);
  const pollGenRef = useRef(0);

  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
      pollGenRef.current += 1;
      clearTimeout(pollTimerRef.current);
    };
  }, []);

  // Polling loop to detect when Webhook or PayOS inspection confirms payment
  const startPolling = useCallback(
    async (targetId) => {
      clearTimeout(pollTimerRef.current);
      const gen = ++pollGenRef.current;
      let tick = 0;

      const check = async () => {
        if (isUnmountedRef.current || gen !== pollGenRef.current) {
          return;
        }
        tick += 1;
        try {
          // Periodically inspect PayOS link status so payment settles immediately even if webhook is delayed/unreachable
          if (tick >= 2 && tick % 2 === 0) {
            try {
              const payRes = await registrationService.createPaymentLink(targetId);
              const payStatus = payRes?.data?.status;
              if (payStatus === 'NEEDS_REVIEW' || payStatus === 'AMOUNT_MISMATCH') {
                setReviewMessage(
                  payRes.data.message ||
                    'Giao dịch đang chờ đối soát thủ công do số tiền chuyển không khớp.'
                );
                setIsReview(true);
                sessionStorage.removeItem('pendingRegistrationId');
                return;
              }
            } catch {
              // Ignore transient inspect errors and continue checking registration detail
            }
          }

          const response = await registrationService.getMyRegistrationDetail(targetId);
          const found = response.data;

          if (found) {
            setRegistration(found);

            if (found.status === 'CONFIRMED') {
              if (ticketsReady(found)) {
                setIsSuccess(true);
                sessionStorage.removeItem('pendingRegistrationId');
                return;
              }
            }

            if (found.status === 'CANCELLED') {
              setIsCancelled(true);
              sessionStorage.removeItem('pendingRegistrationId');
              return;
            }

            if (found.status === 'REFUNDED') {
              setIsRefunded(true);
              sessionStorage.removeItem('pendingRegistrationId');
              return;
            }
          }

          // Retry polling every 2.5 seconds
          if (
            !isUnmountedRef.current &&
            gen === pollGenRef.current &&
            !isSuccess &&
            !isCancelled &&
            !isRefunded &&
            !isReview
          ) {
            pollTimerRef.current = setTimeout(check, 2500);
          }
        } catch (err) {
          console.error('Polling checkout error:', err);
          if (
            !isUnmountedRef.current &&
            gen === pollGenRef.current &&
            !isSuccess &&
            !isCancelled &&
            !isRefunded &&
            !isReview
          ) {
            pollTimerRef.current = setTimeout(check, 4000);
          }
        }
      };

      check();
    },
    [isSuccess, isCancelled, isRefunded, isReview]
  );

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
        const myRegsRes = await registrationService.getMyRegistrationDetail(registrationId);
        const found = myRegsRes.data;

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
          setReviewMessage(
            authData.message ||
              'Giao dịch đang được bộ phận tài chính đối soát do cần kiểm tra thêm. Vui lòng liên hệ hỗ trợ kèm mã đơn.'
          );
          setIsReview(true);
          setLoading(false);
          return;
        }

        if (
          authData.status === 'CANCELLED' ||
          authData.status === 'EXPIRED' ||
          authData.status === 'FAILED'
        ) {
          setIsCancelled(true);
          setLoading(false);
          return;
        }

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

  // Refresh payment link
  const handleRefreshPaymentLink = async () => {
    if (!registration?.id) return;
    try {
      setLoading(true);
      setError('');
      const payRes = await registrationService.createPaymentLink(registration.id);
      const authData = payRes.data || {};
      setPaymentAuth(authData);

      if (authData.status === 'NEEDS_REVIEW' || authData.status === 'AMOUNT_MISMATCH') {
        setReviewMessage(
          authData.message ||
            'Giao dịch đang được bộ phận tài chính đối soát do cần kiểm tra thêm. Vui lòng liên hệ hỗ trợ kèm mã đơn.'
        );
        setIsReview(true);
        setLoading(false);
        return;
      }

      if (
        authData.status === 'CANCELLED' ||
        authData.status === 'EXPIRED' ||
        authData.status === 'FAILED'
      ) {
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

  // Copy helper
  const handleCopy = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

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
      toast.error('Không thể hủy đơn hàng. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const bankInfo = resolveBankInfo(paymentAuth?.bin);
  const orderCodeDisplay =
    registration?.orderNumber ||
    (registration?.id ? `#${String(registration.id).substring(0, 8).toUpperCase()}` : '--');
  const isUrgentTimer = timeLeft > 0 && timeLeft < 300;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f6f8fc] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="bg-white p-10 rounded-[32px] shadow-xl shadow-indigo-950/5 border border-slate-100 max-w-md w-full flex flex-col items-center">
          <div className="relative w-16 h-16 mb-6">
            <div className="absolute inset-0 rounded-full border-4 border-indigo-100"></div>
            <div className="absolute inset-0 rounded-full border-4 border-indigo-600 border-t-transparent animate-spin"></div>
            <div className="absolute inset-0 flex items-center justify-center text-indigo-600">
              <QrCode className="w-6 h-6" />
            </div>
          </div>
          <h3 className="text-lg font-extrabold text-slate-900">
            Đang khởi tạo cổng thanh toán VietQR...
          </h3>
          <p className="text-sm text-slate-500 mt-2 leading-relaxed">
            Hệ thống đang kết nối bảo mật với PayOS để tạo mã QR dành riêng cho đơn hàng của bạn.
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#f6f8fc] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="bg-white p-10 rounded-[32px] shadow-xl shadow-slate-200/70 border border-slate-100 max-w-md w-full flex flex-col items-center">
          <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mb-5 border border-rose-100">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-slate-900 mb-2">Không thể tải thanh toán</h2>
          <p className="text-slate-500 text-sm mb-8 leading-relaxed">{error}</p>
          <div className="flex flex-col sm:flex-row gap-3 w-full">
            <Link
              to="/attendee/tickets"
              className="flex-1 py-3 px-5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-sm font-bold transition shadow-md shadow-indigo-200 text-center"
            >
              Về Vé của tôi
            </Link>
            <Link
              to="/events"
              className="flex-1 py-3 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-sm font-bold transition text-center"
            >
              Khám phá sự kiện
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f8fc] text-slate-800 font-sans flex flex-col justify-between relative overflow-x-hidden selection:bg-indigo-100 selection:text-indigo-900">
      {/* Subtle Ambient Light Background Glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-96 bg-gradient-to-b from-indigo-100/60 via-violet-50/30 to-transparent -z-10" />
      <div className="pointer-events-none fixed -top-32 -right-32 w-96 h-96 rounded-full bg-indigo-200/30 blur-3xl -z-10" />
      <div className="pointer-events-none fixed top-40 -left-32 w-80 h-80 rounded-full bg-blue-200/25 blur-3xl -z-10" />

      {/* Top Navigation & Progress Header */}
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-xl sticky top-0 z-40 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between gap-4">
          {/* Left: Back & Brand Title */}
          <div className="flex items-center gap-3.5">
            <button
              onClick={() => navigate(-1)}
              className="w-10 h-10 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 hover:border-slate-300 flex items-center justify-center text-slate-600 transition shadow-2xs"
              title="Quay lại"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-indigo-600 to-violet-600 rounded-xl flex items-center justify-center text-white shadow-md shadow-indigo-200">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-indigo-600">
                    {isSuccess ? 'Bước 4 / 4' : 'Bước 3 / 4'}
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="text-[11px] font-bold text-slate-400">
                    {isSuccess ? 'Hoàn tất & Nhận vé' : 'Thanh toán đơn hàng'}
                  </span>
                </div>
                <h1 className="text-base font-extrabold text-slate-900 tracking-tight leading-none">
                  {isSuccess ? 'Thanh toán thành công' : 'Thanh toán đơn hàng'}
                </h1>
                <p className="text-[11px] text-slate-500 font-medium flex items-center gap-1 mt-1">
                  <Lock className="w-3 h-3 text-emerald-600" />
                  Bảo chứng tự động bởi VietQR & PayOS
                </p>
              </div>
            </div>
          </div>

          {/* Center: Checkout Stepper (Hidden on small mobile) */}
          <div className="hidden lg:flex items-center gap-2 text-xs font-bold">
            {/* Step 1 */}
            <div className="flex items-center gap-1.5 text-emerald-600 bg-emerald-50 px-2.5 py-1.5 rounded-full border border-emerald-200/60">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>1. Chọn vé</span>
            </div>
            <div className="w-3.5 h-px bg-slate-300" />

            {/* Step 2 */}
            <div className="flex items-center gap-1.5 text-emerald-600 bg-emerald-50 px-2.5 py-1.5 rounded-full border border-emerald-200/60">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>2. Tóm tắt & Phân bổ</span>
            </div>
            <div className="w-3.5 h-px bg-slate-300" />

            {/* Step 3 */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border ${
                isSuccess
                  ? 'text-emerald-600 bg-emerald-50 border-emerald-200/60'
                  : 'text-indigo-700 bg-indigo-50 border-indigo-200 shadow-2xs font-black'
              }`}
            >
              {isSuccess ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] flex items-center justify-center font-black">
                  3
                </span>
              )}
              <span>3. Thanh toán QR</span>
            </div>
            <div className="w-3.5 h-px bg-slate-300" />

            {/* Step 4 */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border ${
                isSuccess
                  ? 'text-indigo-700 bg-indigo-50 border-indigo-200 shadow-2xs font-black'
                  : 'text-slate-400 bg-slate-100/80 border-slate-200/60'
              }`}
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>4. Nhận vé điện tử</span>
            </div>
          </div>

          {/* Right: Countdown Timer */}
          {!isSuccess && !isCancelled && !isRefunded && !isReview && (
            <div
              className={`flex items-center gap-2.5 px-4 py-2 rounded-2xl border transition ${
                isUrgentTimer
                  ? 'bg-rose-50 border-rose-200 text-rose-700 animate-pulse'
                  : 'bg-amber-50/90 border-amber-200/80 text-amber-800'
              }`}
            >
              <Clock
                className={`w-4 h-4 ${isUrgentTimer ? 'text-rose-600' : 'text-amber-600'}`}
              />
              <div className="text-left">
                <span className="text-[10px] uppercase tracking-wider font-bold block opacity-75 leading-none">
                  Giữ chỗ còn lại
                </span>
                <span className="text-sm font-mono font-black tracking-tight">
                  {formatTimer(timeLeft)}
                </span>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 lg:py-10 flex-1 w-full">
        {/* SUCCESS VIEW */}
        {isSuccess ? (
          <Motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-2xl mx-auto bg-white rounded-[32px] p-6 sm:p-9 shadow-xl shadow-slate-200/70 border border-slate-200/80 space-y-6"
          >
            {/* Success Header */}
            <div className="text-center space-y-3">
              <Motion.div
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', damping: 15, stiffness: 300 }}
                className="w-20 h-20 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center mx-auto shadow-xl shadow-emerald-500/25 ring-8 ring-emerald-100/80"
              >
                <Check className="w-10 h-10 stroke-[3]" />
              </Motion.div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
                Thanh toán thành công!
              </h2>
              <p className="text-slate-500 text-sm max-w-md mx-auto leading-relaxed">
                Vé điện tử và mã QR check-in của bạn đã được kích hoạt thành công. Chúc bạn có trải nghiệm tuyệt vời tại sự kiện!
              </p>
            </div>

            {registration && (
              <div className="bg-slate-50 p-5 sm:p-6 rounded-none border border-slate-200/80 space-y-5 text-left">
                {/* Event Information */}
                <div className="space-y-2">
                  <span className="text-slate-400 font-bold uppercase text-[13px] tracking-wider block">
                    Thông tin sự kiện
                  </span>
                  <h3 className="font-black text-slate-900 text-lg sm:text-xl">
                    {registration.eventTitle}
                  </h3>
                  <div className="flex flex-col gap-2.5 text-[13px] text-slate-600 pt-1">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span className="font-semibold text-slate-800">
                        {formatDate(registration.eventStartDate)}
                        {formatTime(registration.eventStartDate)
                          ? ` • ${formatTime(registration.eventStartDate)}`
                          : ''}
                      </span>
                    </div>
                    {registration.eventVenue && (
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                        <span className="font-semibold text-slate-800">
                          {registration.eventVenue}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Attendee / Receiver Information */}
                <div className="pt-4 border-t border-slate-200/80 space-y-2">
                  <span className="text-slate-400 font-bold uppercase text-[13px] tracking-wider block">
                    Người nhận vé điện tử
                  </span>
                  <h4 className="font-black text-slate-900 text-base sm:text-lg">
                    {registration.attendeeName || user?.fullName || 'Khách tham dự'}
                  </h4>
                  <div className="flex flex-col gap-2.5 text-[13px] text-slate-600 pt-1">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span className="font-semibold text-slate-800">
                        {registration.attendeeEmail || user?.email}
                      </span>
                    </div>
                    {(registration.attendeePhone || user?.phone) && (
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span className="font-semibold text-slate-800">
                          {registration.attendeePhone || user?.phone}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Payment & Order Summary */}
                <div className="pt-4 border-t border-slate-200/80 space-y-3 text-[13px]">
                  <span className="text-slate-400 font-bold uppercase text-[13px] tracking-wider block">
                    Chi tiết thanh toán
                  </span>

                  <div className="divide-y divide-slate-200/70 border-y border-slate-200/70">
                    <div className="py-2.5 flex items-center justify-between gap-4">
                      <span className="text-slate-500 font-medium">Mã đơn hàng</span>
                      <span className="font-mono font-black text-slate-900 text-base tracking-wide">
                        {orderCodeDisplay}
                      </span>
                    </div>

                    <div className="py-2.5 flex items-center justify-between gap-4">
                      <span className="text-slate-500 font-medium">Phương thức</span>
                      <span className="font-bold text-slate-900">
                        Chuyển khoản VietQR (PayOS)
                      </span>
                    </div>

                    <div className="py-2.5 flex items-center justify-between gap-4">
                      <span className="text-slate-500 font-medium">Trạng thái thanh toán</span>
                      <span className="font-bold text-emerald-600 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        Đã thanh toán thành công
                      </span>
                    </div>

                    {registration.confirmedAt && (
                      <div className="py-2.5 flex items-center justify-between gap-4">
                        <span className="text-slate-500 font-medium">Thời gian xác nhận</span>
                        <span className="font-semibold text-slate-800">
                          {new Date(registration.confirmedAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                    )}

                    <div className="py-3 flex items-center justify-between gap-4 bg-emerald-50/40 px-2 -mx-2">
                      <span className="font-bold text-slate-900 text-sm">Tổng tiền đã thanh toán</span>
                      <span className="font-mono font-black text-emerald-600 text-base sm:text-lg">
                        {formatCurrency(registration.finalAmount)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Email Notice */}
                <div className="pt-3.5 border-t border-slate-200/70 flex items-center gap-2.5 text-[13px] text-slate-500">
                  <Info className="w-4 h-4 text-indigo-600 shrink-0" />
                  <p className="leading-snug">
                    Thông tin vé điện tử và mã QR đã được gửi về email của bạn. Bạn có thể xuất trình mã QR trên điện thoại hoặc bản in khi tham gia sự kiện.
                  </p>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-row gap-3 pt-2">
              <Link
                to="/attendee/tickets"
                className="flex-1 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition shadow-lg shadow-indigo-200 flex items-center justify-center text-center"
              >
                Xem thông tin vé
              </Link>
              {registration?.eventId && (
                <Link
                  to={eventPath({ id: registration.eventId, slug: registration.eventSlug })}
                  className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-2xl transition text-center flex items-center justify-center"
                >
                  Quay lại trang sự kiện
                </Link>
              )}
            </div>
          </Motion.div>
        ) : isCancelled ? (
          /* CANCELLED VIEW */
          <Motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-md mx-auto bg-white rounded-[32px] p-8 sm:p-10 shadow-xl shadow-slate-200/70 border border-slate-200/80 text-center space-y-6"
          >
            <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto border border-rose-100">
              <XCircle className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-black text-slate-900">Đơn hàng đã hủy</h2>
              <p className="text-slate-500 text-sm leading-relaxed">
                Phiên thanh toán đã kết thúc hoặc đơn hàng đã được hủy theo yêu cầu. Vé giữ chỗ đã được hoàn lại vào hệ thống.
              </p>
            </div>
            <div className="flex flex-col gap-3 pt-2">
              {registration?.eventId && (
                <Link
                  to={eventPath({ id: registration.eventId, slug: registration.eventSlug })}
                  className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl block shadow-md shadow-indigo-200 transition"
                >
                  Đặt lại vé sự kiện này
                </Link>
              )}
              <Link
                to="/events"
                className="w-full py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-2xl block transition"
              >
                Khám phá sự kiện khác
              </Link>
            </div>
          </Motion.div>
        ) : isRefunded ? (
          /* REFUNDED VIEW */
          <Motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-md mx-auto bg-white rounded-[32px] p-8 sm:p-10 shadow-xl shadow-slate-200/70 border border-slate-200/80 text-center space-y-6"
          >
            <div className="w-16 h-16 bg-purple-50 text-purple-600 rounded-2xl flex items-center justify-center mx-auto border border-purple-100">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-black text-slate-900">Đơn hàng đã hoàn tiền</h2>
              <p className="text-slate-500 text-sm leading-relaxed">
                Khoản thanh toán của đơn hàng này đã được xử lý hoàn tiền về tài khoản ngân hàng gốc của bạn.
              </p>
            </div>
            {registration && (
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200/80 text-sm space-y-2.5 text-left">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Sự kiện:</span>
                  <span className="font-bold text-slate-900 text-right">
                    {registration.eventTitle}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200/70">
                  <span className="text-slate-500">Số tiền hoàn:</span>
                  <span className="font-mono font-black text-purple-600">
                    {formatCurrency(registration.finalAmount)}
                  </span>
                </div>
              </div>
            )}
            <Link
              to="/attendee/tickets"
              className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl block shadow-md shadow-indigo-200 transition"
            >
              Về danh sách vé của tôi
            </Link>
          </Motion.div>
        ) : isReview ? (
          /* REVIEW / AMOUNT_MISMATCH VIEW */
          <Motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-md mx-auto bg-white rounded-[32px] p-8 sm:p-10 shadow-xl shadow-slate-200/70 border border-slate-200/80 text-center space-y-6"
          >
            <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto border border-amber-200">
              <Clock className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-black text-slate-900">Giao dịch đang được đối soát</h2>
              <p className="text-slate-600 text-sm leading-relaxed">
                {reviewMessage ||
                  'Giao dịch của bạn đang được bộ phận tài chính kiểm tra đối soát thủ công.'}
              </p>
              <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                Mã đơn đăng ký: <strong className="font-mono text-indigo-600">{orderCodeDisplay}</strong>
              </p>
            </div>
            <div className="flex flex-col gap-3">
              <Link
                to="/support"
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl block shadow-md shadow-indigo-200 transition"
              >
                Liên hệ bộ phận hỗ trợ
              </Link>
              <Link
                to="/attendee/tickets"
                className="w-full py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-2xl block transition"
              >
                Về danh sách vé của tôi
              </Link>
            </div>
          </Motion.div>
        ) : (
          /* 2-COLUMN PREMIUM LIGHT CHECKOUT LAYOUT */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT COLUMN: EVENT & ORDER RECEIPT CARD (4 COLS) */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white rounded-[28px] shadow-lg shadow-slate-200/60 border border-slate-200/90 overflow-hidden">
                {/* Event Banner / Header */}
                <div className="relative bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 p-6 text-white overflow-hidden">
                  {registration?.eventBannerUrl && (
                    <img
                      src={registration.eventBannerUrl}
                      alt={registration.eventTitle}
                      className="absolute inset-0 w-full h-full object-cover opacity-25 mix-blend-overlay"
                    />
                  )}
                  <div className="absolute -right-10 -bottom-10 w-40 h-40 rounded-full bg-white/10 blur-2xl pointer-events-none" />

                  <div className="relative z-10 space-y-3">
                    <h2 className="text-xl font-black leading-snug tracking-tight text-white">
                      {registration?.eventTitle || 'Sự kiện Prestige Planner'}
                    </h2>

                    <div className="space-y-2 pt-1 text-indigo-100 text-xs font-medium">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-indigo-200 shrink-0" />
                        <span>
                          {formatDate(registration?.eventStartDate)}
                          {formatTime(registration?.eventStartDate)
                            ? ` • ${formatTime(registration.eventStartDate)}`
                            : ''}
                        </span>
                      </div>
                      {registration?.eventVenue && (
                        <div className="flex items-start gap-2">
                          <MapPin className="w-4 h-4 text-indigo-200 shrink-0 mt-0.5" />
                          <span className="line-clamp-2">{registration.eventVenue}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-indigo-200 shrink-0" />
                        <span>Mã đơn hàng: {orderCodeDisplay}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Body Content */}
                <div className="p-6 space-y-6">
                  {/* Attendee Summary */}
                  {(registration?.attendeeName || user?.fullName || user?.email) && (
                    <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70">
                      <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                        <UserCheck className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                          Người nhận vé điện tử
                        </span>
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {registration?.attendeeName || user?.fullName || 'Khách tham dự'}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {registration?.attendeeEmail || user?.email}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Ticket Items Breakdown */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                        Danh sách vé đặt ({registration?.tickets?.length || 0})
                      </span>
                      <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                        Đang giữ chỗ
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {registration?.tickets?.map((t, idx) => (
                        <div
                          key={t.id || idx}
                          className="flex justify-between items-center p-3.5 bg-slate-50/80 hover:bg-slate-50 rounded-2xl border border-slate-200/80 transition"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-white text-indigo-600 rounded-xl border border-slate-200/80 flex items-center justify-center shadow-2xs shrink-0">
                              <Ticket className="w-5 h-5" />
                            </div>
                            <div>
                              <p className="font-bold text-slate-900 text-sm">
                                {t.ticketTypeName || 'Vé tiêu chuẩn'}
                              </p>
                              <p className="text-xs text-slate-500 font-mono">
                                Mã vé: <span className="font-semibold text-slate-700">#{t.ticketCode}</span>
                              </p>
                            </div>
                          </div>
                          <span className="font-extrabold text-slate-900 font-mono text-sm">
                            {formatCurrency(t.ticketPrice)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {registration?.notes && (
                      <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-indigo-50/60 border border-indigo-200/70 text-xs text-indigo-950">
                        <FileText className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold text-indigo-700">Thông tin chỗ ngồi / Ghi chú: </span>
                          <span className="font-semibold">{registration.notes}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Perforated Ticket Divider */}
                  <div className="relative py-1 flex items-center">
                    <div className="w-5 h-5 rounded-full bg-[#f6f8fc] border border-slate-200/90 -ml-8 shrink-0" />
                    <div className="w-full border-t-2 border-dashed border-slate-200" />
                    <div className="w-5 h-5 rounded-full bg-[#f6f8fc] border border-slate-200/90 -mr-8 shrink-0" />
                  </div>

                  {/* Total Amount Summary */}
                  <div className="space-y-3">
                    {Number(registration?.discountAmount) > 0 && (
                      <>
                        <div className="flex justify-between items-center text-sm text-slate-600">
                          <span>Tạm tính</span>
                          <span className="font-mono font-semibold">
                            {formatCurrency(registration?.totalAmount)}
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-sm text-emerald-600">
                          <span>Giảm giá</span>
                          <span className="font-mono font-bold">
                            -{formatCurrency(registration?.discountAmount)}
                          </span>
                        </div>
                      </>
                    )}

                    <div className="flex justify-between items-baseline">
                      <div>
                        <span className="text-base font-extrabold text-slate-900 block">
                          Tổng thanh toán
                        </span>
                        <span className="text-[11px] text-slate-400 font-medium">
                          Đã bao gồm thuế và phí dịch vụ
                        </span>
                      </div>
                      <span className="text-2xl font-black text-indigo-600 font-mono tracking-tight">
                        {formatCurrency(registration?.finalAmount)}
                      </span>
                    </div>
                  </div>

                  {/* Subtle Cancel Order Button */}
                  <div className="pt-2">
                    <button
                      onClick={handleCancel}
                      className="w-full py-3 px-4 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-2xl font-bold text-xs transition flex items-center justify-center gap-2"
                    >
                      <XCircle className="w-4 h-4" />
                      Hủy đơn hàng và chọn lại vé
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: VIETQR & BANK TRANSFER HUB (8 COLS) */}
            <div className="lg:col-span-8 space-y-6">
              <div className="bg-white rounded-[28px] shadow-xl shadow-indigo-950/5 border border-slate-200/90 overflow-hidden">
                {/* Payment Card Top Banner */}
                <div className="px-6 sm:px-8 py-5 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-slate-50 border-b border-slate-200/80 flex items-center gap-4">
                  <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-200 shrink-0">
                    <QrCode className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-slate-900">
                      Chuyển khoản nhanh bằng mã VietQR
                    </h2>
                    <p className="text-xs text-slate-500 font-medium">
                      Mở ứng dụng Ngân hàng hoặc Ví điện tử bất kỳ để quét mã
                    </p>
                  </div>
                </div>

                <div className="p-6 sm:p-8 space-y-7">
                  {/* CASE A: LINK EXPIRED */}
                  {timeLeft === 0 ? (
                    <div className="py-10 text-center space-y-5">
                      <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto border border-rose-200/70">
                        <Clock className="w-8 h-8" />
                      </div>
                      <div className="space-y-2">
                        <h3 className="text-xl font-black text-slate-900">
                          Phiên thanh toán đã hết hạn
                        </h3>
                        <p className="text-slate-500 text-sm max-w-md mx-auto leading-relaxed">
                          Thời gian giữ mã QR thanh toán đã kết thúc. Vui lòng nhấn nút bên dưới để làm mới mã VietQR và tiếp tục thanh toán.
                        </p>
                      </div>
                      <button
                        onClick={handleRefreshPaymentLink}
                        className="px-7 py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-sm font-black transition shadow-lg shadow-indigo-200 flex items-center justify-center gap-2 mx-auto"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Tạo lại mã VietQR mới
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* QR Code + Manual Transfer Split Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-7 items-center">
                        {/* Left Sub-column: Official PayOS VietQR PRO Frame (5 Cols) */}
                        <div className="md:col-span-5 flex flex-col items-center">
                          {paymentAuth?.qrCode ? (
                            <div className="relative flex justify-center w-full max-w-[280px] aspect-square select-none">
                              <img
                                src="/images/payos/VietQRPro.jpg"
                                alt="VietQR PRO"
                                className="w-full h-full object-contain rounded-[10px]"
                                style={{ boxShadow: '0px 0px 16px 0px rgba(0, 0, 0, 0.10)' }}
                              />
                              <div className="absolute inset-0 flex items-center justify-center">
                                <div className="relative w-[65%] h-[65%] flex items-center justify-center bg-white">
                                  <QRCodeSVG
                                    value={paymentAuth.qrCode}
                                    size={256}
                                    level="H"
                                    marginSize={0}
                                    className="w-full h-full object-contain block"
                                  />
                                  <img
                                    src="/images/payos/logovietQR.png"
                                    alt="VietQR"
                                    className="absolute w-[20%] h-[20%] object-contain pointer-events-none"
                                  />
                                </div>
                              </div>
                              {bankInfo.code && (
                                <div className="absolute bottom-[1%] right-[23%] h-[10%] flex items-center">
                                  <img
                                    src={`https://img.bankhub.dev/${bankInfo.code.toUpperCase()}.png`}
                                    alt={bankInfo.shortName}
                                    className="h-full w-auto object-contain"
                                  />
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="w-full max-w-[280px] aspect-square flex flex-col items-center justify-center text-center p-6 space-y-4 rounded-[10px] border border-slate-200 bg-white">
                              <div className="w-10 h-10 border-3 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                              <p className="text-xs text-slate-500 font-medium">
                                Chưa nhận được dữ liệu QR. Nhấn bên dưới để tải lại mã.
                              </p>
                              <button
                                onClick={handleRefreshPaymentLink}
                                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs transition flex items-center gap-1.5 shadow-sm"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                Làm mới lấy mã QR
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Right Sub-column: Manual Bank Transfer Details (7 Cols) */}
                        <div className="md:col-span-7 space-y-3">
                          <div className="flex items-center justify-between px-1">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                              <CreditCard className="w-4 h-4 text-indigo-600" />
                              Thông tin chuyển khoản
                            </span>
                          </div>

                          <div className="bg-slate-50/90 rounded-none border border-slate-200/80 divide-y divide-slate-200/70 overflow-hidden">
                            {/* Row 1: Receiving Bank */}
                            <div className="p-3.5 sm:px-4 flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                {bankInfo.code ? (
                                  <img
                                    src={`https://img.bankhub.dev/rounded/${bankInfo.shortName.toLowerCase().replace(/\s/g, '_')}.png`}
                                    alt={bankInfo.shortName}
                                    className="w-9 h-9 rounded-full object-cover shrink-0 shadow-2xs bg-white"
                                  />
                                ) : (
                                  <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-indigo-600 font-black text-xs shrink-0 shadow-2xs">
                                    <Building2 className="w-4 h-4" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <span className="text-[13px] text-slate-400 font-bold uppercase tracking-wider block">
                                    Ngân hàng thụ hưởng
                                  </span>
                                  <p className="text-sm sm:text-base text-slate-900 leading-snug mt-0.5">
                                    <span className="font-bold">{bankInfo.shortName}</span>
                                    <span className="font-normal text-xs sm:text-sm text-slate-600">
                                      {' '}
                                      — {bankInfo.fullName}
                                    </span>
                                  </p>
                                </div>
                              </div>
                            </div>

                            {/* Row 2: Account Number */}
                            <div className="p-3.5 sm:px-4 flex items-center justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <span className="text-[13px] text-slate-400 font-bold uppercase tracking-wider block">
                                  Số tài khoản nhận
                                </span>
                                <p className="font-mono text-sm sm:text-base font-bold text-slate-900 tracking-wide mt-0.5 whitespace-nowrap">
                                  {paymentAuth?.accountNumber || 'Đang cập nhật'}
                                </p>
                              </div>
                              {paymentAuth?.accountNumber && (
                                <button
                                  onClick={() =>
                                    handleCopy(paymentAuth.accountNumber, 'accountNumber')
                                  }
                                  className="w-[96px] h-8 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-indigo-600 rounded-none text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 select-none"
                                >
                                  {copiedField === 'accountNumber' ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                      <span className="text-emerald-600">Đã chép</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Sao chép</span>
                                    </>
                                  )}
                                </button>
                              )}
                            </div>

                            {/* Row 3: Account Holder Name */}
                            <div className="p-3.5 sm:px-4 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <span className="text-[13px] text-slate-400 font-bold uppercase tracking-wider block">
                                  Chủ tài khoản
                                </span>
                                <p className="text-sm sm:text-base font-bold text-slate-900 uppercase tracking-wide mt-0.5 whitespace-nowrap">
                                  {paymentAuth?.accountName || 'PRESTIGE PLANNER'}
                                </p>
                              </div>
                            </div>

                            {/* Row 4: Exact Transfer Amount */}
                            <div className="p-3.5 sm:px-4 flex items-center justify-between gap-3">
                              <div>
                                <span className="text-[13px] text-slate-400 font-bold uppercase tracking-wider block">
                                  Số tiền chuyển
                                </span>
                                <p className="font-mono text-sm sm:text-base font-bold text-slate-900 tracking-tight mt-0.5 whitespace-nowrap">
                                  {formatCurrency(paymentAuth?.amount ?? registration?.finalAmount)}
                                </p>
                              </div>
                            </div>

                            {/* Row 5: Transfer Description (Memo) */}
                            {paymentAuth?.description && (
                              <div className="p-3.5 sm:px-4 flex items-center justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <span className="text-[13px] text-slate-400 font-bold uppercase tracking-wider block">
                                    Nội dung chuyển khoản
                                  </span>
                                  <p className="font-mono text-sm sm:text-base font-bold text-slate-900 tracking-tight whitespace-nowrap overflow-x-auto scrollbar-none mt-0.5 select-all">
                                    {paymentAuth.description}
                                  </p>
                                </div>
                                <button
                                  onClick={() =>
                                    handleCopy(paymentAuth.description, 'description')
                                  }
                                  className="w-[96px] h-8 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-indigo-600 rounded-none text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 select-none"
                                >
                                  {copiedField === 'description' ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                      <span className="text-emerald-600">Đã chép</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Sao chép</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Dynamic Transfer Notice */}
                      <div className="pt-2.5 flex items-center gap-2 border-t border-slate-100 text-[13px] text-slate-500">
                        <Info className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span>
                          Nhập chính xác số tiền{' '}
                          <strong className="font-bold text-slate-800">
                            {formatExactNumber(paymentAuth?.amount ?? registration?.finalAmount)}
                          </strong>
                          {paymentAuth?.description ? (
                            <>
                              , nội dung{' '}
                              <strong className="font-bold text-slate-800">
                                {paymentAuth.description}
                              </strong>
                            </>
                          ) : null}{' '}
                          khi chuyển khoản
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Clean Light Footer */}
      <footer className="border-t border-slate-200/80 bg-white/70 py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="font-semibold text-slate-600">
            © 2026 Prestige Planner — Hệ thống đặt vé sự kiện trực tuyến
          </p>
          <p className="flex items-center gap-1.5 text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Giao dịch được mã hóa và bảo vệ an toàn bởi cổng thanh toán PayOS
          </p>
        </div>
      </footer>
    </div>
  );
};

export default CheckoutPage;
