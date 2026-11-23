import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Gavel,
  RefreshCw,
  User,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { marketplaceService } from '@/services/vendor/marketplaceService';

const formatVND = (amount) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(amount) || 0);

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('vi-VN');
};

const extractApiError = (err, fallback) =>
  err?.response?.data?.message || err?.apiError?.message || err?.message || fallback;

const OUTCOME_OPTIONS = [
  {
    value: 'PAY_VENDOR',
    label: 'Thanh toán cho nhà cung cấp',
    description: 'Chuyển đơn sang WORK_ACCEPTED để tất toán tiền cọc và phần còn lại cho nhà cung cấp.',
  },
  {
    value: 'REFUND_ORGANIZER',
    label: 'Hoàn tiền cọc cho nhà tổ chức',
    description: 'Chuyển đơn sang REFUNDED và hoàn lại tiền cọc cho nhà tổ chức.',
  },
];

const OUTCOME_LABELS = {
  PAY_VENDOR: 'Thanh toán cho nhà cung cấp',
  REFUND_ORGANIZER: 'Hoàn tiền cọc cho nhà tổ chức',
};

const BookingDisputesSection = () => {
  const [statusFilter, setStatusFilter] = useState('DISPUTED');
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  const [selectedBooking, setSelectedBooking] = useState(null);
  const [outcome, setOutcome] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    marketplaceService
      .getAdminDisputes(statusFilter)
      .then((list) => {
        if (!active) return;
        setDisputes(Array.isArray(list) ? list : []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setDisputes([]);
        setError(extractApiError(err, 'Không thể tải danh sách khiếu nại đơn dịch vụ.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [statusFilter, reloadTick]);

  const handleStatusChange = (nextStatus) => {
    if (nextStatus === statusFilter) return;
    setLoading(true);
    setError('');
    setStatusFilter(nextStatus);
  };

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setReloadTick((tick) => tick + 1);
  };

  const openResolveModal = (booking) => {
    setSelectedBooking(booking);
    setOutcome('');
    setNote('');
    setFormError('');
  };

  const closeResolveModal = () => {
    if (submitting) return;
    setSelectedBooking(null);
    setOutcome('');
    setNote('');
    setFormError('');
  };

  const handleResolveSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBooking) return;

    if (!outcome) {
      setFormError('Vui lòng chọn phương án xử lý khiếu nại.');
      return;
    }
    const trimmedNote = note.trim();
    if (!trimmedNote) {
      setFormError('Vui lòng nhập ghi chú xử lý khiếu nại.');
      return;
    }

    try {
      setSubmitting(true);
      setFormError('');
      await marketplaceService.resolveDispute(selectedBooking.id, {
        outcome,
        note: trimmedNote,
      });
      toast.success(`Đã xử lý khiếu nại đơn ${selectedBooking.id}.`);
      const resolvedId = selectedBooking.id;
      setDisputes((prev) => prev.filter((item) => item.id !== resolvedId));
      setSelectedBooking(null);
      setOutcome('');
      setNote('');
    } catch (err) {
      const message = extractApiError(err, 'Không thể xử lý khiếu nại. Vui lòng thử lại.');
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleStatusChange('DISPUTED')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              statusFilter === 'DISPUTED'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            <AlertTriangle className="h-4 w-4" />
            Đang khiếu nại
          </button>
          <button
            type="button"
            onClick={() => handleStatusChange('RESOLVED')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              statusFilter === 'RESOLVED'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            Đã xử lý
          </button>
        </div>

        <button
          type="button"
          onClick={handleRetry}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {/* Content */}
      <div className="rounded-[28px] border border-slate-200/80 bg-white overflow-hidden shadow-sm">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            {statusFilter === 'DISPUTED'
              ? `Đơn dịch vụ đang khiếu nại (${disputes.length})`
              : `Khiếu nại đã xử lý (${disputes.length})`}
          </h2>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-slate-500">
            Đang tải danh sách khiếu nại...
          </div>
        ) : error ? (
          <div className="py-14 px-6 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-full bg-rose-50 flex items-center justify-center text-rose-600">
              <XCircle className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900">Không thể tải dữ liệu</h3>
              <p className="text-sm text-rose-600 max-w-md mx-auto">{error}</p>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition"
            >
              <RefreshCw className="h-4 w-4" />
              Thử lại
            </button>
          </div>
        ) : disputes.length === 0 ? (
          <div className="py-16 text-center">
            <div className="mx-auto w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
              <Gavel className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800">
              {statusFilter === 'DISPUTED'
                ? 'Không có đơn dịch vụ nào đang khiếu nại'
                : 'Chưa có khiếu nại nào đã xử lý'}
            </h3>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {disputes.map((booking) => (
              <div
                key={booking.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5 hover:bg-slate-50/60 transition"
              >
                <div className="space-y-2.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {booking.id}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-xs font-bold border ${
                        booking.status === 'DISPUTED'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : booking.status === 'REFUNDED'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {booking.status}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      Khiếu nại lúc: {formatDateTime(booking.disputedAt)}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">
                    {booking.serviceName || booking.serviceId}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        <strong>Nhà tổ chức:</strong> {booking.organizerName || booking.organizerId || '—'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        <strong>Nhà cung cấp:</strong> {booking.vendorName || booking.vendorId || '—'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        <strong>Sự kiện:</strong> {booking.eventName || booking.eventId || '—'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                    <span className="inline-flex items-center gap-1">
                      <DollarSign className="h-3.5 w-3.5 text-slate-400" />
                      <strong>Tổng giá trị:</strong> {formatVND(booking.quotedPrice)}
                    </span>
                    <span>
                      <strong>Tiền cọc:</strong> {formatVND(booking.depositAmount)}
                    </span>
                  </div>

                  <div className="text-xs bg-rose-50/70 border border-rose-200 text-rose-900 p-3 rounded-xl">
                    <strong>Lý do khiếu nại:</strong> {booking.disputeReason || '—'}
                  </div>

                  {booking.disputeResolvedAt && (
                    <div className="text-xs bg-slate-50 border border-slate-200 text-slate-700 p-3 rounded-xl space-y-1">
                      <div>
                        <strong>Kết quả xử lý:</strong>{' '}
                        {OUTCOME_LABELS[booking.disputeResolution] || booking.disputeResolution} (
                        {formatDateTime(booking.disputeResolvedAt)})
                      </div>
                      {booking.disputeResolutionNote && (
                        <div>
                          <strong>Ghi chú Admin:</strong> {booking.disputeResolutionNote}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {booking.status === 'DISPUTED' && (
                  <div className="shrink-0 flex items-center">
                    <button
                      type="button"
                      onClick={() => openResolveModal(booking)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 shadow-sm transition active:scale-95"
                    >
                      <Gavel className="h-4 w-4" />
                      Xử lý khiếu nại
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Resolve Modal */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-[28px] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Gavel className="h-5 w-5 text-indigo-600" />
                Xử lý khiếu nại đơn dịch vụ
              </h3>
              <button
                type="button"
                onClick={closeResolveModal}
                disabled={submitting}
                className="text-slate-400 hover:text-slate-600 p-1 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleResolveSubmit} className="mt-4 space-y-4">
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 text-xs space-y-1">
                <div className="font-mono text-slate-500">{selectedBooking.id}</div>
                <div className="font-bold text-slate-900 text-sm">{selectedBooking.serviceName}</div>
                <div className="text-slate-600">
                  Nhà tổ chức: {selectedBooking.organizerName || selectedBooking.organizerId} &bull; Nhà cung cấp:{' '}
                  {selectedBooking.vendorName || selectedBooking.vendorId}
                </div>
                <div className="text-slate-600">
                  Tổng: {formatVND(selectedBooking.quotedPrice)} &bull; Cọc: {formatVND(selectedBooking.depositAmount)}
                </div>
                <div className="text-rose-700 pt-1">
                  <strong>Lý do:</strong> {selectedBooking.disputeReason}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Phương án xử lý *
                </label>
                <div className="space-y-2">
                  {OUTCOME_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className={`flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition ${
                        outcome === option.value
                          ? 'border-indigo-500 bg-indigo-50/60'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="disputeOutcome"
                        value={option.value}
                        checked={outcome === option.value}
                        onChange={(e) => {
                          setOutcome(e.target.value);
                          setFormError('');
                        }}
                        className="mt-0.5 h-4 w-4 text-indigo-600 border-slate-300 focus:ring-indigo-500"
                      />
                      <div className="text-xs">
                        <div className="font-bold text-slate-900">{option.label}</div>
                        <div className="text-slate-500 mt-0.5">{option.description}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Ghi chú quyết định *
                </label>
                <textarea
                  rows={4}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Nhập căn cứ, lý do và ghi chú xử lý khiếu nại..."
                  className="w-full p-3 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500 bg-slate-50 focus:bg-white transition"
                />
              </div>

              {formError && (
                <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                  {formError}
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeResolveModal}
                  disabled={submitting}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-100 transition disabled:opacity-50"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold shadow-md hover:bg-indigo-700 transition active:scale-95 disabled:opacity-50"
                >
                  {submitting ? 'Đang xử lý...' : 'Xác nhận xử lý'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default BookingDisputesSection;
