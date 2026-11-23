import React from 'react';
import { ShieldAlert, X } from 'lucide-react';

const BookingDisputeModal = ({
  booking,
  reason,
  onReasonChange,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  if (!booking) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg rounded-[32px] bg-white p-6 sm:p-8 shadow-2xl space-y-5">
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className="absolute right-5 top-5 p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer disabled:opacity-50"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="space-y-1 pr-8">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
            <ShieldAlert className="h-3.5 w-3.5" />
            Khiếu nại dịch vụ
          </div>
          <h2 className="text-lg font-black text-slate-900">
            Yêu cầu khiếu nại đơn {booking.id}
          </h2>
          <p className="text-xs text-slate-500">
            Dịch vụ: <strong className="text-slate-700">{booking.serviceName}</strong> &bull; Vendor:{' '}
            <strong className="text-slate-700">{booking.vendorName}</strong>
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Lý do khiếu nại <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={4}
              required
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder="Mô tả chi tiết vấn đề bạn gặp phải (VD: thiếu thiết bị, không đúng giờ, chất lượng không đạt cam kết)..."
              className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:border-rose-500 focus:outline-none leading-relaxed"
            />
            <p className="text-[11px] text-slate-400">
              Ban Quản Trị sẽ xem xét lý do khiếu nại và đưa ra quyết định xử lý cuối cùng.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-2xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !reason.trim()}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {isSubmitting ? 'Đang gửi...' : 'Gửi khiếu nại'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default BookingDisputeModal;
