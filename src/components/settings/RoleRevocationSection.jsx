import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  LogOut,
  RotateCcw,
  Send,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/stores/useAuth';
import { upgradeRequestService } from '@/services/core/upgradeRequestService';

const getApiErrorMessage = (error, fallback) =>
  error?.apiError?.message || error?.response?.data?.message || error?.message || fallback;

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('vi-VN');
};

const STATUS_BADGE = {
  PENDING: {
    label: 'Đang chờ duyệt',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
    Icon: Clock,
  },
  APPROVING: {
    label: 'Đang xử lý',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
    Icon: Loader2,
    spin: true,
  },
  APPROVED: {
    label: 'Đã phê duyệt',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Bị từ chối',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: XCircle,
  },
  WITHDRAWN: {
    label: 'Đã rút yêu cầu',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
    Icon: RotateCcw,
  },
};

const RoleRevocationSection = ({ roleLabel = 'đối tác' }) => {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showWithdrawConfirm, setShowWithdrawConfirm] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  const loadLatest = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const latest = await upgradeRequestService.getMyLatestRoleRevocation();
      setRequest(latest ?? null);
    } catch (error) {
      setLoadError(getApiErrorMessage(error, 'Không thể tải trạng thái yêu cầu từ bỏ vai trò.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLatest();
  }, [loadLatest]);

  const handleOpenSubmitConfirm = () => {
    setSubmitError('');
    if (!reason.trim()) {
      const msg = 'Vui lòng nhập lý do từ bỏ vai trò.';
      setFormError(msg);
      toast.error(msg);
      return;
    }
    setFormError('');
    setShowSubmitConfirm(true);
  };

  const handleConfirmSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const created = await upgradeRequestService.submitRoleRevocation(reason.trim());
      setRequest(created);
      setReason('');
      setFormError('');
      setShowSubmitConfirm(false);
      toast.success('Đã gửi yêu cầu từ bỏ vai trò. Ban Quản Trị sẽ xem xét và phản hồi.');
    } catch (error) {
      const msg = getApiErrorMessage(error, 'Không thể gửi yêu cầu từ bỏ vai trò.');
      setSubmitError(msg);
      setShowSubmitConfirm(false);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmWithdraw = async () => {
    if (!request?.id || withdrawing) return;
    setWithdrawing(true);
    setSubmitError('');
    try {
      await upgradeRequestService.withdrawRoleRevocation(request.id);
      setShowWithdrawConfirm(false);
      toast.success('Đã rút yêu cầu từ bỏ vai trò.');
      await loadLatest();
    } catch (error) {
      const msg = getApiErrorMessage(error, 'Không thể rút yêu cầu từ bỏ vai trò.');
      setSubmitError(msg);
      setShowWithdrawConfirm(false);
      toast.error(msg);
    } finally {
      setWithdrawing(false);
    }
  };

  const handleRelogin = async () => {
    try {
      await logout();
    } finally {
      navigate('/login');
    }
  };

  const status = request?.status;
  const badge = status ? STATUS_BADGE[status] : null;
  const canSubmitNew = !request || status === 'REJECTED' || status === 'WITHDRAWN';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-100">
        <div>
          <h3 className="text-lg font-bold text-slate-900">Từ bỏ vai trò {roleLabel}</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Gửi yêu cầu hạ cấp tài khoản về Khách tham dự (ATTENDEE) khi bạn không còn nhu cầu sử dụng vai trò này.
          </p>
        </div>
        {badge && (
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${badge.className}`}
          >
            <badge.Icon className={`w-3.5 h-3.5 ${badge.spin ? 'animate-spin' : ''}`} />
            {badge.label}
          </span>
        )}
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
          Đang tải thông tin yêu cầu từ bỏ vai trò...
        </div>
      ) : loadError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={loadLatest}
            className="px-4 py-2 rounded-xl bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 text-xs font-bold transition cursor-pointer shrink-0"
          >
            Thử lại
          </button>
        </div>
      ) : (
        <>
          {submitError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-2.5 text-xs text-rose-800">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          {/* PENDING / APPROVING */}
          {(status === 'PENDING' || status === 'APPROVING') && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
              <div className="flex items-start gap-3">
                <Info className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs text-slate-700">
                  <p className="font-bold text-slate-900">
                    {status === 'APPROVING'
                      ? 'Yêu cầu của bạn đang được xử lý.'
                      : 'Yêu cầu từ bỏ vai trò của bạn đang chờ Ban Quản Trị xét duyệt.'}
                  </p>
                  <p>
                    Ngày gửi: <span className="font-semibold text-slate-900">{formatDateTime(request.createdAt)}</span>
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1">
                <span className="font-bold text-slate-500 block">Lý do đã gửi:</span>
                <p className="text-slate-800 whitespace-pre-wrap">{request.reason}</p>
              </div>

              {status === 'PENDING' && (
                <div className="flex justify-end pt-2 border-t border-slate-200/80">
                  <button
                    type="button"
                    disabled={withdrawing}
                    onClick={() => setShowWithdrawConfirm(true)}
                    className="px-4 py-2 rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                  >
                    {withdrawing ? 'Đang rút yêu cầu...' : 'Rút yêu cầu'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* APPROVED */}
          {status === 'APPROVED' && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1.5 text-xs text-emerald-950">
                  <p className="font-bold text-sm">Yêu cầu từ bỏ vai trò đã được phê duyệt</p>
                  <p className="leading-relaxed">
                    Tài khoản của bạn đã được chuyển về vai trò <strong>Khách tham dự (ATTENDEE)</strong> và toàn bộ
                    phiên đăng nhập trước đó đã kết thúc. Vui lòng đăng nhập lại để tiếp tục sử dụng tài khoản.
                  </p>
                  {request.reviewedAt && (
                    <p className="text-emerald-800">
                      Thời gian phê duyệt: <span className="font-semibold">{formatDateTime(request.reviewedAt)}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-emerald-200/70">
                <button
                  type="button"
                  onClick={handleRelogin}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Đăng nhập lại
                </button>
              </div>
            </div>
          )}

          {/* REJECTED */}
          {status === 'REJECTED' && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-2 text-xs text-rose-900">
              <div className="flex items-start gap-2.5">
                <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">Yêu cầu từ bỏ vai trò trước đó đã bị từ chối</p>
                  <p>
                    <span className="font-semibold">Ghi chú từ Ban Quản Trị:</span>{' '}
                    {request.adminNote || 'Không có ghi chú.'}
                  </p>
                  {request.reviewedAt && (
                    <p className="text-rose-700">Thời gian xử lý: {formatDateTime(request.reviewedAt)}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* WITHDRAWN */}
          {status === 'WITHDRAWN' && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex items-start gap-2.5 text-xs text-slate-700">
              <RotateCcw className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <span>Bạn đã rút yêu cầu trước đó. Bạn có thể gửi yêu cầu mới bên dưới nếu cần.</span>
            </div>
          )}

          {/* SUBMIT FORM */}
          {canSubmitNew && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-3 text-xs text-amber-950">
                <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1 leading-relaxed">
                  <p className="font-bold">Lưu ý quan trọng trước khi từ bỏ vai trò:</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    <li>Khi được phê duyệt, tài khoản sẽ trở về vai trò Khách tham dự (ATTENDEE).</li>
                    <li>Tất cả phiên đăng nhập hiện tại sẽ kết thúc và bạn cần đăng nhập lại.</li>
                    <li>
                      Các nghĩa vụ đang mở (sự kiện chưa hoàn tất, đơn đặt dịch vụ chưa kết thúc, số dư hoặc giao dịch
                      đang xử lý) sẽ chặn phê duyệt cho đến khi được hoàn tất.
                    </li>
                  </ul>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="role-revocation-reason" className="text-xs font-bold text-slate-700">
                  Lý do từ bỏ vai trò <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="role-revocation-reason"
                  rows={4}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    if (formError && e.target.value.trim()) {
                      setFormError('');
                    }
                  }}
                  placeholder="Vui lòng nêu rõ lý do bạn muốn từ bỏ vai trò hiện tại..."
                  className={`w-full rounded-xl border bg-slate-50 px-4 py-3 text-sm outline-none focus:bg-white transition ${
                    formError
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-200 focus:border-indigo-600'
                  }`}
                />
                {formError && <p className="text-xs font-semibold text-rose-600">{formError}</p>}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleOpenSubmitConfirm}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-xs shadow-md shadow-rose-500/20 transition cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Gửi yêu cầu từ bỏ vai trò
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* CONFIRM SUBMIT DIALOG */}
      {showSubmitConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="revocation-confirm-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h4 id="revocation-confirm-title" className="text-base font-bold text-slate-900">
                  Xác nhận gửi yêu cầu từ bỏ vai trò
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(false)}
                disabled={submitting}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
              <p>Khi yêu cầu của bạn được Ban Quản Trị phê duyệt:</p>
              <ul className="list-disc pl-4 space-y-1 text-slate-700">
                <li>
                  Tài khoản sẽ quay về vai trò <strong>Khách tham dự (ATTENDEE)</strong>.
                </li>
                <li>
                  <strong>Tất cả phiên đăng nhập sẽ kết thúc</strong> và bạn phải đăng nhập lại.
                </li>
                <li>
                  Nếu vẫn còn <strong>nghĩa vụ đang mở</strong> (sự kiện, đặt dịch vụ hoặc thanh toán chưa hoàn tất),
                  hệ thống sẽ <strong>chặn phê duyệt</strong>.
                </li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowSubmitConfirm(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmSubmit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Xác nhận gửi yêu cầu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM WITHDRAW DIALOG */}
      {showWithdrawConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="revocation-withdraw-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h4 id="revocation-withdraw-title" className="text-base font-bold text-slate-900">
                Xác nhận rút yêu cầu
              </h4>
              <button
                type="button"
                onClick={() => setShowWithdrawConfirm(false)}
                disabled={withdrawing}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Bạn có chắc chắn muốn rút yêu cầu từ bỏ vai trò đang chờ duyệt này không?
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={withdrawing}
                onClick={() => setShowWithdrawConfirm(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={withdrawing}
                onClick={handleConfirmWithdraw}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer"
              >
                {withdrawing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Rút yêu cầu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RoleRevocationSection;
