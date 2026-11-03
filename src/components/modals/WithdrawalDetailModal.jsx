import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Wallet,
  Building2,
  CreditCard,
  User,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Copy,
  Check,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Upload,
  FileCheck
} from 'lucide-react';
import { financeService } from '@/services/organizer/financeService';

const formatCurrency = (val) => {
  if (val === undefined || val === null) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
};

const formatDateTime = (dateStr) => {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
};

const WithdrawalDetailModal = ({
  isOpen,
  onClose,
  withdrawal,
  role = 'admin', // 'admin' | 'organizer'
  onProofUploaded
}) => {
  const [proofUrl, setProofUrl] = useState(null);
  const [proofType, setProofType] = useState('');
  const [loadingProof, setLoadingProof] = useState(false);
  const [proofError, setProofError] = useState('');
  const [copiedFT, setCopiedFT] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  // Clean up object URL when closing or changing withdrawal
  const cleanupProofUrl = useCallback(() => {
    if (proofUrl) {
      window.URL.revokeObjectURL(proofUrl);
      setProofUrl(null);
    }
  }, [proofUrl]);

  // Load proof blob from backend
  const loadProof = useCallback(async (withdrawalId) => {
    if (!withdrawalId) return;
    try {
      setLoadingProof(true);
      setProofError('');

      const fetchPromise = role === 'organizer'
        ? financeService.getWithdrawalProof(withdrawalId)
        : financeService.getAdminWithdrawalProof(withdrawalId);

      const response = await fetchPromise;
      const rawType = response.headers?.['content-type'] || response.headers?.get?.('content-type') || response.data?.type || '';
      const type = rawType.toLowerCase();
      setProofType(type);

      const blob = new Blob([response.data], { type: type || 'application/octet-stream' });
      const url = window.URL.createObjectURL(blob);
      setProofUrl(url);
    } catch (err) {
      console.error('Failed to load proof:', err);
      setProofError('Không thể tải chứng từ để xem trước.');
    } finally {
      setLoadingProof(false);
    }
  }, [role]);

  useEffect(() => {
    if (isOpen && withdrawal?.hasProof) {
      loadProof(withdrawal.id);
    } else {
      cleanupProofUrl();
      setProofType('');
      setProofError('');
    }

    return () => {
      cleanupProofUrl();
    };
  }, [isOpen, withdrawal?.id, withdrawal?.hasProof, loadProof, cleanupProofUrl]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !withdrawal) return null;

  const handleCopy = (text, type) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    if (type === 'ft') {
      setCopiedFT(true);
      setTimeout(() => setCopiedFT(false), 2000);
    } else if (type === 'account') {
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2000);
    } else if (type === 'id') {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const handleDownloadProof = () => {
    if (!proofUrl && !withdrawal.hasProof) return;
    const extension = proofType.includes('png') ? 'png' : proofType.includes('jpeg') ? 'jpg' : 'pdf';
    const link = document.createElement('a');
    link.href = proofUrl;
    link.download = `chung-tu-${String(withdrawal.id).substring(0, 8)}.${extension}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleUploadProof = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setUploadError('');
    if (!file) return;

    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      setUploadError('Chứng từ phải có dung lượng từ 1 byte đến 5 MB.');
      return;
    }
    if (!/\.(png|jpe?g|pdf)$/i.test(file.name)) {
      setUploadError('Chỉ hỗ trợ file chứng từ PNG, JPEG hoặc PDF.');
      return;
    }

    try {
      setUploading(true);
      await financeService.uploadWithdrawalProof(withdrawal.id, file);
      if (onProofUploaded) {
        await onProofUploaded(withdrawal.id);
      }
      // Reload proof preview
      await loadProof(withdrawal.id);
    } catch (err) {
      setUploadError(err.apiError?.message || err.response?.data?.message || 'Không thể tải chứng từ lên.');
    } finally {
      setUploading(false);
    }
  };

  const isPdf = proofType.includes('pdf');
  const isImage = proofType.includes('image') || proofType.includes('png') || proofType.includes('jpeg') || proofType.includes('jpg');

  const modalContent = (
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-sm overflow-y-auto">
        {/* Backdrop click */}
        <div className="fixed inset-0" onClick={onClose} />

        <Motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          className="relative bg-white dark:bg-slate-900 rounded-3xl w-full max-w-4xl shadow-2xl border border-slate-100 dark:border-slate-800 flex flex-col max-h-[92vh] overflow-hidden z-10"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-black text-slate-900 dark:text-white text-base">
                    Chi tiết Lệnh Rút Tiền
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                      withdrawal.status === 'COMPLETED'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : withdrawal.status === 'PROCESSING'
                        ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                        : withdrawal.status === 'REJECTED'
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                    }`}
                  >
                    {withdrawal.status === 'COMPLETED'
                      ? 'Đã chuyển tiền'
                      : withdrawal.status === 'PROCESSING'
                      ? 'Đang chuyển'
                      : withdrawal.status === 'REJECTED'
                      ? 'Bị từ chối'
                      : 'Chờ duyệt'}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    #{String(withdrawal.id).substring(0, 8).toUpperCase()}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-[11px] text-slate-400">
                    {formatDateTime(withdrawal.requestedAt)}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
              title="Đóng (ESC)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Modal Body: 2 Columns */}
          <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Column 1: Financial & Bank Details */}
            <div className="lg:col-span-5 space-y-4">
              {/* Amount Card */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50/80 via-white to-slate-50 dark:from-slate-800/60 dark:via-slate-800/40 dark:to-slate-800/20 border border-indigo-100/80 dark:border-slate-700">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Số tiền yêu cầu giải ngân
                </span>
                <span className="text-2xl font-black font-mono text-indigo-600 dark:text-indigo-400 block mt-1">
                  {formatCurrency(withdrawal.amount)}
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {withdrawal.status === 'COMPLETED'
                    ? 'Khoản tiền đã được hạch toán và chuyển tới tài khoản ngân hàng thụ hưởng.'
                    : withdrawal.status === 'REJECTED'
                    ? 'Yêu cầu bị từ chối. Số tiền đã được hoàn lại ví khả dụng.'
                    : 'Yêu cầu đang trong quy trình đối soát và xử lý giải ngân.'}
                </p>
              </div>

              {/* Bank Account Info Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <Building2 className="w-4 h-4 text-slate-400" />
                  <span>Tài khoản nhận tiền</span>
                </div>

                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Ngân hàng</span>
                    <span className="font-bold text-slate-900 dark:text-white block mt-0.5">
                      {withdrawal.bankName || '--'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Số tài khoản</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                        {withdrawal.bankAccount || '--'}
                      </span>
                    </div>
                    {withdrawal.bankAccount && (
                      <button
                        type="button"
                        onClick={() => handleCopy(withdrawal.bankAccount, 'account')}
                        className="px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition flex items-center gap-1 cursor-pointer"
                        title="Sao chép số tài khoản"
                      >
                        {copiedAccount ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedAccount ? 'Đã sao chép' : 'Sao chép'}
                      </button>
                    )}
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Chủ tài khoản</span>
                    <span className="font-bold uppercase text-slate-800 dark:text-slate-200 block mt-0.5">
                      {withdrawal.accountOwner || '--'}
                    </span>
                  </div>
                </div>
              </div>

              {/* FT Code (Bank Reference) Card */}
              <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-black text-indigo-600 dark:text-indigo-400 tracking-wider">
                    Mã tham chiếu ngân hàng (FT Code)
                  </span>
                  {withdrawal.transferReference && (
                    <button
                      type="button"
                      onClick={() => handleCopy(withdrawal.transferReference, 'ft')}
                      className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      {copiedFT ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedFT ? 'Đã sao chép' : 'Sao chép mã FT'}
                    </button>
                  )}
                </div>

                {withdrawal.transferReference ? (
                  <div className="font-mono font-black text-base text-slate-900 dark:text-white bg-white dark:bg-slate-900 px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 flex items-center justify-between">
                    <span>{withdrawal.transferReference}</span>
                    <FileCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">
                    {withdrawal.status === 'COMPLETED'
                      ? 'Chưa cập nhật mã giao dịch'
                      : 'Mã FT sẽ được tạo sau khi Admin hoàn tất chuyển tiền'}
                  </p>
                )}
              </div>

              {/* Notes & Accounting Reason */}
              {(withdrawal.note || withdrawal.adminNote) && (
                <div
                  className={`p-3.5 rounded-2xl text-xs space-y-1 ${
                    withdrawal.status === 'REJECTED'
                      ? 'bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40'
                      : 'bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  <span
                    className={`text-[10px] uppercase font-bold tracking-wider block ${
                      withdrawal.status === 'REJECTED'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {withdrawal.status === 'REJECTED' ? 'Lý do từ chối' : 'Ghi chú kế toán'}
                  </span>
                  <p className="text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
                    {withdrawal.note || withdrawal.adminNote}
                  </p>
                </div>
              )}

              {/* Processing Timeline */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-2 text-xs">
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                  Tiến trình thời gian
                </span>
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Thời điểm tạo lệnh:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {formatDateTime(withdrawal.requestedAt)}
                    </span>
                  </div>
                  {withdrawal.processingStartedAt && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Tiếp nhận xử lý:</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        {formatDateTime(withdrawal.processingStartedAt)}
                      </span>
                    </div>
                  )}
                  {(withdrawal.paidAt || withdrawal.processedAt) && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Hoàn tất / Xử lý:</span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                        {formatDateTime(withdrawal.paidAt || withdrawal.processedAt)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Full Request UUID */}
              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                <span className="font-mono truncate max-w-[220px]" title={withdrawal.id}>
                  ID: {withdrawal.id}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(withdrawal.id, 'id')}
                  className="hover:text-slate-600 dark:hover:text-slate-200 transition font-medium flex items-center gap-1 cursor-pointer"
                >
                  {copiedId ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  {copiedId ? 'Đã chép ID' : 'Chép ID'}
                </button>
              </div>
            </div>

            {/* Column 2: Proof Preview & Actions */}
            <div className="lg:col-span-7 flex flex-col">
              <div className="flex items-center justify-between pb-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                    Minh chứng chuyển khoản (Ủy nhiệm chi)
                  </span>
                  {withdrawal.hasProof && proofType && (
                    <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-md uppercase">
                      {isPdf ? 'PDF' : isImage ? 'IMAGE' : 'FILE'}
                    </span>
                  )}
                </div>

                {withdrawal.hasProof && proofUrl && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.open(proofUrl, '_blank')}
                      className="px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition flex items-center gap-1"
                      title="Mở trong tab mới để xem kích thước đầy đủ"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Tab mới
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadProof}
                      className="px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition flex items-center gap-1"
                      title="Tải tệp chứng từ về máy"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Tải về
                    </button>
                  </div>
                )}
              </div>

              {/* Proof Viewer Card */}
              <div className="flex-1 min-h-[380px] max-h-[500px] bg-slate-50/70 dark:bg-slate-950/40 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex flex-col items-center justify-center p-3 relative overflow-hidden">
                {withdrawal.hasProof ? (
                  loadingProof ? (
                    <div className="flex flex-col items-center justify-center p-8 text-center space-y-3">
                      <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                      <p className="text-xs font-bold text-slate-500">Đang tải chứng từ từ hệ thống...</p>
                    </div>
                  ) : proofError ? (
                    <div className="flex flex-col items-center justify-center p-8 text-center space-y-3">
                      <AlertCircle className="w-10 h-10 text-rose-500" />
                      <p className="text-xs text-rose-600 font-medium">{proofError}</p>
                      <button
                        type="button"
                        onClick={() => loadProof(withdrawal.id)}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
                      >
                        Thử tải lại
                      </button>
                    </div>
                  ) : isPdf ? (
                    <iframe
                      src={proofUrl}
                      title="Chứng từ PDF"
                      className="w-full h-full min-h-[440px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
                    />
                  ) : isImage ? (
                    <div className="w-full h-full flex flex-col items-center justify-center overflow-auto p-1">
                      <img
                        src={proofUrl}
                        alt="Minh chứng chuyển khoản"
                        className="max-h-[440px] max-w-full object-contain rounded-xl shadow-md border border-slate-200 dark:border-slate-700 cursor-zoom-in hover:opacity-95 transition"
                        onClick={() => window.open(proofUrl, '_blank')}
                        title="Bấm để xem kích thước lớn trong tab mới"
                      />
                      <span className="text-[10px] text-slate-400 mt-2">
                        * Bấm vào ảnh để mở xem toàn màn hình
                      </span>
                    </div>
                  ) : (
                    <div className="text-center p-8 space-y-3">
                      <FileText className="w-12 h-12 text-indigo-600 mx-auto" />
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Chứng từ định dạng tệp đính kèm
                      </p>
                      <button
                        type="button"
                        onClick={handleDownloadProof}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition inline-flex items-center gap-2"
                      >
                        <Download className="w-4 h-4" />
                        Tải chứng từ về máy
                      </button>
                    </div>
                  )
                ) : (
                  // No Proof Attached
                  <div className="flex flex-col items-center justify-center p-8 text-center space-y-3 max-w-sm">
                    <div className="w-14 h-14 rounded-3xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                      <FileText className="w-7 h-7" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300">
                        Chưa có chứng từ đính kèm
                      </h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {role === 'admin'
                          ? 'Lệnh rút tiền này chưa được tải lên file ảnh chụp màn hình ngân hàng hoặc ủy nhiệm chi PDF.'
                          : 'Admin chưa tải lên ủy nhiệm chi. Bạn có thể sử dụng Mã tham chiếu ngân hàng (FT Code) bên trái để đối soát.'}
                      </p>
                    </div>

                    {/* Admin upload directly inside modal */}
                    {role === 'admin' && withdrawal.status === 'COMPLETED' && (
                      <div className="pt-2 w-full">
                        <label
                          className={`w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-sm flex items-center justify-center gap-2 ${
                            uploading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                          }`}
                        >
                          {uploading ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Đang tải chứng từ...
                            </>
                          ) : (
                            <>
                              <Upload className="w-4 h-4" />
                              Tải chứng từ lên ngay
                            </>
                          )}
                          <input
                            type="file"
                            className="sr-only"
                            accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
                            disabled={uploading}
                            onChange={handleUploadProof}
                          />
                        </label>
                        <p className="text-[10px] text-slate-400 mt-1">PNG, JPEG hoặc PDF (tối đa 5 MB)</p>
                        {uploadError && (
                          <p className="text-xs text-rose-600 mt-1.5 font-medium">{uploadError}</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between">
            <span className="text-[11px] text-slate-400">
              {role === 'admin' ? 'Quyền quản trị viên' : 'Ban tổ chức sự kiện'}
            </span>

            <div className="flex items-center gap-3">
              {withdrawal.hasProof && proofUrl && (
                <button
                  type="button"
                  onClick={handleDownloadProof}
                  className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  Tải chứng từ về máy
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition"
              >
                Đóng
              </button>
            </div>
          </div>
        </Motion.div>
      </div>
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

export default WithdrawalDetailModal;

