import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Info,
  Lock,
  MapPin,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import VietQrPaymentPanel from '@/components/payment/VietQrPaymentPanel';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import {
  computeRemainingSeconds,
  formatBookingDateTime,
  formatCountdown,
  getBookingStatusMeta,
  isBookingPaymentCompleted,
  normalizeBookingPaymentKind,
} from '@/services/vendor/bookingStatus';

const POLL_INTERVAL_MS = 4000;
const SUCCESS_REDIRECT_MS = 2500;
const SERVICES_BOOKINGS_PATH = '/organizer/services?tab=my_bookings';

const formatCurrency = (val) => {
  if (val === undefined || val === null) return '0 VND';
  return `${new Intl.NumberFormat('vi-VN').format(Number(val) || 0)} VND`;
};

const BookingCheckoutPage = () => {
  const { bookingId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const kind = normalizeBookingPaymentKind(searchParams.get('kind'));
  const isShortfall = kind === 'shortfall';

  const [booking, setBooking] = useState(null);
  const [paymentAuth, setPaymentAuth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [conflictInfo, setConflictInfo] = useState(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [timeLeft, setTimeLeft] = useState(30 * 60);

  const pollTimerRef = useRef(null);
  const redirectTimerRef = useRef(null);
  const isUnmountedRef = useRef(false);
  const pollGenRef = useRef(0);

  const stopPolling = useCallback(() => {
    pollGenRef.current += 1;
    clearTimeout(pollTimerRef.current);
  }, []);

  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
      stopPolling();
      clearTimeout(redirectTimerRef.current);
    };
  }, [stopPolling]);

  const handlePaymentSuccess = useCallback(
    (latestBooking, showToast = true) => {
      stopPolling();
      if (latestBooking) {
        setBooking(latestBooking);
      }
      setConflictInfo(null);
      setIsSuccess(true);
      if (showToast) {
        toast.success(
          isShortfall
            ? 'Thanh toán phần còn thiếu thành công!'
            : 'Thanh toán tiền cọc thành công!'
        );
      }
      clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = setTimeout(() => {
        if (!isUnmountedRef.current) {
          navigate(SERVICES_BOOKINGS_PATH, { replace: true });
        }
      }, SUCCESS_REDIRECT_MS);
    },
    [isShortfall, navigate, stopPolling]
  );

  const startPolling = useCallback(
    (targetId) => {
      stopPolling();
      const gen = pollGenRef.current;

      const check = async () => {
        if (isUnmountedRef.current || gen !== pollGenRef.current) return;
        try {
          const latest = await marketplaceService.getBooking(targetId);
          if (isUnmountedRef.current || gen !== pollGenRef.current) return;

          if (latest) {
            setBooking(latest);
            if (isBookingPaymentCompleted(latest, kind)) {
              handlePaymentSuccess(latest, true);
              return;
            }
            if (!isShortfall && latest.status === 'CANCELLED') {
              stopPolling();
              setConflictInfo({
                message: 'Đơn thuê dịch vụ này đã bị hủy và không thể thanh toán.',
              });
              return;
            }
          }
        } catch (err) {
          console.error('Polling booking payment status failed:', err);
        }

        if (!isUnmountedRef.current && gen === pollGenRef.current) {
          pollTimerRef.current = setTimeout(check, POLL_INTERVAL_MS);
        }
      };

      pollTimerRef.current = setTimeout(check, POLL_INTERVAL_MS);
    },
    [handlePaymentSuccess, isShortfall, kind, stopPolling]
  );

  const requestPaymentSession = useCallback(
    async (targetId, currentBooking) => {
      try {
        const payData = isShortfall
          ? await marketplaceService.payShortfall(targetId)
          : await marketplaceService.payDeposit(targetId);

        if (isUnmountedRef.current) return;

        setPaymentAuth(payData || {});
        setConflictInfo(null);
        const remaining = computeRemainingSeconds(payData?.expiredAt);
        setTimeLeft(remaining);

        if (remaining > 0) {
          startPolling(targetId);
        }
      } catch (err) {
        if (isUnmountedRef.current) return;
        const status = err?.apiError?.status || err?.response?.status;
        if (status === 409) {
          let latest = currentBooking;
          try {
            const refreshed = await marketplaceService.getBooking(targetId);
            if (refreshed) latest = refreshed;
          } catch {
            // Keep existing booking snapshot if refresh fails
          }
          if (isUnmountedRef.current) return;
          if (latest) {
            setBooking(latest);
            if (isBookingPaymentCompleted(latest, kind)) {
              handlePaymentSuccess(latest, false);
              return;
            }
          }
          stopPolling();
          setConflictInfo({
            message:
              err?.apiError?.message ||
              err?.response?.data?.message ||
              'Đơn thuê dịch vụ hiện không ở trạng thái có thể thanh toán.',
          });
          return;
        }
        setError(
          err?.apiError?.message ||
            err?.response?.data?.message ||
            err?.message ||
            'Không thể khởi tạo phiên thanh toán.'
        );
      }
    },
    [handlePaymentSuccess, isShortfall, kind, startPolling, stopPolling]
  );

  // Initial load
  useEffect(() => {
    if (!bookingId) return undefined;

    let cancelled = false;
    const init = async () => {
      setLoading(true);
      setError('');
      setConflictInfo(null);
      setIsSuccess(false);

      let fetchedBooking = null;
      try {
        fetchedBooking = await marketplaceService.getBooking(bookingId);
        if (cancelled || isUnmountedRef.current) return;
        if (!fetchedBooking) {
          setError('Không tìm thấy thông tin đơn thuê dịch vụ.');
          setLoading(false);
          return;
        }
        setBooking(fetchedBooking);
      } catch (err) {
        if (cancelled || isUnmountedRef.current) return;
        setError(
          err?.apiError?.message ||
            err?.response?.data?.message ||
            err?.message ||
            'Không thể tải thông tin đơn thuê dịch vụ.'
        );
        setLoading(false);
        return;
      }

      if (isBookingPaymentCompleted(fetchedBooking, kind)) {
        handlePaymentSuccess(fetchedBooking, false);
        setLoading(false);
        return;
      }

      await requestPaymentSession(bookingId, fetchedBooking);
      if (!cancelled && !isUnmountedRef.current) {
        setLoading(false);
      }
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [bookingId, kind, handlePaymentSuccess, requestPaymentSession]);

  // Countdown tick
  useEffect(() => {
    if (isSuccess || conflictInfo || error || loading || timeLeft <= 0) return undefined;
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          stopPolling();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isSuccess, conflictInfo, error, loading, timeLeft, stopPolling]);

  const handleRefreshPayment = async () => {
    if (!bookingId || refreshing) return;
    setRefreshing(true);
    setError('');
    await requestPaymentSession(bookingId, booking);
    if (!isUnmountedRef.current) {
      setRefreshing(false);
    }
  };

  const statusMeta = booking ? getBookingStatusMeta(booking) : null;
  const payableAmount =
    paymentAuth?.amount ?? (isShortfall ? booking?.shortfallAmount : booking?.depositAmount) ?? 0;
  const isUrgentTimer = timeLeft > 0 && timeLeft < 300;
  const pageTitle = isShortfall
    ? 'Thanh toán phần còn thiếu'
    : 'Thanh toán đặt cọc dịch vụ';

  // A missing id is derived from the URL, not stored: no request is made and the error shows at once.
  const shownError = bookingId ? error : 'Không tìm thấy mã đơn thuê dịch vụ.';

  if (loading && bookingId) {
    return (
      <div className="min-h-[calc(100vh-5rem)] bg-[#f6f8fc] flex flex-col items-center justify-center p-6 text-center font-sans">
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
            Hệ thống đang kết nối bảo mật với PayOS để tạo mã QR dành riêng cho đơn thuê dịch vụ của bạn.
          </p>
        </div>
      </div>
    );
  }

  if (shownError) {
    return (
      <div className="min-h-[calc(100vh-5rem)] bg-[#f6f8fc] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="bg-white p-10 rounded-[32px] shadow-xl shadow-slate-200/70 border border-slate-100 max-w-md w-full flex flex-col items-center">
          <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mb-5 border border-rose-100">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-slate-900 mb-2">Không thể tải thanh toán</h2>
          <p className="text-slate-500 text-sm mb-8 leading-relaxed">{shownError}</p>
          <div className="flex flex-col sm:flex-row gap-3 w-full">
            <Link
              to={SERVICES_BOOKINGS_PATH}
              className="flex-1 py-3 px-5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-sm font-bold transition shadow-md shadow-indigo-200 text-center"
            >
              Về Gói đã thuê
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#f6f8fc] text-slate-800 font-sans pb-14">
      {/* Top Bar */}
      <div className="border-b border-slate-200/80 bg-white/90 backdrop-blur-xl sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => navigate(SERVICES_BOOKINGS_PATH)}
              className="w-10 h-10 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 hover:border-slate-300 flex items-center justify-center text-slate-600 transition shadow-2xs cursor-pointer"
              title="Quay lại Gói đã thuê"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-indigo-600 to-violet-600 rounded-xl flex items-center justify-center text-white shadow-md shadow-indigo-200">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-extrabold text-slate-900 tracking-tight leading-none">
                  {isSuccess ? 'Thanh toán thành công' : pageTitle}
                </h1>
                <p className="text-[11px] text-slate-500 font-medium flex items-center gap-1 mt-1">
                  <Lock className="w-3 h-3 text-emerald-600" />
                  Bảo chứng tự động bởi VietQR &amp; PayOS
                </p>
              </div>
            </div>
          </div>

          {!isSuccess && !conflictInfo && (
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
                  Thời gian còn lại
                </span>
                <span className="text-sm font-mono font-black tracking-tight">
                  {formatCountdown(timeLeft)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {isSuccess ? (
          <div className="max-w-2xl mx-auto bg-white rounded-[32px] p-6 sm:p-9 shadow-xl shadow-slate-200/70 border border-slate-200/80 space-y-6">
            <div className="text-center space-y-3">
              <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center mx-auto shadow-xl shadow-emerald-500/25 ring-8 ring-emerald-100/80">
                <Check className="w-10 h-10 stroke-[3]" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
                {isShortfall ? 'Đã thanh toán phần còn thiếu!' : 'Đã thanh toán tiền cọc!'}
              </h2>
              <p className="text-slate-500 text-sm max-w-md mx-auto leading-relaxed">
                Giao dịch cho đơn thuê dịch vụ <strong className="font-mono text-slate-800">{booking?.id || bookingId}</strong> đã được xác nhận. Đang chuyển về danh sách gói đã thuê...
              </p>
            </div>

            {booking && (
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200/80 space-y-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Gói dịch vụ</span>
                  <span className="font-bold text-slate-900 text-right">{booking.serviceName}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Sự kiện</span>
                  <span className="font-semibold text-slate-800 text-right">{booking.eventName}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Nhà cung cấp</span>
                  <span className="font-semibold text-slate-800 text-right">{booking.vendorName}</span>
                </div>
                <div className="flex justify-between gap-4 pt-2 border-t border-slate-200/80">
                  <span className="font-bold text-slate-900">Số tiền đã thanh toán</span>
                  <span className="font-mono font-black text-emerald-600">
                    {formatCurrency(payableAmount)}
                  </span>
                </div>
              </div>
            )}

            <div className="flex justify-center pt-1">
              <Link
                to={SERVICES_BOOKINGS_PATH}
                className="px-7 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition shadow-lg shadow-indigo-200 inline-flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Quay lại Gói đã thuê ngay
              </Link>
            </div>
          </div>
        ) : conflictInfo ? (
          <div className="max-w-lg mx-auto bg-white rounded-[32px] p-8 shadow-xl shadow-slate-200/70 border border-slate-200/80 text-center space-y-6">
            <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto border border-amber-200">
              <Info className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-black text-slate-900">Trạng thái đơn thuê dịch vụ</h2>
              <p className="text-slate-600 text-sm leading-relaxed">{conflictInfo.message}</p>
            </div>

            {booking && (
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200/80 text-sm space-y-2.5 text-left">
                <div className="flex justify-between items-center gap-3">
                  <span className="text-slate-500">Mã đơn</span>
                  <span className="font-mono font-bold text-slate-900">{booking.id}</span>
                </div>
                <div className="flex justify-between items-center gap-3">
                  <span className="text-slate-500">Gói dịch vụ</span>
                  <span className="font-bold text-slate-900 text-right">{booking.serviceName}</span>
                </div>
                {statusMeta && (
                  <div className="flex justify-between items-center gap-3 pt-2 border-t border-slate-200/70">
                    <span className="text-slate-500">Trạng thái hiện tại</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusMeta.badge}`}>
                      {statusMeta.label}
                    </span>
                  </div>
                )}
              </div>
            )}

            <Link
              to={SERVICES_BOOKINGS_PATH}
              className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl block shadow-md shadow-indigo-200 transition"
            >
              Quay lại Gói đã thuê
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT COLUMN: BOOKING SUMMARY CARD */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white rounded-[28px] shadow-lg shadow-slate-200/60 border border-slate-200/90 overflow-hidden">
                <div className="relative bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 p-6 text-white overflow-hidden">
                  <div className="absolute -right-10 -bottom-10 w-40 h-40 rounded-full bg-white/10 blur-2xl pointer-events-none" />
                  <div className="relative z-10 space-y-3">
                    <span className="inline-block px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-bold">
                      {isShortfall ? 'Thanh toán phần còn thiếu' : 'Đặt cọc giữ lịch dịch vụ'}
                    </span>
                    <h2 className="text-xl font-black leading-snug tracking-tight text-white">
                      {booking?.serviceName || 'Gói dịch vụ sự kiện'}
                    </h2>

                    <div className="space-y-2 pt-1 text-indigo-100 text-xs font-medium">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-indigo-200 shrink-0" />
                        <span>Mã đơn: {booking?.id || bookingId}</span>
                      </div>
                      {booking?.eventName && (
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-indigo-200 shrink-0" />
                          <span>
                            {booking.eventName}
                            {booking.eventDate || booking.eventStartAt
                              ? ` • ${formatBookingDateTime(booking.eventDate || booking.eventStartAt)}`
                              : ''}
                          </span>
                        </div>
                      )}
                      {booking?.eventLocation && (
                        <div className="flex items-start gap-2">
                          <MapPin className="w-4 h-4 text-indigo-200 shrink-0 mt-0.5" />
                          <span className="line-clamp-2">{booking.eventLocation}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-6 space-y-5">
                  <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70">
                    <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                        Nhà cung cấp dịch vụ
                      </span>
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {booking?.vendorName || 'Đối tác Vendor'}
                      </p>
                      {statusMeta && (
                        <span
                          className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.badge}`}
                        >
                          {statusMeta.label}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Perforated Divider */}
                  <div className="relative py-1 flex items-center">
                    <div className="w-5 h-5 rounded-full bg-[#f6f8fc] border border-slate-200/90 -ml-8 shrink-0" />
                    <div className="w-full border-t-2 border-dashed border-slate-200" />
                    <div className="w-5 h-5 rounded-full bg-[#f6f8fc] border border-slate-200/90 -mr-8 shrink-0" />
                  </div>

                  <div className="space-y-2.5 text-sm">
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Tổng giá trị hợp đồng</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {formatCurrency(booking?.quotedPrice)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Tiền cọc cam kết</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {formatCurrency(booking?.depositAmount)}
                      </span>
                    </div>
                    {isShortfall && (
                      <div className="flex justify-between items-center text-slate-600">
                        <span>Trích từ doanh thu vé</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {formatCurrency(booking?.amountFromTickets || 0)}
                        </span>
                      </div>
                    )}

                    <div className="pt-3 border-t border-slate-200/70 flex justify-between items-baseline">
                      <div>
                        <span className="text-base font-extrabold text-slate-900 block">
                          Cần thanh toán
                        </span>
                        <span className="text-[11px] text-slate-400 font-medium">
                          {isShortfall ? 'Phần còn thiếu sau quyết toán' : 'Ký quỹ bảo chứng qua Sàn'}
                        </span>
                      </div>
                      <span className="text-2xl font-black text-indigo-600 font-mono tracking-tight">
                        {formatCurrency(payableAmount)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: SHARED VIETQR & BANK TRANSFER PANEL */}
            <div className="lg:col-span-8 space-y-4">
              <VietQrPaymentPanel
                paymentAuth={paymentAuth}
                fallbackAmount={payableAmount}
                isExpired={timeLeft === 0}
                onRefresh={handleRefreshPayment}
                isRefreshing={refreshing}
                refreshLabel="Tạo lại mã thanh toán"
                allowPaymentUrlFallback={true}
              />

              {timeLeft > 0 && (
                <div className="flex items-center justify-center gap-2 text-xs text-slate-500 font-medium py-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  <span>Hệ thống đang tự động kiểm tra trạng thái thanh toán sau khi bạn chuyển khoản...</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default BookingCheckoutPage;
