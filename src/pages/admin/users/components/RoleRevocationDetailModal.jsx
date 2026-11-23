import React from 'react';
import { createPortal } from 'react-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  X,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import {
  ROLE_LABELS,
  UPGRADE_STATUS_META,
  formatDateTime,
} from './kycUtils';

const InfoBox = ({ label, value }) => (
  <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-100">
    <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
      {label}
    </span>
    <span className="text-xs font-semibold text-slate-800 break-words">
      {value || 'Chưa cập nhật'}
    </span>
  </div>
);

const RoleRevocationDetailModal = ({
  isOpen,
  request,
  obligations,
  obligationsLoading,
  obligationsError,
  onRefreshObligations,
  onClose,
  onApprove,
  onOpenReject,
  approving,
}) => {
  if (typeof document === 'undefined') return null;

  const isPending = request?.status === 'PENDING';
  const isApproving = request?.status === 'APPROVING';
  const statusMeta = UPGRADE_STATUS_META[request?.status] || {
    label: request?.status || '',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  };

  const blockers = Array.isArray(obligations?.blockers) ? obligations.blockers : [];
  const hasBlockers =
    obligationsLoading ||
    Boolean(obligationsError) ||
    !obligations ||
    !obligations.clear ||
    blockers.length > 0;

  return createPortal(
    <AnimatePresence>
      {isOpen && request && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <Motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden"
          >
            {/* Header */}
            <div className="p-5 sm:p-6 bg-gradient-to-r from-indigo-50/70 via-slate-50 to-amber-50/40 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-black text-slate-900 truncate">
                    Yêu cầu từ bỏ vai trò
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${statusMeta.badgeClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                    {statusMeta.label}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-1 truncate">
                  {request.userEmail || 'Không rõ email'} • Vai trò hiện tại:{' '}
                  <strong className="text-slate-700">
                    {ROLE_LABELS[request.currentRole] || request.currentRole}
                  </strong>
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 border border-slate-200 transition shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-5 overflow-y-auto text-xs">
              {isApproving && (
                <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center gap-2.5 text-indigo-800 font-semibold">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0 text-indigo-600" />
                  <span>
                    Yêu cầu đang trong trạng thái <strong>Đang xử lý</strong>. Vui lòng chờ hệ thống hoàn tất thu hồi vai trò.
                  </span>
                </div>
              )}

              {/* Requester Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <InfoBox label="Email người yêu cầu" value={request.userEmail} />
                <InfoBox
                  label="Vai trò hiện tại"
                  value={ROLE_LABELS[request.currentRole] || request.currentRole}
                />
                <InfoBox label="Ngày gửi yêu cầu" value={formatDateTime(request.createdAt)} />
                <InfoBox label="Cập nhật lần cuối" value={formatDateTime(request.updatedAt)} />
              </div>

              {/* Reason for Revocation Box */}
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-1.5">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span className="uppercase tracking-wider text-[11px]">Lý do từ bỏ vai trò của người dùng</span>
                </div>
                <div className="p-3 bg-white rounded-xl border border-amber-100 text-xs text-slate-800 font-medium leading-relaxed">
                  {request.reason ? (
                    <p className="italic">"{request.reason}"</p>
                  ) : (
                    <p className="text-slate-400 italic">Người dùng không cung cấp lý do cụ thể.</p>
                  )}
                </div>
              </div>

              {/* Live Obligations Checklist */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-indigo-600" />
                    <span className="font-bold text-slate-900 text-xs">
                      Kiểm tra nghĩa vụ ràng buộc (trực tiếp)
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRefreshObligations(request.id)}
                    disabled={obligationsLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold transition cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        obligationsLoading ? 'animate-spin text-indigo-600' : 'text-slate-500'
                      }`}
                    />
                    <span>{obligationsLoading ? 'Đang kiểm tra...' : 'Làm mới'}</span>
                  </button>
                </div>

                {obligationsLoading ? (
                  <div className="py-4 flex items-center justify-center gap-2 text-slate-500 font-semibold">
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                    <span>Đang kiểm tra nghĩa vụ từ các dịch vụ...</span>
                  </div>
                ) : obligationsError ? (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 space-y-2">
                    <div className="flex items-center gap-2 font-bold">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Không thể kiểm tra nghĩa vụ ràng buộc</span>
                    </div>
                    <p className="text-[11px]">{obligationsError}</p>
                  </div>
                ) : blockers.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold text-rose-700">
                      Không thể duyệt vì còn {blockers.length} nghĩa vụ / cảnh báo chặn:
                    </p>
                    <ul className="space-y-2">
                      {blockers.map((blocker, index) => {
                        const isUnreachable = blocker?.code === 'UNREACHABLE';
                        return (
                          <li
                            key={`${blocker?.source || 'blocker'}-${blocker?.code || index}-${index}`}
                            className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                              isUnreachable
                                ? 'bg-amber-50 border-amber-200 text-amber-900'
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="font-bold text-xs flex flex-wrap items-center gap-1.5">
                                <span>{blocker?.message || 'Có nghĩa vụ chưa hoàn tất'}</span>
                              </div>
                              <div className="text-[11px] opacity-80">
                                Nguồn: <span className="font-mono font-semibold">{blocker?.source || 'Không rõ'}</span>
                                {blocker?.code ? ` • Mã: ${blocker.code}` : ''}
                              </div>
                            </div>

                            {isUnreachable && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold shrink-0 self-start sm:self-center">
                                <AlertTriangle className="w-3 h-3" />
                                không kiểm tra được
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      Không có nghĩa vụ ràng buộc nào còn tồn đọng. Có thể duyệt yêu cầu.
                    </span>
                  </div>
                )}
              </div>

              {/* Review / Rejection info if already processed */}
              {(request.adminNote || request.reviewedAt) && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                  {request.reviewedAt && (
                    <div className="text-[11px] text-slate-500">
                      Thời gian xét duyệt:{' '}
                      <strong className="text-slate-700">
                        {formatDateTime(request.reviewedAt)}
                      </strong>
                    </div>
                  )}
                  {request.adminNote && (
                    <div className="text-xs text-rose-700 font-semibold">
                      Ghi chú admin: {request.adminNote}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                disabled={approving}
                className="px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition cursor-pointer disabled:opacity-60"
              >
                Đóng
              </button>

              {isPending && !isApproving && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenReject(request)}
                    disabled={approving}
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Từ chối</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onApprove(request)}
                    disabled={hasBlockers || approving}
                    title={
                      hasBlockers
                        ? 'Không thể duyệt khi còn nghĩa vụ ràng buộc hoặc chưa kiểm tra được'
                        : 'Duyệt yêu cầu từ bỏ vai trò'
                    }
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{approving ? 'Đang duyệt...' : 'Duyệt'}</span>
                  </button>
                </>
              )}
            </div>
          </Motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default RoleRevocationDetailModal;
