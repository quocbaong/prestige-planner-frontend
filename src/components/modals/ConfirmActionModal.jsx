import React from 'react';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Ban, AlertTriangle, X } from 'lucide-react';

const ConfirmActionModal = ({
  isOpen,
  onClose,
  onConfirm,
  actionType = 'approve', // 'approve' | 'suspend' | 'reject' | 'warning'
  title,
  eventName,
  message,
  description,
  confirmText,
  cancelText = 'Hủy bỏ',
  badgeText,
  isLoading = false
}) => {
  if (!isOpen) return null;

  const isApprove = actionType === 'approve';
  const isSuspend = actionType === 'suspend';
  const isReject = actionType === 'reject';

  const defaultTitle = isApprove
    ? 'Xác nhận phê duyệt sự kiện'
    : isSuspend
    ? 'Xác nhận đình chỉ sự kiện'
    : 'Xác nhận từ chối sự kiện';

  const defaultConfirmText = isApprove
    ? 'Phê duyệt ngay'
    : isSuspend
    ? 'Đình chỉ ngay'
    : 'Từ chối ngay';

  const defaultMessage = isApprove
    ? `Bạn có chắc chắn muốn phê duyệt sự kiện [${eventName || 'này'}] không?`
    : isSuspend
    ? `Bạn có chắc chắn muốn đình chỉ sự kiện [${eventName || 'này'}] không?`
    : `Bạn có chắc chắn muốn từ chối sự kiện [${eventName || 'này'}] không?`;

  const getTheme = () => {
    if (isApprove) {
      return {
        iconBg: 'bg-emerald-100 text-emerald-600',
        icon: <CheckCircle2 className="w-7 h-7" />,
        confirmBtn: 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200 text-white',
        border: 'border-emerald-100',
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200'
      };
    }
    if (isSuspend) {
      return {
        iconBg: 'bg-rose-100 text-rose-600',
        icon: <Ban className="w-7 h-7" />,
        confirmBtn: 'bg-rose-600 hover:bg-rose-700 shadow-rose-200 text-white',
        border: 'border-rose-100',
        badge: 'bg-rose-50 text-rose-700 border-rose-200'
      };
    }
    return {
      iconBg: 'bg-amber-100 text-amber-600',
      icon: <AlertTriangle className="w-7 h-7" />,
      confirmBtn: 'bg-amber-600 hover:bg-amber-700 shadow-amber-200 text-white',
      border: 'border-amber-100',
      badge: 'bg-amber-50 text-amber-700 border-amber-200'
    };
  };

  const theme = getTheme();

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
        {/* Backdrop */}
        <Motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={!isLoading ? onClose : undefined}
          className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
        />

        {/* Modal Window */}
        <Motion.div
          initial={{ opacity: 0, scale: 0.95, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 16 }}
          transition={{ duration: 0.2 }}
          className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 z-10"
        >
          {/* Header */}
          <div className="p-6 pb-4 flex items-start justify-between gap-4 border-b border-slate-100">
            <div className="flex items-center gap-3.5">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${theme.iconBg}`}>
                {theme.icon}
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900 tracking-tight">
                  {title || defaultTitle}
                </h3>
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border mt-1 ${theme.badge}`}>
                  {badgeText || (isApprove ? 'Thao tác phê duyệt' : isSuspend ? 'Thao tác đình chỉ' : 'Cảnh báo hệ thống')}
                </span>
              </div>
            </div>

            <button
              disabled={isLoading}
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 space-y-4">
            <div className="bg-slate-50 border border-slate-200/70 p-4 rounded-2xl">
              <p className="text-sm font-bold text-slate-800 leading-relaxed">
                {message || defaultMessage}
              </p>
              {eventName && (
                <p className="text-xs font-semibold text-slate-500 mt-1.5 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0"></span>
                  Sự kiện: <span className="text-slate-900 font-bold">{eventName}</span>
                </p>
              )}
            </div>

            <p className="text-xs text-slate-500 font-medium leading-relaxed">
              {description || (
                isApprove
                  ? 'Sau khi phê duyệt, sự kiện sẽ chính thức được kích hoạt và hiển thị cho người tham dự đăng ký vé trên toàn hệ thống.'
                  : isSuspend
                  ? 'Cảnh báo: Đình chỉ sự kiện sẽ lập tức tạm dừng việc mua vé, ẩn sự kiện khỏi trang khám phá và gửi thông báo kiểm duyệt đến nhà tổ chức.'
                  : 'Vui lòng xác nhận để hoàn tất thao tác này.'
              )}
            </p>
          </div>

          {/* Footer Actions */}
          <div className="p-6 pt-3 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isLoading}
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition-all active:scale-95 disabled:opacity-50 cursor-pointer shadow-sm"
            >
              {cancelText}
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={onConfirm}
              className={`px-6 py-2.5 rounded-xl font-bold text-xs shadow-md transition-all active:scale-95 disabled:opacity-60 cursor-pointer flex items-center gap-2 ${theme.confirmBtn}`}
            >
              {isLoading && (
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
              )}
              <span>{confirmText || defaultConfirmText}</span>
            </button>
          </div>
        </Motion.div>
      </div>
    </AnimatePresence>
  );
};

export default ConfirmActionModal;
