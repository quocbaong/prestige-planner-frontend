import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { XCircle } from 'lucide-react';

const RejectForm = ({
  request,
  submitting,
  onClose,
  onConfirm,
  title = 'Từ chối hồ sơ nâng cấp?',
  subtitle,
  placeholder = 'Nhập lý do từ chối để người dùng biết và chỉnh sửa hồ sơ...',
}) => {
  const [note, setNote] = useState('');
  const [validationError, setValidationError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = note.trim();
    if (!trimmed) {
      setValidationError('Vui lòng nhập lý do từ chối.');
      return;
    }
    setValidationError('');
    onConfirm(trimmed);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
          <XCircle className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-base font-black text-slate-900">
            {title}
          </h3>
          <p className="text-xs text-slate-500 font-medium">
            {subtitle || request.legalName || request.userEmail}
          </p>
        </div>
      </div>

      <div>
        <label
          htmlFor="kyc-reject-note"
          className="block text-xs font-bold text-slate-700 mb-1.5"
        >
          Lý do từ chối <span className="text-rose-600">*</span>
        </label>
        <textarea
          id="kyc-reject-note"
          rows={4}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            if (validationError) setValidationError('');
          }}
          placeholder={placeholder}
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
        />
        {validationError && (
          <p className="text-[11px] font-semibold text-rose-600 mt-1">
            {validationError}
          </p>
        )}
      </div>

      <div className="flex items-center justify-end gap-2.5 pt-2">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold transition cursor-pointer disabled:opacity-60"
        >
          Hủy bỏ
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-60"
        >
          {submitting ? 'Đang gửi...' : 'Xác nhận từ chối'}
        </button>
      </div>
    </form>
  );
};

const KycRejectModal = ({
  isOpen,
  request,
  submitting,
  onClose,
  onConfirm,
  title,
  subtitle,
  placeholder,
}) => {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && request && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <Motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6"
          >
            <RejectForm
              key={request.id}
              request={request}
              submitting={submitting}
              onClose={onClose}
              onConfirm={onConfirm}
              title={title}
              subtitle={subtitle}
              placeholder={placeholder}
            />
          </Motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default KycRejectModal;
