import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Landmark,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  ArrowLeft,
  Building2,
  User,
  CreditCard,
  Info,
  Clock
} from 'lucide-react';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { financeService } from '@/services/organizer/financeService';

const POPULAR_BANKS = [
  { id: 'VCB', name: 'Vietcombank (Ngoại thương Việt Nam)' },
  { id: 'MB', name: 'MB Bank (Quân đội)' },
  { id: 'TCB', name: 'Techcombank (Kỹ thương)' },
  { id: 'BIDV', name: 'BIDV (Đầu tư và Phát triển VN)' },
  { id: 'VPB', name: 'VPBank (Việt Nam Thịnh Vượng)' },
  { id: 'ACB', name: 'ACB (Á Châu)' },
  { id: 'TPB', name: 'TPBank (Tiên Phong)' },
  { id: 'AGR', name: 'Agribank (Nông nghiệp & PTNT)' },
];

const formatCurrency = (value) => {
  if (value === undefined || value === null) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
};

const WithdrawalModal = ({ isOpen, onClose, availableBalance = 0, onSuccess }) => {
  const [step, setStep] = useState(1); // 1: Input, 2: Review, 3: Success
  const [amount, setAmount] = useState('');
  const [bankName, setBankName] = useState(POPULAR_BANKS[0].name);
  const [bankAccount, setBankAccount] = useState('');
  const [accountOwner, setAccountOwner] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [withdrawalResult, setWithdrawalResult] = useState(null);

  if (!isOpen) return null;

  const numAmount = Number(amount) || 0;
  const numBalance = Number(availableBalance) || 0;

  const handleNextToReview = () => {
    setError('');
    if (numBalance <= 0) {
      setError('Số dư khả dụng hiện tại là 0đ. Vui lòng chờ Admin giải phóng tiền ký quỹ (Escrow) để rút tiền.');
      return;
    }
    if (numAmount < 10000) {
      setError('Số tiền rút tối thiểu là 10.000 ₫.');
      return;
    }
    if (numAmount > numBalance) {
      setError(`Số tiền rút không được vượt quá số dư khả dụng (${formatCurrency(numBalance)}).`);
      return;
    }
    if (!bankName.trim()) {
      setError('Vui lòng chọn ngân hàng nhận tiền.');
      return;
    }
    if (!bankAccount.trim()) {
      setError('Vui lòng nhập số tài khoản ngân hàng.');
      return;
    }
    if (!accountOwner.trim()) {
      setError('Vui lòng nhập tên chủ tài khoản nhận.');
      return;
    }
    setStep(2);
  };

  const handleConfirmSubmit = async () => {
    try {
      setLoading(true);
      setError('');
      const payload = {
        amount: numAmount,
        bankName: bankName.trim(),
        bankAccount: bankAccount.trim(),
        accountOwner: accountOwner.trim().toUpperCase()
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
    setBankAccount('');
    setAccountOwner('');
    setError('');
    setWithdrawalResult(null);
    onClose();
  };

  const modalContent = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
      <Motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-[32px] shadow-2xl overflow-hidden flex flex-col border border-slate-100 dark:border-slate-800"
      >
        {/* Header */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 dark:bg-indigo-950/60 rounded-xl text-indigo-600 dark:text-indigo-400">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">Yêu cầu rút tiền</h2>
              <p className="text-xs text-slate-400">Rút doanh thu khả dụng về tài khoản ngân hàng</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Bar */}
        {step < 3 && (
          <div className="flex justify-center px-8 pt-5 pb-3">
            <div className="flex items-center w-full max-w-[260px]">
              {[1, 2].map((i) => (
                <React.Fragment key={i}>
                  <div className="relative flex flex-col items-center">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all z-10 ${
                        step >= i
                          ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                      }`}
                    >
                      {i}
                    </div>
                    <span
                      className={`text-[10px] font-bold mt-1 whitespace-nowrap ${
                        step >= i ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
                      }`}
                    >
                      {i === 1 ? 'Thông tin rút' : 'Xác nhận lệnh'}
                    </span>
                  </div>
                  {i === 1 && (
                    <div className="flex-1 h-0.5 bg-slate-100 dark:bg-slate-800 mx-2 mb-3 rounded-full overflow-hidden">
                      <div
                        className={`h-full bg-indigo-600 transition-all duration-300 ${
                          step > 1 ? 'w-full' : 'w-0'
                        }`}
                      />
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>
        )}

        {/* Error Notification */}
        {error && (
          <div className="mx-6 mt-3 p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-2xl flex items-start gap-2.5 text-rose-700 dark:text-rose-300 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1 leading-relaxed">{error}</div>
          </div>
        )}

        {/* Body Content */}
        <div className="p-6 overflow-y-auto max-h-[65vh]">
          <AnimatePresence mode="wait">
            {/* STEP 1: INPUT FORM */}
            {step === 1 && (
              <Motion.div
                key="step1"
                initial={{ opacity: 0, x: 15 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -15 }}
                className="space-y-5"
              >
                {/* Available Balance Box */}
                <div className="bg-gradient-to-r from-slate-50 to-indigo-50/40 dark:from-slate-800/80 dark:to-indigo-950/30 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Số dư khả dụng</p>
                    <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                      {formatCurrency(availableBalance)}
                    </p>
                  </div>
                  {numBalance <= 0 && (
                    <span className="text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 px-2.5 py-1 rounded-lg">
                      Đang giữ trong Escrow
                    </span>
                  )}
                </div>

                {numBalance <= 0 && (
                  <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/40 rounded-2xl flex gap-2.5 text-xs text-amber-800 dark:text-amber-300 font-medium">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <p className="leading-relaxed">
                      Tiền bán vé sự kiện của bạn đang được khóa trong ký quỹ (Escrow) để bảo chứng. Sau khi sự kiện diễn ra thành công, Admin sẽ giải phóng tiền vào số dư khả dụng để rút.
                    </p>
                  </div>
                )}

                {/* Amount Input */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Số tiền cần rút (₫) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      placeholder="Tối thiểu 10.000"
                      min="10000"
                      max={numBalance}
                      className="w-full pl-4 pr-14 py-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 rounded-2xl text-base font-extrabold outline-none transition-all dark:text-white font-mono"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 font-bold text-xs text-slate-400">
                      VND
                    </span>
                  </div>

                  {/* Quick percentage buttons */}
                  {numBalance > 0 && (
                    <div className="flex gap-2 pt-1">
                      {[0.25, 0.5, 1].map((pct) => {
                        const calculated = Math.floor(numBalance * pct);
                        return (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setAmount(String(calculated))}
                            className="px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg text-[11px] font-bold text-slate-600 dark:text-slate-300 transition"
                          >
                            {pct === 1 ? 'Tất cả' : `${pct * 100}%`}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Bank Select */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Ngân hàng thụ hưởng <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 rounded-2xl text-xs font-bold outline-none transition-all dark:text-white appearance-none"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                    >
                      {POPULAR_BANKS.map((b) => (
                        <option key={b.id} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    <Building2 className="w-4 h-4 absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                </div>

                {/* Bank Account */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Số tài khoản ngân hàng <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="VD: 1023940129"
                      className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 rounded-2xl text-xs font-bold outline-none transition-all dark:text-white font-mono"
                      value={bankAccount}
                      onChange={(e) => setBankAccount(e.target.value.replace(/\D/g, ''))}
                    />
                    <CreditCard className="w-4 h-4 absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                </div>

                {/* Account Owner */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Tên chủ tài khoản (viết hoa không dấu) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="VD: NGUYEN VAN A"
                      className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 rounded-2xl text-xs font-bold outline-none transition-all dark:text-white uppercase font-mono"
                      value={accountOwner}
                      onChange={(e) => setAccountOwner(e.target.value.toUpperCase())}
                    />
                    <User className="w-4 h-4 absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                </div>
              </Motion.div>
            )}

            {/* STEP 2: REVIEW ORDER */}
            {step === 2 && (
              <Motion.div
                key="step2"
                initial={{ opacity: 0, x: 15 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -15 }}
                className="space-y-5"
              >
                <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/60 dark:border-slate-700 space-y-3.5 text-xs">
                  <div className="flex justify-between items-center pb-2.5 border-b border-slate-200 dark:border-slate-700">
                    <span className="text-slate-400 font-medium">Số tiền yêu cầu rút</span>
                    <span className="text-lg font-black text-indigo-600 dark:text-indigo-400 font-mono">
                      {formatCurrency(numAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 font-medium">Phí giao dịch rút</span>
                    <span className="font-bold text-emerald-600">Miễn phí (0 ₫)</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 font-medium">Thực nhận dự kiến</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {formatCurrency(numAmount)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Ngân hàng:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200 text-right max-w-[200px] truncate">
                        {bankName}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Số tài khoản:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                        {bankAccount}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Chủ tài khoản:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200 uppercase">
                        {accountOwner}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 bg-indigo-50 dark:bg-indigo-950/40 rounded-2xl border border-indigo-100 dark:border-indigo-900/50 flex gap-2.5 text-xs text-indigo-700 dark:text-indigo-300">
                  <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    Yêu cầu sẽ được bộ phận tài chính Prestige Planner đối soát và phê duyệt chuyển khoản trong vòng 24 giờ làm việc.
                  </p>
                </div>
              </Motion.div>
            )}

            {/* STEP 3: SUCCESS */}
            {step === 3 && (
              <Motion.div
                key="step3"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="py-6 text-center space-y-5"
              >
                <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-emerald-100 dark:shadow-none">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-xl font-black text-slate-900 dark:text-white">
                    Lệnh rút tiền đã được tạo!
                  </h3>
                  <p className="text-slate-500 dark:text-slate-400 text-xs max-w-xs mx-auto">
                    Yêu cầu rút <strong>{formatCurrency(numAmount)}</strong> của bạn đã được ghi nhận vào sổ cái và đang chờ Admin duyệt.
                  </p>
                </div>

                {withdrawalResult && (
                  <div className="bg-slate-50 dark:bg-slate-800/70 p-4 rounded-2xl text-xs space-y-1.5 text-left border border-slate-100 dark:border-slate-800">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Mã lệnh:</span>
                      <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        #{String(withdrawalResult.id).substring(0, 8).toUpperCase()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Trạng thái:</span>
                      <span className="font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded text-[10px]">
                        {withdrawalResult.status || 'PENDING'}
                      </span>
                    </div>
                  </div>
                )}
              </Motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Buttons */}
        <div className="p-6 pt-3 border-t border-slate-100 dark:border-slate-800 flex gap-3">
          {step === 1 && (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold rounded-2xl text-xs transition"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={numBalance <= 0 || !amount || !bankAccount || !accountOwner}
                onClick={handleNextToReview}
                className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black rounded-2xl text-xs transition shadow-lg shadow-indigo-100 dark:shadow-none flex items-center justify-center gap-1.5"
              >
                Tiếp tục
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={() => setStep(1)}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold rounded-2xl text-xs transition flex items-center justify-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Quay lại
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleConfirmSubmit}
                className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black rounded-2xl text-xs transition shadow-lg shadow-emerald-100 dark:shadow-none flex items-center justify-center gap-1.5"
              >
                {loading ? 'Đang gửi...' : 'Xác nhận rút tiền'}
              </button>
            </>
          )}

          {step === 3 && (
            <button
              type="button"
              onClick={handleClose}
              className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-2xl text-xs transition shadow-lg shadow-indigo-100 dark:shadow-none"
            >
              Đóng và cập nhật số dư
            </button>
          )}
        </div>
      </Motion.div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default WithdrawalModal;
