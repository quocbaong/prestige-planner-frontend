import React, { useState } from 'react';
import { AlertCircle, RefreshCw, ShieldCheck } from 'lucide-react';

/**
 * Section displaying outstanding booking settlement shortfalls with optional settle action.
 */
const BookingShortfallsSection = ({
  rows,
  loading,
  error,
  onRetry,
  onSettleBooking,
  formatCurrency,
  formatDate,
}) => {
  const [settlingBookingId, setSettlingBookingId] = useState(null);

  const handleSettle = async (bookingId) => {
    try {
      setSettlingBookingId(bookingId);
      await onSettleBooking(bookingId);
    } finally {
      setSettlingBookingId(null);
    }
  };

  return (
    <section className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-amber-600" />
            Phần còn thiếu chưa thanh toán ({rows.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Các đơn dịch vụ đã nghiệm thu nhưng tiền vé của sự kiện không đủ bù phần còn lại, đang chờ nhà tổ chức thanh toán bù.
          </p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      <div className="p-6">
        {error ? (
          <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-300 font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold transition cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                  <th className="py-3 px-4 font-bold text-slate-400 uppercase">Mã booking</th>
                  <th className="py-3 px-4 font-bold text-slate-400 uppercase">Nhà tổ chức</th>
                  <th className="py-3 px-4 font-bold text-slate-400 uppercase">Sự kiện</th>
                  <th className="py-3 px-4 font-bold text-slate-400 uppercase text-right">Số tiền còn thiếu</th>
                  <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center">Ngày quyết toán</th>
                  <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center">Nhắc gần nhất</th>
                  <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading && rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      Đang tải danh sách phần còn thiếu chưa thanh toán...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400 italic">
                      Không có khoản thiếu chưa thanh toán nào.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.bookingId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td className="py-3.5 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {row.bookingId}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {row.organizerName || 'Nhà tổ chức'}
                        </p>
                        {row.organizerId && (
                          <p className="text-[10px] font-mono text-slate-400">
                            #{String(row.organizerId).substring(0, 8).toUpperCase()}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-500 dark:text-slate-400">
                        {row.eventId ? `#${String(row.eventId).substring(0, 8).toUpperCase()}` : '--'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-black font-mono text-amber-600 dark:text-amber-400 text-sm">
                        {formatCurrency(row.shortfallAmount)}
                      </td>
                      <td className="py-3.5 px-4 text-center text-slate-500">
                        {formatDate(row.settledAt)}
                      </td>
                      <td className="py-3.5 px-4 text-center text-slate-500">
                        {formatDate(row.lastRemindedAt)}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          disabled={settlingBookingId === row.bookingId}
                          onClick={() => handleSettle(row.bookingId)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-[11px] transition shadow-xs cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{settlingBookingId === row.bookingId ? 'Đang xử lý...' : 'Quyết toán ngay'}</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};

export default BookingShortfallsSection;
