import React from 'react';
import { createPortal } from 'react-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  X,
  FileText,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
} from 'lucide-react';
import {
  ENTITY_TYPE_LABELS,
  TARGET_ROLE_LABELS,
  UPGRADE_STATUS_META,
  formatDateTime,
  formatFileSize,
  normalizeName,
} from './kycUtils';

const FieldBox = ({ label, value, mono = false }) => (
  <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-100">
    <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
      {label}
    </span>
    <span
      className={`text-xs font-semibold text-slate-800 break-words ${
        mono ? 'font-mono' : ''
      }`}
    >
      {value || 'Chưa cập nhật'}
    </span>
  </div>
);

const KycDetailModal = ({
  isOpen,
  request,
  onClose,
  onViewDocument,
  documentLoading,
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

  const normalizedLegal = normalizeName(request?.legalName);
  const normalizedBankAccount = normalizeName(request?.bankAccountName);
  const normalizedRepresentative = normalizeName(request?.representativeName);
  const hasNameMismatch =
    Boolean(request) && normalizedLegal !== normalizedBankAccount;
  const matchesRepresentative =
    request?.entityType === 'HOUSEHOLD' &&
    Boolean(normalizedRepresentative) &&
    normalizedRepresentative === normalizedBankAccount;

  return createPortal(
    <AnimatePresence>
      {isOpen && request && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <Motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            className="relative w-full max-w-3xl max-h-[90vh] flex flex-col bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden"
          >
            {/* Header */}
            <div className="p-5 sm:p-6 bg-gradient-to-r from-indigo-50/70 via-slate-50 to-amber-50/40 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-black text-slate-900 truncate">
                    Hồ sơ nâng cấp KYC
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
                    {request.userCurrentRole || 'ATTENDEE'}
                  </strong>{' '}
                  → Yêu cầu:{' '}
                  <strong className="text-indigo-700">
                    {TARGET_ROLE_LABELS[request.targetRole] || request.targetRole}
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

            {/* Scrollable Body */}
            <div className="p-5 sm:p-6 space-y-5 overflow-y-auto text-xs">
              {isApproving && (
                <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center gap-2.5 text-indigo-800 font-semibold">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0 text-indigo-600" />
                  <span>
                    Hồ sơ đang trong trạng thái <strong>Đang xử lý</strong>. Vui lòng chờ hệ thống hoàn tất đồng bộ phân quyền.
                  </span>
                </div>
              )}

              {/* Side-by-side comparison: Legal Name vs Bank Account Name */}
              <div
                className={`p-4 rounded-2xl border ${
                  hasNameMismatch
                    ? 'bg-amber-50/70 border-amber-300'
                    : 'bg-emerald-50/50 border-emerald-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <span className="font-bold text-slate-800">
                    Đối chiếu Tên pháp lý & Chủ tài khoản ngân hàng
                  </span>
                  {hasNameMismatch ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {matchesRepresentative
                        ? 'Khác tên pháp lý (khớp tên người đại diện)'
                        : 'Không khớp sau chuẩn hóa'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Trùng khớp sau chuẩn hóa
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-white border border-slate-200/80">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Tên pháp lý (Legal Name)
                    </span>
                    <div className="font-bold text-slate-900">
                      {request.legalName || 'Chưa cập nhật'}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-1">
                      Chuẩn hóa: {normalizedLegal || '—'}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-white border border-slate-200/80">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Tên chủ tài khoản (Bank Account Name)
                    </span>
                    <div className="font-bold text-slate-900">
                      {request.bankAccountName || 'Chưa cập nhật'}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-1">
                      Chuẩn hóa: {normalizedBankAccount || '—'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Side-by-side Application Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FieldBox
                  label="Loại hình"
                  value={ENTITY_TYPE_LABELS[request.entityType] || request.entityType}
                />
                <FieldBox label="Mã số thuế" value={request.taxCode || 'Không có'} mono />
                <FieldBox
                  label="Người đại diện"
                  value={request.representativeName || 'Không có'}
                />
                <FieldBox label="Số điện thoại" value={request.phone} mono />
                <FieldBox label="Ngân hàng" value={request.bankName} />
                <FieldBox
                  label="Số tài khoản ngân hàng"
                  value={request.bankAccountNumber}
                  mono
                />
                <FieldBox label="Ngày gửi hồ sơ" value={formatDateTime(request.createdAt)} />
                <FieldBox label="Cập nhật lần cuối" value={formatDateTime(request.updatedAt)} />
              </div>

              <div className="grid grid-cols-1 gap-3">
                <FieldBox label="Địa chỉ" value={request.address} />

                <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-100">
                  <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Portfolio / Website
                  </span>
                  {request.portfolioUrl ? (
                    <a
                      href={request.portfolioUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1 break-all"
                    >
                      <span>{request.portfolioUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ) : (
                    <span className="text-xs font-semibold text-slate-500">
                      Chưa cập nhật
                    </span>
                  )}
                </div>

                <FieldBox label="Năng lực / Mô tả kinh nghiệm" value={request.capability} />
              </div>

              {/* Document Section */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider block">
                      Tài liệu đính kèm
                    </span>
                    <p className="font-bold text-slate-800 truncate">
                      {request.documentName || 'Không rõ tên tệp'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Dung lượng: {formatFileSize(request.documentSize)}
                      {request.documentContentType
                        ? ` • ${request.documentContentType}`
                        : ''}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onViewDocument(request)}
                  disabled={documentLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-60 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{documentLoading ? 'Đang tải...' : 'Xem tài liệu'}</span>
                </button>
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
                    disabled={approving}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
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

export default KycDetailModal;
