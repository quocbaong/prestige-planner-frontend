import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  RefreshCw,
  ArrowLeft,
  Calendar,
  Building2,
  ShieldCheck,
} from 'lucide-react';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import { getBookingStatusMeta } from '@/services/vendor/bookingStatus';

const POLL_INTERVAL_MS = 3000;
const MAX_POLL_ATTEMPTS = 10; // ~30s total

const DEPOSIT_PAID_STATUSES = new Set([
  'CONFIRMED',
  'IN_PROGRESS',
  'COMPLETED',
  'WORK_ACCEPTED',
  'DISPUTED',
  'REFUNDED',
]);

const formatCurrency = (val) => {
  if (val === undefined || val === null) return '0 ₫';
  return `${new Intl.NumberFormat('vi-VN').format(Number(val) || 0)} ₫`;
};

const evaluateBookingPayment = (booking) => {
  if (!booking) return { state: 'checking', kind: null };

  // Shortfall flow: booking is already WORK_ACCEPTED (with depositPaidAt set) and has a shortfallAmount
  const hasShortfall = Number(booking.shortfallAmount) > 0;
  if (booking.shortfallPaidAt) {
    return { state: 'paid', kind: 'SHORTFALL' };
  }
  if (hasShortfall) {
    return { state: 'checking', kind: 'SHORTFALL' };
  }

  // Deposit flow
  if (booking.depositPaidAt || DEPOSIT_PAID_STATUSES.has(booking.status)) {
    return { state: 'paid', kind: 'DEPOSIT' };
  }

  if (booking.status === 'CANCELLED') {
    return { state: 'cancelled', kind: 'DEPOSIT' };
  }

  return { state: 'checking', kind: 'DEPOSIT' };
};

