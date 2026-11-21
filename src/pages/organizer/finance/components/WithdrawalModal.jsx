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
import { financeService } from '@/services/organizer/financeService';

const formatCurrency = (value) => {
  if (value === undefined || value === null) return '0 đ';
  const num = Number(value) || 0;
  return `${num.toLocaleString('vi-VN')} đ`;
};

const DEFAULT_ORGANIZER_BANK = {
  bankName: 'Vietcombank - Ngân hàng Ngoại thương Việt Nam',
  bankAccount: '0071001234567',
  bankOwner: 'NHÀ TỔ CHỨC PRESTIGE PLANNER'
};

const WithdrawalModal = ({
  isOpen,
  onClose,
  availableBalance = 0,
  defaultBank = null,
  onSuccess
}) => {
  const [step, setStep] = useState(1); // 1: Input, 2: Review, 3: Success
  const [amount, setAmount] = useState('');
  const [bankName, setBankName] = useState(DEFAULT_ORGANIZER_BANK.bankName);
  const [bankAccount, setBankAccount] = useState(DEFAULT_ORGANIZER_BANK.bankAccount);
  const [bankOwner, setBankOwner] = useState(DEFAULT_ORGANIZER_BANK.bankOwner);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [withdrawalResult, setWithdrawalResult] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setStep(1);
      setAmount('');
      setError('');
      return;
    }

    if (defaultBank) {
      setBankName(defaultBank.bankName || DEFAULT_ORGANIZER_BANK.bankName);
      setBankAccount(defaultBank.accountNumber || defaultBank.bankAccount || DEFAULT_ORGANIZER_BANK.bankAccount);
      setBankOwner((defaultBank.accountHolder || defaultBank.bankOwner || DEFAULT_ORGANIZER_BANK.bankOwner).toUpperCase());
    } else {
      financeService.getBankAccount()
        .then((res) => {
          const data = res.data || {};
          if (data.bankName && data.bankAccount && data.bankOwner) {
            setBankName(data.bankName);
            setBankAccount(data.bankAccount);
            setBankOwner(data.bankOwner.toUpperCase());
          } else {
            setBankName(DEFAULT_ORGANIZER_BANK.bankName);
            setBankAccount(DEFAULT_ORGANIZER_BANK.bankAccount);
            setBankOwner(DEFAULT_ORGANIZER_BANK.bankOwner);
          }
        })
        .catch(() => {
          setBankName(DEFAULT_ORGANIZER_BANK.bankName);
          setBankAccount(DEFAULT_ORGANIZER_BANK.bankAccount);
          setBankOwner(DEFAULT_ORGANIZER_BANK.bankOwner);
        });
    }
  }, [isOpen, defaultBank]);

  if (!isOpen) return null;

  const numAmount = Number(amount) || 0;
  const numBalance = Number(availableBalance) || 0;

  const handleNextToReview = () => {
    setError('');
    if (numBalance <= 0) {
      setError('Số dư khả dụng hiện tại là 0 đ. Vui lòng chờ giải phóng tiền ký quỹ để rút.');
      return;
    }
    if (numAmount < 10000) {
      setError('Số tiền rút tối thiểu là 10.000 đ.');
      return;
    }
    if (numAmount > numBalance) {
      setError(`Số tiền rút không được vượt quá số dư khả dụng (${formatCurrency(numBalance)}).`);
      return;
    }
    setStep(2);
  };

  const handleConfirmSubmit = async () => {
    try {
      setLoading(true);
      setError('');
      const cleanBankName = bankName.trim();
      const cleanBankAccount = bankAccount.trim();
      const cleanBankOwner = bankOwner.trim().toUpperCase();

      const payload = {
        amount: numAmount,
        bankName: cleanBankName,
        bankAccount: cleanBankAccount,
        accountOwner: cleanBankOwner
      };
      const response = await financeService.createWithdrawal(payload);
      setWithdrawalResult(response.data);
      setStep(3);
      if (onSuccess) {
        onSuccess(response.data);
      }
    } catch (err) {
      console.error('Withdrawal failed:', err);
      const msg = err.response?.data?.message || err.message || 'Không thể tạo yêu cầu rút tiền. Vui lòng thử lại sau.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setStep(1);
    setAmount('');
    setError('');
    setWithdrawalResult(null);
    onClose();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative flex w-full max-w-xl max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/60 p-2 text-indigo-600 dark:text-indigo-400">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {step === 3 ? 'Gửi yêu cầu thành công' : 'Rút tiền về tài khoản ngân hàng'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {step === 1 && 'Bước 1: Nhập số tiền & xác nhận thông tin'}
                {step === 2 && 'Bước 2: Kiểm tra lại thông tin lệnh rút'}
                {step === 3 && 'Lệnh rút tiền đã được tiếp nhận'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-800 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* BƯỚC 1: NHẬP SỐ TIỀN & XÁC NHẬN TÀI KHOẢN */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Thẻ số dư khả dụng */}
              <div className="rounded-none border border-indigo-100 dark:border-indigo-950/60 bg-indigo-50/50 dark:bg-indigo-950/30 p-4 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 block">Số dư ví khả dụng:</span>
                  <span className="text-xl font-black text-indigo-600 dark:text-indigo-400">{formatCurrency(numBalance)}</span>
                </div>
                {numBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmount(String(numBalance))}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 transition cursor-pointer"
                  >
                    Rút toàn bộ
                  </button>
                )}
              </div>

              {numBalance <= 0 && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300 font-medium flex gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    Doanh thu vé đang được bảo chứng qua quỹ ký quỹ (Escrow). Tiền sẽ được giải phóng vào số dư khả dụng sau khi sự kiện hoàn thành.
                  </span>
                </div>
              )}

              {/* Ô nhập số tiền */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Số tiền muốn rút (đ) <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="10000"
                    max={numBalance}
                    step="10000"
                    placeholder="Tối thiểu 10.000 đ"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    VND
                  </span>
                </div>
                {numAmount > 0 && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-medium">
                    Bằng chữ: <span className="text-slate-800 dark:text-slate-200 font-bold">{formatCurrency(numAmount)}</span>
                  </p>
                )}
              </div>

              {/* Thông tin tài khoản thụ hưởng setup sẵn KYC */}
              <div className="rounded-none border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Tài khoản ngân hàng thụ hưởng
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    <ShieldCheck className="h-3 w-3" /> Đã xác thực KYC
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Ngân hàng:</span>
                    <strong className="text-slate-900 dark:text-white text-right max-w-[280px] truncate">{bankName}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Số tài khoản:</span>
                    <strong className="font-mono text-slate-900 dark:text-white">{bankAccount}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Chủ tài khoản:</span>
                    <strong className="text-slate-900 dark:text-white uppercase">{bankOwner}</strong>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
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
              <div className="rounded-none border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 p-4 text-center">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 block">Số tiền yêu cầu rút:</span>
                <span className="text-2xl font-black text-slate-900 dark:text-white">{formatCurrency(numAmount)}</span>
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold block mt-1">Phí rút tiền: 0 đ (Miễn phí)</span>
              </div>

              <div className="rounded-none border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-4 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-700">
                  <span className="text-slate-500 dark:text-slate-400">Người nhận:</span>
                  <strong className="text-slate-900 dark:text-white uppercase">{bankOwner}</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-700">
                  <span className="text-slate-500 dark:text-slate-400">Số tài khoản:</span>
                  <strong className="font-mono text-slate-900 dark:text-white">{bankAccount}</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-700">
                  <span className="text-slate-500 dark:text-slate-400">Ngân hàng:</span>
                  <strong className="text-slate-900 dark:text-white">{bankName}</strong>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500 dark:text-slate-400">Số dư sau khi rút:</span>
                  <strong className="text-indigo-600 dark:text-indigo-400 font-bold">{formatCurrency(numBalance - numAmount)}</strong>
                </div>
              </div>
            </div>
          )}

          {/* BƯỚC 3: THÀNH CÔNG */}
          {step === 3 && (
            <div className="py-4 text-center space-y-3">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h4 className="text-lg font-bold text-slate-900 dark:text-white">Đã gửi yêu cầu rút tiền!</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                Mã yêu cầu <strong className="font-mono text-slate-900 dark:text-white">#{String(withdrawalResult?.id || '').substring(0, 8).toUpperCase()}</strong> trị giá{' '}
                <strong className="text-slate-900 dark:text-white">{formatCurrency(withdrawalResult?.amount || numAmount)}</strong> đã được ghi nhận. Admin sàn sẽ kiểm duyệt và chuyển khoản vào tài khoản ngân hàng của bạn.
              </p>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-6 py-4 shrink-0">
          {step === 1 && (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleNextToReview}
                disabled={numBalance <= 0 || !numAmount || numAmount <= 0}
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
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Quay lại</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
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
              onClick={handleClose}
              className="w-full rounded-md bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 transition cursor-pointer"
            >
              Hoàn tất & Đóng
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default WithdrawalModal;
