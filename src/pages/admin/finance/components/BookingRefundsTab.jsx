import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, RefreshCw, XCircle } from 'lucide-react';

const REFUND_FILTERS = [
  { key: 'REFUND_PENDING', label: 'Chờ hoàn tiền' },
  { key: 'REFUNDED', label: 'Đã hoàn tiền' },
];

/**
 * Admin tab for listing and confirming manual refunds of cancelled service booking deposits.
 */
const BookingRefundsTab = ({
  rows,
  loading,
  error,
  statusFilter,
  onStatusFilterChange,
  onRetry,
  onConfirmRefund,
  formatCurrency,
  formatDate,
}) => {
  const [selectedRow, setSelectedRow] = useState(null);
  const [noteInput, setNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const openConfirmModal = (row) => {
    setSelectedRow(row);
    setNoteInput('');
  };

  const closeConfirmModal = () => {
    if (submitting) return;
    setSelectedRow(null);
    setNoteInput('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!selectedRow || !trimmed) return;
    try {
      setSubmitting(true);
      await onConfirmRefund(selectedRow.holdId, trimmed);
      setSelectedRow(null);
      setNoteInput('');
    } catch {
      // Error toast is displayed by AdminFinancePage.
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {REFUND_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => onStatusFilterChange(f.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                statusFilter === f.key
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {f.label}
            </button>
          ))}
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
                <th className="py-3 px-4 font-bold text-slate-400 uppercase">Tài khoản ngân hàng</th>
                <th className="py-3 px-4 font-bold text-slate-400 uppercase">Lý do</th>
                <th className="py-3 px-4 font-bold text-slate-400 uppercase text-right">Số tiền</th>
                <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center">Thời gian</th>
                <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Đang tải danh sách khoản booking chờ hoàn...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 italic">
                    Không có khoản booking nào trong danh mục này.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.holdId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                    <td className="py-3.5 px-4">
                      <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {row.bookingId || '--'}
                      </span>
                      <span className="block text-[10px] font-mono text-slate-400 mt-0.5">
                        Hold #{String(row.holdId).substring(0, 8).toUpperCase()}
                      </span>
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
                    <td className="py-3.5 px-4">
                      {row.bankAccountAvailable ? (
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{row.bankName}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            {row.bankAccount} · <span className="uppercase">{row.bankOwner}</span>
                          </p>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          Không tải được tài khoản ngân hàng
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 max-w-xs leading-relaxed">
                      {row.reason || '--'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-black font-mono text-rose-600 dark:text-rose-400 text-sm">
                      {formatCurrency(row.amount)}
                    </td>
                    <td className="py-3.5 px-4 text-center text-slate-500">
                      {formatDate(row.refundedAt || row.frozenAt)}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      {!row.refundedAt && statusFilter === 'REFUND_PENDING' ? (
                        <button
                          type="button"
                          onClick={() => openConfirmModal(row)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] transition shadow-xs cursor-pointer"
                        >
                          Đã hoàn tiền
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-black uppercase bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                          <CheckCircle2 className="w-3 h-3" />
                          Đã hoàn tiền
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {typeof document !== 'undefined' &&
        selectedRow &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <form
              onSubmit={handleSubmit}
              className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 dark:border-slate-800 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="font-black text-slate-900 dark:text-white text-base flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  Xác nhận đã hoàn tiền đặt cọc
                </h3>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={closeConfirmModal}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 cursor-pointer"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl text-xs space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Mã booking:</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {selectedRow.bookingId}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Nhà tổ chức:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {selectedRow.organizerName || selectedRow.organizerId || '--'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Tài khoản nhận:</span>
                  {selectedRow.bankAccountAvailable ? (
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200 text-right">
                      {selectedRow.bankName} · {selectedRow.bankAccount} ({selectedRow.bankOwner})
                    </span>
                  ) : (
                    <span className="font-bold text-rose-600 dark:text-rose-400">
                      Không tải được tài khoản ngân hàng
                    </span>
                  )}
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Số tiền hoàn:</span>
                  <span className="font-black text-emerald-600 font-mono text-sm">
                    {formatCurrency(selectedRow.amount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Lý do:</span>
                  <span className="text-slate-700 dark:text-slate-300 text-right">
                    {selectedRow.reason || '--'}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="booking-refund-note"
                  className="text-xs font-bold text-slate-700 dark:text-slate-300"
                >
                  Mã giao dịch ngân hàng / Ghi chú hoàn tiền <span className="text-rose-500">*</span>
                </label>
                <input
                  id="booking-refund-note"
                  type="text"
                  required
                  placeholder="VD: FT26112300981 - Đã hoàn cọc qua Vietcombank"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={closeConfirmModal}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting || !noteInput.trim()}
                  className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black transition shadow-sm cursor-pointer disabled:cursor-not-allowed"
                >
                  {submitting ? 'Đang xác nhận...' : 'Xác nhận đã hoàn tiền'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};

export default BookingRefundsTab;
