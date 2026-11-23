import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Landmark,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  ArrowLeft,
  Info,
  Loader2,
  ShieldCheck
} from 'lucide-react';
import { vendorFinanceService } from '@/services/vendor/vendorFinanceService';
import { userService } from '@/services/core/userService';

const formatCurrency = (value) => {
  if (value === undefined || value === null) return '0 đ';
  const num = Number(value) || 0;
  return `${num.toLocaleString('vi-VN')} đ`;
};

export const VendorWithdrawalModal = ({
  isOpen,
  onClose,
  availableBalance = 0,
  defaultBank = null,
  onSuccess
}) => {
  const [step, setStep] = useState(1); // 1: Input, 2: Review, 3: Success
  const [amount, setAmount] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [bankOwner, setBankOwner] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [withdrawalResult, setWithdrawalResult] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setStep(1);
      setAmount('');
      setError('');
      setWithdrawalResult(null);
      return;
    }

    let cancelled = false;

    const applyBankData = (bank) => {
      setBankName(bank?.bankName || '');
      setBankAccount(bank?.bankAccount || bank?.accountNumber || '');
      setBankOwner((bank?.bankOwner || bank?.accountOwner || bank?.accountHolder || '').toUpperCase());
    };

    if (defaultBank && (defaultBank.bankName || defaultBank.bankAccount || defaultBank.accountNumber)) {
      applyBankData(defaultBank);
      return undefined;
    }

    userService
      .getBankAccount()
      .then((res) => {
        if (!cancelled) {
          applyBankData(res.data || {});
        }
      })
      .catch(() => {
        if (!cancelled) {
          applyBankData(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, defaultBank]);

  if (!isOpen) return null;

  const numAmount = Number(amount) || 0;
  const numBalance = Number(availableBalance) || 0;

  const validateStep1 = () => {
    setError('');
    if (!numAmount || numAmount <= 0) {
      setError('Vui lòng nhập số tiền hợp lệ');
      return false;
    }
    if (numAmount < 50000) {
      setError('Số tiền rút tối thiểu là 50.000 đ');
      return false;
    }
    if (numAmount > numBalance) {
      setError('Số tiền yêu cầu vượt quá số dư khả dụng hiện tại');
      return false;
    }
    if (!bankName.trim() || !bankAccount.trim() || !bankOwner.trim()) {
      setError('Vui lòng kiểm tra đầy đủ thông tin tài khoản ngân hàng thụ hưởng');
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (validateStep1()) {
      setStep(2);
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError('');

    try {
      const payload = {
        amount: numAmount,
        bankName: bankName.trim(),
        bankAccount: bankAccount.trim(),
        accountOwner: bankOwner.trim().toUpperCase()
      };
      const res = await vendorFinanceService.createWithdrawal(payload);
      const created = res.data;

      setWithdrawalResult(created);
      setStep(3);
      if (onSuccess) {
        onSuccess(created);
      }
    } catch (err) {
      const msg =
        err?.apiError?.message ||
        err?.response?.data?.message ||
        err?.message ||
        'Không thể tạo yêu cầu rút tiền. Vui lòng thử lại.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative flex w-full max-w-xl max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {step === 3 ? 'Gửi yêu cầu thành công' : 'Rút tiền về tài khoản ngân hàng'}
              </h3>
              <p className="text-xs text-slate-500">
                {step === 1 && 'Bước 1: Nhập số tiền & xác nhận thông tin'}
                {step === 2 && 'Bước 2: Kiểm tra lại thông tin lệnh rút'}
                {step === 3 && 'Lệnh rút tiền đã được tiếp nhận'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* BƯỚC 1: NHẬP SỐ TIỀN & XÁC NHẬN TÀI KHOẢN */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Thẻ số dư khả dụng */}
              <div className="rounded-none border border-indigo-100 bg-indigo-50/50 p-4 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-600 block">Số dư ví khả dụng:</span>
                  <span className="text-xl font-black text-indigo-600">{formatCurrency(numBalance)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAmount(String(numBalance))}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 transition cursor-pointer"
                >
                  Rút toàn bộ
                </button>
              </div>

              {/* Ô nhập số tiền */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Số tiền muốn rút (đ) <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="50000"
                    step="10000"
                    placeholder="Tối thiểu 50.000 đ"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    VND
                  </span>
                </div>
                {numAmount > 0 && (
                  <p className="mt-1 text-xs text-slate-500 font-medium">
                    Bằng chữ: <span className="text-slate-800 font-bold">{formatCurrency(numAmount)}</span>
                  </p>
                )}
              </div>

              {/* Thông tin tài khoản thụ hưởng */}
              <div className="rounded-none border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Tài khoản ngân hàng thụ hưởng
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                    <ShieldCheck className="h-3 w-3" /> Đã xác thực KYC
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Ngân hàng:</span>
                    <strong className="text-slate-900 text-right">{bankName}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Số tài khoản:</span>
                    <strong className="font-mono text-slate-900">{bankAccount}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Chủ tài khoản:</span>
                    <strong className="text-slate-900 uppercase">{bankOwner}</strong>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 text-[11px] text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-100">
                <Info className="h-4 w-4 shrink-0 text-indigo-500 mt-0.5" />
                <span>
                  Yêu cầu rút tiền sẽ được Admin sàn đối soát và chuyển khoản trong vòng 24 giờ làm việc. Chứng từ ủy nhiệm chi sẽ được lưu kèm mã giao dịch.
                </span>
              </div>
            </div>
          )}

          {/* BƯỚC 2: XÁC NHẬN LỆNH RÚT */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="rounded-none border border-amber-200 bg-amber-50/60 p-4 text-center">
                <span className="text-xs font-semibold text-slate-600 block">Số tiền yêu cầu rút:</span>
                <span className="text-2xl font-black text-slate-900">{formatCurrency(numAmount)}</span>
                <span className="text-xs text-emerald-600 font-bold block mt-1">Phí rút tiền: 0 đ (Miễn phí)</span>
              </div>

              <div className="rounded-none border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Người nhận:</span>
                  <strong className="text-slate-900 uppercase">{bankOwner}</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Số tài khoản:</span>
                  <strong className="font-mono text-slate-900">{bankAccount}</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Ngân hàng:</span>
                  <strong className="text-slate-900">{bankName}</strong>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Số dư sau khi rút:</span>
                  <strong className="text-indigo-600 font-bold">{formatCurrency(numBalance - numAmount)}</strong>
                </div>
              </div>
            </div>
          )}

          {/* BƯỚC 3: THÀNH CÔNG */}
          {step === 3 && (
            <div className="py-4 text-center space-y-3">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h4 className="text-lg font-bold text-slate-900">Đã gửi yêu cầu rút tiền!</h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                Mã yêu cầu <strong className="font-mono text-slate-900">{withdrawalResult?.id}</strong> trị giá{' '}
                <strong className="text-slate-900">{formatCurrency(withdrawalResult?.amount)}</strong> đã được ghi nhận. Admin sàn sẽ kiểm duyệt và chuyển khoản vào tài khoản ngân hàng của bạn.
              </p>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-6 py-4 shrink-0">
          {step === 1 && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleNext}
                disabled={!numAmount || numAmount <= 0}
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50 transition cursor-pointer"
              >
                <span>Tiếp tục</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Quay lại</span>
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Đang xử lý...</span>
                  </>
                ) : (
                  <span>Xác nhận rút tiền</span>
                )}
              </button>
            </>
          )}

          {step === 3 && (
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-md bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 transition cursor-pointer"
            >
              Hoàn tất & Đóng
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default VendorWithdrawalModal;
