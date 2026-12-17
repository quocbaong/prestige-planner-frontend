import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Info,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

/**
 * Vendor Service Booking Deposit Escrow table inside the Admin Escrow tab.
 * Fee and net projections come dynamically from payment-service using the live Admin commissionRate setting.
 */
const BookingEscrowSection = ({
  rows,
  loading,
  error,
  statusFilter,
  page,
  totalPages,
  escrowStatuses,
  isRefundEscrow,
  commissionRate,
  onPageChange,
  onSettleBooking,
  onOpenBookingRefunds,
  formatCurrency,
  formatDate,
}) => {
  const [settlingId, setSettlingId] = useState(null);
  const [tooltip, setTooltip] = useState(null);

  const showTooltip = (e, text) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({
      text,
      x: rect.left + rect.width / 2,
      y: rect.top - 8,
    });
  };

  const hideTooltip = () => setTooltip(null);

  const handleSettle = async (bookingId) => {
    if (!bookingId) return;
    try {
      setSettlingId(bookingId);
      await onSettleBooking(bookingId);
    } finally {
      setSettlingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] table-fixed text-left text-xs">
            <colgroup>
              <col className="w-[15%]" />
              <col className="w-[14%]" />
              <col className="w-[9%]" />
              <col className="w-[9%]" />
              <col className="w-[8%]" />
              <col className="w-[10%]" />
              <col className="w-[10%]" />
              <col className="w-[10%]" />
              <col className="w-[15%]" />
            </colgroup>
            <thead className="bg-slate-50/90 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-100 dark:border-slate-800 uppercase text-[11px] tracking-wide">
              <tr>
                <th className="py-3.5 px-4">Đơn dịch vụ</th>
                <th className="py-3.5 px-3">Nhà cung cấp</th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">Tiền cọc</th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">Trích từ vé</th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">Phí sàn</th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">NCC thực nhận</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">Thời gian</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">Trạng thái</th>
                <th className="py-3.5 px-4 text-center whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400 font-medium">
                    <RefreshCw className="w-6 h-6 mx-auto mb-2 animate-spin text-indigo-500" />
                    Đang tải danh sách ký quỹ cọc dịch vụ...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400 font-medium">
                    <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-slate-300 opacity-60" />
                    {error || 'Không có khoản tiền cọc dịch vụ nào ở trạng thái này.'}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const statusMeta = escrowStatuses[row.status] || escrowStatuses.HELD;
                  return (
                    <tr key={row.holdId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition">
                      <td className="py-3.5 px-4 max-w-[210px]">
                        <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 block">
                          {row.bookingId || '--'}
                        </span>
                        <p
                          className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate mt-0.5"
                          title={row.eventTitle || (row.eventId ? `#${row.eventId}` : 'Chưa rõ sự kiện')}
                        >
                          {row.eventTitle || (row.eventId ? `Sự kiện #${String(row.eventId).substring(0, 8).toUpperCase()}` : 'Chưa rõ sự kiện')}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 max-w-[180px]">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {row.vendorName || 'Nhà cung cấp'}
                        </p>
                        <span className="text-[11px] text-slate-400 block truncate mt-0.5">
                          BTC: {row.organizerName || (row.organizerId ? `#${String(row.organizerId).substring(0, 8).toUpperCase()}` : '--')}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatCurrency(row.amount)}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap tabular-nums">
                        <span className="font-semibold text-purple-600 dark:text-purple-400 block">
                          {Number(row.takenFromTickets || 0) > 0 ? formatCurrency(row.takenFromTickets) : '—'}
                        </span>
                        {Number(row.shortfallAmount || 0) > 0 && (
                          <span
                            className={`text-[10px] font-semibold block mt-0.5 ${
                              row.shortfallPaidAt
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {row.shortfallPaidAt
                              ? `Đã đóng bù: ${formatCurrency(row.shortfallAmount)}`
                              : `Thiếu: ${formatCurrency(row.shortfallAmount)}`}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                        {isRefundEscrow(row.status) ? '—' : formatCurrency(row.feeAmount)}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {isRefundEscrow(row.status) ? '—' : formatCurrency(row.netAmount)}
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatDate(row.status === 'RELEASED' ? row.releasedAt || row.heldAt : row.heldAt)}
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${statusMeta.className}`}
                          >
                            {statusMeta.label}
                          </span>
                          {row.statusNote && (
                            <span
                              tabIndex={0}
                              role="note"
                              aria-label={row.statusNote}
                              onMouseEnter={(e) => showTooltip(e, row.statusNote)}
                              onMouseLeave={hideTooltip}
                              onFocus={(e) => showTooltip(e, row.statusNote)}
                              onBlur={hideTooltip}
                              className="inline-flex items-center justify-center text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-help transition"
                            >
                              <Info className="w-3.5 h-3.5 shrink-0" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {row.status === 'HELD' && row.settleEligible ? (
                          <button
                            type="button"
                            disabled={settlingId === row.bookingId}
                            onClick={() => handleSettle(row.bookingId)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition shadow-sm cursor-pointer"
                            title="Đơn đã đủ điều kiện nghiệm thu/mất cọc, kích hoạt quyết toán ngay về ví Nhà cung cấp"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>{settlingId === row.bookingId ? 'Đang xử lý...' : 'Quyết toán ngay'}</span>
                          </button>
                        ) : row.status === 'HELD' ? (
                          <span
                            className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-semibold"
                            title="Tiền cọc chỉ được tự động giải ngân sau khi nghiệm thu dịch vụ để bảo vệ quyền lợi hai bên"
                          >
                            Tự động sau nghiệm thu
                          </span>
                        ) : row.status === 'REFUND_PENDING' ? (
                          <button
                            type="button"
                            onClick={onOpenBookingRefunds}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-xs font-bold transition cursor-pointer"
                          >
                            <span>Xử lý hoàn cọc</span>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">Đã tất toán</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      <div className="flex justify-between items-center pt-2 text-xs text-slate-500 dark:text-slate-400">
        <span>
          Trang {page + 1} / {Math.max(1, totalPages)}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page === 0 || loading}
            onClick={() => onPageChange(page - 1)}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-2xs"
            title="Trang trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-bold text-slate-700 dark:text-slate-300 px-1">{page + 1}</span>
          <button
            type="button"
            disabled={loading || page + 1 >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-2xs"
            title="Trang sau"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Contextual note placed below table so table top position never jumps */}
      {isRefundEscrow(statusFilter) && (
        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Đây là sổ đối soát các khoản cọc dịch vụ đã tách khỏi diện giải ngân cho Nhà cung cấp. Để xem STK ngân hàng và xác nhận hoàn tiền cọc cho Nhà tổ chức, chuyển sang tab <strong>Hoàn cọc dịch vụ</strong>.
            </span>
          </div>
          {statusFilter === 'REFUND_PENDING' && (
            <button
              type="button"
              onClick={onOpenBookingRefunds}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition cursor-pointer shrink-0"
            >
              <span>Mở tab Hoàn cọc dịch vụ</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {statusFilter === 'HELD' && (
        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/25 px-4 py-3 text-xs text-amber-800 dark:text-amber-300 font-medium">
          Tiền cọc dịch vụ được giữ an toàn cho đến khi sự kiện hoàn thành và đơn được nghiệm thu (hoặc phát sinh phạt hủy đơn). Hệ thống tự động quyết toán về ví Nhà cung cấp theo biểu phí cấu hình hiện tại
          {commissionRate !== undefined && commissionRate !== null ? ` (${commissionRate}%)` : ''}.
        </div>
      )}
      {/* Hover Tooltip Portal (never clipped by table overflow) */}
      {typeof document !== 'undefined' &&
        tooltip &&
        createPortal(
          <div
            style={{ left: tooltip.x, top: tooltip.y }}
            className="fixed z-[9999] -translate-x-1/2 -translate-y-full pointer-events-none max-w-xs px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-medium leading-snug shadow-xl border border-slate-700/80"
          >
            {tooltip.text}
          </div>,
          document.body
        )}
    </div>
  );
};

export default BookingEscrowSection;

