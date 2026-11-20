import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  X,
  ShieldAlert,
} from 'lucide-react';
import {
  SELF_REVIEW_NOTICE,
  SOURCE_TYPE_LABELS,
  SCOPE_LABELS,
  computeLineDiff,
  validateReviewForm,
} from './knowledgeState.js';
import { DocumentStatusBadges } from './DocumentStatusBadges.jsx';

export function ReviewDialog({
  open = false,
  document = null,
  previousApprovedDocument = null,
  submitting = false,
  serverError = null,
  onConfirmReview,
  onClose,
}) {
  const [decision, setDecision] = useState('APPROVE');
  const [reason, setReason] = useState('');
  const [selfReviewConfirmed, setSelfReviewConfirmed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const canReview = document?.review?.canReview === true;
  const selfReviewException = document?.review?.selfReviewException === true;

  const diffLines = useMemo(() => {
    if (!previousApprovedDocument?.text || typeof document?.text !== 'string') {
      return null;
    }
    return computeLineDiff(previousApprovedDocument.text, document.text);
  }, [previousApprovedDocument, document]);

  if (!open || !document) {
    return null;
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    if (submitting || !canReview) return;

    const result = validateReviewForm(
      { decision, reason, selfReviewConfirmed },
      { canReview, selfReviewException }
    );
    if (!result.valid) {
      setFieldErrors(result.errors);
      return;
    }

    setFieldErrors({});
    onConfirmReview?.(result.normalized);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-dialog-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <h2 id="review-dialog-title" className="text-base font-bold text-slate-900 truncate">
              Kiểm duyệt tài liệu: {document.title}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Phiên bản nội dung v{document.documentVersion} •{' '}
              {SOURCE_TYPE_LABELS[document.sourceType] || document.sourceType} •{' '}
              {SCOPE_LABELS[document.scope] || document.scope}
              {document.eventId ? ` • Event: ${document.eventId}` : ''}
            </p>
            <div className="mt-2">
              <DocumentStatusBadges
                approvalStatus={document.approvalStatus}
                indexStatus={document.indexStatus}
                isActive={document.isActive}
                compact
              />
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng hộp thoại kiểm duyệt"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {serverError?.message && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
            >
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{serverError.message}</span>
            </div>
          )}

          {/* Submitted version plain text */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Nội dung phiên bản gửi duyệt (v{document.documentVersion})
            </h3>
            <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-800">
              {document.text}
            </pre>
          </div>

          {/* Line diff against previous approved version if available */}
          {diffLines && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                So sánh thay đổi so với phiên bản đã duyệt trước (v
                {previousApprovedDocument.documentVersion})
              </h3>
              <div className="max-h-56 overflow-auto rounded-xl border border-slate-200 bg-white font-mono text-xs">
                {diffLines.map((line, idx) => {
                  const rowClass =
                    line.type === 'added'
                      ? 'bg-emerald-50 text-emerald-900'
                      : line.type === 'removed'
                      ? 'bg-rose-50 text-rose-900'
                      : 'bg-white text-slate-700';
                  const prefix =
                    line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ';
                  const srLabel =
                    line.type === 'added'
                      ? 'Thêm'
                      : line.type === 'removed'
                      ? 'Xóa'
                      : 'Giữ nguyên';

                  return (
                    <div
                      key={`${idx}-${line.type}`}
                      className={`flex gap-2 px-3 py-0.5 border-b border-slate-100 last:border-b-0 ${rowClass}`}
                    >
                      <span className="w-6 shrink-0 select-none text-right text-slate-400">
                        {line.oldLine ?? ''}
                      </span>
                      <span className="w-6 shrink-0 select-none text-right text-slate-400">
                        {line.newLine ?? ''}
                      </span>
                      <span className="w-4 shrink-0 select-none font-bold" aria-label={srLabel}>
                        {prefix}
                      </span>
                      <span className="whitespace-pre-wrap break-all flex-1">{line.text}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Review decision form (hidden when canReview is false per OWNER DECISION 16) */}
          {canReview ? (
            <form id="review-form" onSubmit={handleSubmit} className="space-y-4 pt-2 border-t border-slate-200">
              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Quyết định kiểm duyệt
                </span>
                <div className="flex flex-wrap gap-3">
                  <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold cursor-pointer hover:bg-slate-50">
                    <input
                      type="radio"
                      name="review-decision"
                      value="APPROVE"
                      checked={decision === 'APPROVE'}
                      onChange={() => {
                        setDecision('APPROVE');
                        setFieldErrors((prev) => ({ ...prev, selfReviewConfirmed: undefined }));
                      }}
                    />
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                    <span>Phê duyệt (APPROVE)</span>
                  </label>

                  <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold cursor-pointer hover:bg-slate-50">
                    <input
                      type="radio"
                      name="review-decision"
                      value="REJECT"
                      checked={decision === 'REJECT'}
                      onChange={() => {
                        setDecision('REJECT');
                        setSelfReviewConfirmed(false);
                        setFieldErrors((prev) => ({ ...prev, selfReviewConfirmed: undefined }));
                      }}
                    />
                    <XCircle className="w-4 h-4 text-rose-600" aria-hidden="true" />
                    <span>Từ chối (REJECT)</span>
                  </label>
                </div>
              </div>

              {decision === 'APPROVE' && selfReviewException && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                    <ShieldAlert className="w-4 h-4 shrink-0 text-amber-700" aria-hidden="true" />
                    <span>{SELF_REVIEW_NOTICE}</span>
                  </div>
                  <label className="flex items-start gap-2 text-xs text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selfReviewConfirmed}
                      onChange={(e) => {
                        setSelfReviewConfirmed(e.target.checked);
                        if (e.target.checked && fieldErrors.selfReviewConfirmed) {
                          setFieldErrors((prev) => ({ ...prev, selfReviewConfirmed: undefined }));
                        }
                      }}
                      className="mt-0.5"
                    />
                    <span>
                      Tôi xác nhận thực hiện tự duyệt tài liệu do chính mình tạo theo ngoại lệ quản trị và hiểu rằng thao tác này sẽ được ghi nhật ký kiểm toán.
                    </span>
                  </label>
                  {fieldErrors.selfReviewConfirmed && (
                    <p className="text-[11px] font-medium text-rose-700">
                      {fieldErrors.selfReviewConfirmed}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="review-reason" className="block text-xs font-semibold text-slate-700 mb-1">
                  Lý do kiểm duyệt (10–1000 ký tự) <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="review-reason"
                  rows={3}
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    if (fieldErrors.reason) {
                      setFieldErrors((prev) => ({ ...prev, reason: undefined }));
                    }
                  }}
                  placeholder="Nhập lý do phê duyệt hoặc từ chối (tối thiểu 10 ký tự)..."
                  className="w-full rounded-none border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                  <span className="text-rose-600">{fieldErrors.reason || ''}</span>
                  <span>{reason.length}/1000</span>
                </div>
              </div>
            </form>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              Bạn không có quyền kiểm duyệt phiên bản này.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-3.5 bg-slate-50">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
          >
            Đóng
          </button>
          {canReview && (
            <button
              type="submit"
              form="review-form"
              disabled={
                submitting ||
                (decision === 'APPROVE' && selfReviewException && !selfReviewConfirmed)
              }
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-xs disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                decision === 'APPROVE'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {submitting
                ? 'Đang gửi...'
                : decision === 'APPROVE'
                ? 'Xác nhận Phê duyệt'
                : 'Xác nhận Từ chối'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default ReviewDialog;
