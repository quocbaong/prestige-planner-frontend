import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Clock,
  ExternalLink,
  MapPin,
  Receipt,
  RefreshCw,
  Send,
  Ticket,
} from 'lucide-react';
import { registrationService } from '@/services/attendee/registrationService';
import {
  buildOrderDetailViewModel,
  formatOrderAmount,
  formatOrderDateTime,
  isNotFoundOrderError,
} from './orderDetailViewModel';

const ORDER_STATUS_STYLES = {
  CONFIRMED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  REFUNDED: 'bg-purple-50 text-purple-700 border-purple-200',
};

const TICKET_STATUS_STYLES = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  USED: 'bg-slate-100 text-slate-700 border-slate-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  REFUNDED: 'bg-purple-50 text-purple-700 border-purple-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
};

const AttendeeOrderDetailPage = () => {
  const { registrationId } = useParams();
  const navigate = useNavigate();

  const [registration, setRegistration] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorKind, setErrorKind] = useState(null); // null | 'not_found' | 'load_failed'

  const fetchOrderDetail = useCallback(async () => {
    if (!registrationId) {
      setRegistration(null);
      setErrorKind('not_found');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setErrorKind(null);
      const res = await registrationService.getMyRegistrationDetail(registrationId, {
        withEvent: false,
      });
      const data = res?.data;
      if (!data || !data.id) {
        setRegistration(null);
        setErrorKind('not_found');
        return;
      }
      setRegistration(data);
    } catch (err) {
      setRegistration(null);
      if (isNotFoundOrderError(err)) {
        setErrorKind('not_found');
      } else {
        setErrorKind('load_failed');
      }
    } finally {
      setLoading(false);
    }
  }, [registrationId]);

  useEffect(() => {
    fetchOrderDetail();
  }, [fetchOrderDetail]);

  const order = useMemo(() => buildOrderDetailViewModel(registration), [registration]);

  if (loading) {
    return (
      <div className="p-6 lg:p-10 flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="w-11 h-11 border-4 border-indigo-500/20 border-t-indigo-600 rounded-full animate-spin" />
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Đang tải chi tiết đơn hàng...
        </p>
      </div>
    );
  }

  if (errorKind === 'not_found' || !order) {
    return (
      <div className="p-6 lg:p-10 flex items-center justify-center min-h-[60vh]">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 max-w-md w-full text-center shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-black text-slate-900 mb-2">Không tìm thấy đơn hàng</h1>
          <p className="text-sm text-slate-500 mb-6">
            Đơn hàng không tồn tại hoặc bạn không có quyền xem đơn hàng này.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => navigate('/attendee/tickets')}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition cursor-pointer"
            >
              Về danh sách vé
            </button>
            <button
              type="button"
              onClick={() => navigate('/attendee/explore')}
              className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold transition cursor-pointer"
            >
              Khám phá sự kiện
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (errorKind === 'load_failed') {
    return (
      <div className="p-6 lg:p-10 flex items-center justify-center min-h-[60vh]">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 max-w-md w-full text-center shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-black text-slate-900 mb-2">Không thể tải đơn hàng</h1>
          <p className="text-sm text-slate-500 mb-6">
            Đã có lỗi khi tải thông tin đơn hàng. Vui lòng thử lại.
          </p>
          <button
            type="button"
            onClick={fetchOrderDetail}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Thử lại</span>
          </button>
        </div>
      </div>
    );
  }

  const orderStatusClass =
    ORDER_STATUS_STYLES[order.status] || 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại</span>
        </button>

        <Link
          to={order.ticketsPath}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-black shadow-sm transition"
        >
          <Ticket className="w-4 h-4" />
          <span>Xem vé</span>
        </Link>
      </div>

      {/* Order header */}
      <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <Receipt className="w-4 h-4 text-indigo-600" />
              <span>Mã đơn hàng</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight break-all">
              {order.orderNumber}
            </h1>
          </div>

          <span
            className={`px-3 py-1 rounded-full border text-xs font-black uppercase tracking-wider ${orderStatusClass}`}
          >
            {order.status || 'UNKNOWN'}
          </span>
        </div>

        {/* Event info */}
        <div className="pt-4 border-t border-slate-100 space-y-2">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
            Sự kiện
          </p>
          {order.event.path ? (
            <Link
              to={order.event.path}
              className="inline-flex items-center gap-2 text-lg font-black text-indigo-700 hover:text-indigo-800 hover:underline"
            >
              <span>{order.event.title}</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </Link>
          ) : (
            <p className="text-lg font-black text-slate-900">{order.event.title}</p>
          )}

          <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-slate-600 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-indigo-500 shrink-0" />
              <span>{formatOrderDateTime(order.event.startDate)}</span>
            </span>
            {order.event.venue && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>{order.event.venue}</span>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Amounts & Timestamps */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-500">
            Thanh toán & Số lượng
          </h2>
          <dl className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500 font-medium">Số lượng vé</dt>
              <dd className="font-bold text-slate-900">{order.amounts.quantity}</dd>
            </div>
            {order.amounts.totalAmount !== null && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500 font-medium">Tạm tính</dt>
                <dd className="font-bold text-slate-900">
                  {formatOrderAmount(order.amounts.totalAmount, order.amounts.currency)}
                </dd>
              </div>
            )}
            {order.amounts.discountAmount !== null && Number(order.amounts.discountAmount) > 0 && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500 font-medium">Giảm giá</dt>
                <dd className="font-bold text-emerald-600">
                  -{formatOrderAmount(order.amounts.discountAmount, order.amounts.currency)}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100">
              <dt className="text-slate-800 font-black">Tổng thanh toán</dt>
              <dd className="text-base font-black text-indigo-700">
                {formatOrderAmount(order.amounts.finalAmount, order.amounts.currency)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-500">
            Mốc thời gian
          </h2>
          <dl className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500 font-medium inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Tạo đơn</span>
              </dt>
              <dd className="font-semibold text-slate-900">
                {formatOrderDateTime(order.timestamps.createdAt)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500 font-medium inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-500" />
                <span>Xác nhận</span>
              </dt>
              <dd className="font-semibold text-slate-900">
                {formatOrderDateTime(order.timestamps.confirmedAt)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500 font-medium inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-rose-500" />
                <span>Hủy đơn</span>
              </dt>
              <dd className="font-semibold text-slate-900">
                {formatOrderDateTime(order.timestamps.cancelledAt)}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Tickets list (no QR, no ticket code) */}
      <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-500">
            Danh sách vé ({order.tickets.length})
          </h2>
          <Link
            to={order.ticketsPath}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 hover:underline"
          >
            Xem vé
          </Link>
        </div>

        {order.tickets.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">Chưa có vé nào được phát hành cho đơn này.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {order.tickets.map((ticket, index) => {
              const ticketStatusClass =
                TICKET_STATUS_STYLES[ticket.status] ||
                'bg-slate-100 text-slate-700 border-slate-200';
              return (
                <li
                  key={ticket.id || index}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-slate-900">
                        Vé #{index + 1} · {ticket.ticketTypeName}
                      </span>
                      {ticket.seatNumber && (
                        <span className="text-xs font-semibold text-slate-500">
                          Ghế {ticket.seatNumber}
                        </span>
                      )}
                    </div>

                    {ticket.transfer.isTransferred ? (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg">
                        <Send className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Đã chuyển cho{' '}
                          {ticket.transfer.recipientName || 'người nhận'}
                          {ticket.transfer.recipientEmailMasked
                            ? ` (${ticket.transfer.recipientEmailMasked})`
                            : ''}
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">Chưa chuyển nhượng</p>
                    )}
                  </div>

                  <span
                    className={`self-start sm:self-center px-2.5 py-0.5 rounded-full border text-[11px] font-black uppercase tracking-wider ${ticketStatusClass}`}
                  >
                    {ticket.status || 'UNKNOWN'}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

export default AttendeeOrderDetailPage;