const BookingPaymentResultPage = () => {
  const [searchParams] = useSearchParams();
  const bookingId = searchParams.get('bookingId');
  const statusParam = (searchParams.get('status') || '').toLowerCase();
  const cancelParam = (searchParams.get('cancel') || '').toLowerCase();
  const isCancelReturn =
    statusParam === 'cancel' ||
    statusParam === 'cancelled' ||
    cancelParam === 'true' ||
    cancelParam === '1';

  const [pageState, setPageState] = useState(() => {
    if (isCancelReturn) return 'cancelled';
    if (!bookingId) return 'error';
    return 'checking';
  });
  const [paymentKind, setPaymentKind] = useState(null); // 'DEPOSIT' | 'SHORTFALL' | null
  const [booking, setBooking] = useState(null);
  const [errorMessage, setErrorMessage] = useState(() =>
    !isCancelReturn && !bookingId ? 'Không tìm thấy mã đơn thuê dịch vụ.' : ''
  );
  const [pollAttempt, setPollAttempt] = useState(0);

  const pollTimerRef = useRef(null);
  const isUnmountedRef = useRef(false);

  const startPolling = useCallback(async (targetId) => {
    clearTimeout(pollTimerRef.current);
    let attempts = 0;

    const check = async () => {
      if (isUnmountedRef.current) return;
      attempts += 1;
      setPollAttempt(attempts);

      try {
        const data = await marketplaceService.getBooking(targetId);
        if (isUnmountedRef.current) return;

        if (!data) {
          setPageState('error');
          setErrorMessage('Không tìm thấy thông tin đơn thuê dịch vụ.');
          return;
        }

        setBooking(data);
        const evaluation = evaluateBookingPayment(data);
        if (evaluation.kind) {
          setPaymentKind(evaluation.kind);
        }

        if (evaluation.state === 'paid') {
          setPageState('paid');
          return;
        }
        if (evaluation.state === 'cancelled') {
          setPageState('cancelled');
          return;
        }

        if (attempts < MAX_POLL_ATTEMPTS) {
          pollTimerRef.current = setTimeout(check, POLL_INTERVAL_MS);
        } else {
          setPageState('pending');
        }
      } catch (err) {
        if (isUnmountedRef.current) return;
        const msg =
          err?.response?.data?.message ||
          err?.message ||
          'Không thể tải thông tin đơn thuê dịch vụ. Vui lòng thử lại sau.';
        setErrorMessage(msg);
        setPageState('error');
      }
    };

    check();
  }, []);

  useEffect(() => {
    isUnmountedRef.current = false;

    if (isCancelReturn) {
      if (bookingId) {
        marketplaceService
          .getBooking(bookingId)
          .then((data) => {
            if (!isUnmountedRef.current && data) {
              setBooking(data);
            }
          })
          .catch(() => {
            // Keep cancelled state even if booking details cannot be fetched
          });
      }
      return () => {
        isUnmountedRef.current = true;
        clearTimeout(pollTimerRef.current);
      };
    }

    if (!bookingId) {
      return () => {
        isUnmountedRef.current = true;
        clearTimeout(pollTimerRef.current);
      };
    }

    const initTimer = setTimeout(() => {
      startPolling(bookingId);
    }, 0);

    return () => {
      isUnmountedRef.current = true;
      clearTimeout(initTimer);
      clearTimeout(pollTimerRef.current);
    };
  }, [bookingId, isCancelReturn, startPolling]);

  const handleManualRetry = () => {
    if (!bookingId) return;
    setErrorMessage('');
    setPageState('checking');
    startPolling(bookingId);
  };

  const statusMeta = booking ? getBookingStatusMeta(booking) : null;
  const isShortfall = paymentKind === 'SHORTFALL' || Boolean(booking?.shortfallPaidAt);
  const paidAmount = isShortfall ? booking?.shortfallAmount : booking?.depositAmount;

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-slate-50/70 px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-xl">
        {/* CHECKING / POLLING */}
        {pageState === 'checking' && (
          <div className="bg-white rounded-[28px] p-8 sm:p-10 shadow-sm border border-slate-200/80 text-center space-y-6">
            <div className="relative w-20 h-20 mx-auto">
              <div className="absolute inset-0 rounded-full border-4 border-indigo-100" />
              <div className="absolute inset-0 rounded-full border-4 border-indigo-600 border-t-transparent animate-spin" />
              <div className="absolute inset-0 flex items-center justify-center text-indigo-600">
                <ShieldCheck className="w-8 h-8" />
              </div>
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl font-black text-slate-900">
                Đang xác nhận thanh toán
              </h1>
              <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                Hệ thống đang kiểm tra kết quả thanh toán từ cổng PayOS. Vui lòng giữ trang này trong giây lát...
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
              <Clock className="w-4 h-4 text-indigo-600 animate-spin" />
              <span>
                Đang kiểm tra ({pollAttempt}/{MAX_POLL_ATTEMPTS})...
              </span>
            </div>

            <div className="pt-2">
              <Link
                to="/organizer/services?tab=my_bookings"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm transition"
              >
                <ArrowLeft className="w-4 h-4" />
                Về Đơn thuê của tôi
              </Link>
            </div>
          </div>
        )}

        {/* PAID (DEPOSIT OR SHORTFALL) */}
        {pageState === 'paid' && (
          <div className="bg-white rounded-[28px] p-8 sm:p-10 shadow-sm border border-slate-200/80 space-y-6">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <h1 className="text-2xl font-black text-slate-900">
                {isShortfall ? 'Đã thanh toán phần còn thiếu' : 'Đã thanh toán cọc'}
              </h1>
              <p className="text-sm text-slate-500">
                {isShortfall
                  ? 'Khoản thanh toán phần còn thiếu cho đơn thuê dịch vụ đã được ghi nhận thành công.'
                  : 'Khoản đặt cọc cho đơn thuê dịch vụ đã được xác nhận thành công.'}
              </p>
            </div>

            {booking && (
              <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-5 space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs font-bold text-slate-500">
                    {booking.id}
                  </span>
                  {statusMeta && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusMeta.badge}`}
                    >
                      {statusMeta.label}
                    </span>
                  )}
                </div>

                <div>
                  <p className="font-extrabold text-slate-900 text-base">
                    {booking.serviceName}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 pt-1">
                  {booking.eventName && (
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span className="truncate">{booking.eventName}</span>
                    </div>
                  )}
                  {booking.vendorName && (
                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span className="truncate">{booking.vendorName}</span>
                    </div>
                  )}
                </div>

                {paidAmount != null && (
                  <div className="flex items-center justify-between pt-3 border-t border-slate-200/80 text-xs">
                    <span className="text-slate-500 font-semibold">
                      {isShortfall ? 'Số tiền còn thiếu đã thanh toán' : 'Số tiền cọc đã thanh toán'}
                    </span>
                    <span className="font-black text-emerald-600 text-sm font-mono">
                      {formatCurrency(paidAmount)}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="pt-2">
              <Link
                to="/organizer/services?tab=my_bookings"
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition shadow-md shadow-indigo-200 flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Về Đơn thuê của tôi
              </Link>
            </div>
          </div>
        )}

        {/* PENDING (WEBHOOK DELAYED BEYOND POLL WINDOW) */}
        {pageState === 'pending' && (
          <div className="bg-white rounded-[28px] p-8 sm:p-10 shadow-sm border border-slate-200/80 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto">
              <Clock className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl font-black text-slate-900">
                Đang chờ xác nhận từ cổng thanh toán
              </h1>
              <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                Hệ thống chưa nhận được thông báo hoàn tất từ PayOS. Vui lòng kiểm tra lại sau ít phút trong mục Đơn thuê của tôi.
              </p>
            </div>

            {booking && (
              <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-4 text-left text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Mã đơn:</span>
                  <span className="font-mono font-bold text-slate-800">{booking.id}</span>
                </div>
                {booking.serviceName && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Dịch vụ:</span>
                    <span className="font-bold text-slate-800">{booking.serviceName}</span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col gap-3 pt-2">
              <button
                type="button"
                onClick={handleManualRetry}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition shadow-md shadow-indigo-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Kiểm tra lại
              </button>
              <Link
                to="/organizer/services?tab=my_bookings"
                className="w-full py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-2xl transition flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Về Đơn thuê của tôi
              </Link>
            </div>
          </div>
        )}

        {/* CANCELLED */}
        {pageState === 'cancelled' && (
          <div className="bg-white rounded-[28px] p-8 sm:p-10 shadow-sm border border-slate-200/80 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200/80 flex items-center justify-center mx-auto">
              <XCircle className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl font-black text-slate-900">
                Bạn đã hủy thanh toán
              </h1>
              <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                Giao dịch thanh toán qua PayOS chưa được thực hiện. Bạn có thể quay lại đơn thuê để thanh toán lại khi sẵn sàng.
              </p>
            </div>

            {booking && (
              <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-4 text-left text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Mã đơn:</span>
                  <span className="font-mono font-bold text-slate-800">{booking.id}</span>
                </div>
                {booking.serviceName && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Dịch vụ:</span>
                    <span className="font-bold text-slate-800">{booking.serviceName}</span>
                  </div>
                )}
              </div>
            )}

            <div className="pt-2">
              <Link
                to="/organizer/services?tab=my_bookings"
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition shadow-md shadow-indigo-200 flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Về Đơn thuê của tôi
              </Link>
            </div>
          </div>
        )}

        {/* ERROR */}
        {pageState === 'error' && (
          <div className="bg-white rounded-[28px] p-8 sm:p-10 shadow-sm border border-slate-200/80 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200/80 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl font-black text-slate-900">
                Không thể kiểm tra thanh toán
              </h1>
              <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                {errorMessage || 'Đã xảy ra lỗi khi tải thông tin đơn thuê dịch vụ.'}
              </p>
            </div>

            <div className="flex flex-col gap-3 pt-2">
              {bookingId && (
                <button
                  type="button"
                  onClick={handleManualRetry}
                  className="w-full py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-2xl transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  Thử lại
                </button>
              )}
              <Link
                to="/organizer/services?tab=my_bookings"
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-2xl transition shadow-md shadow-indigo-200 flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Về Đơn thuê của tôi
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default BookingPaymentResultPage;
