import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  AlertTriangle,
  Download,
  FileText,
  Loader2,
  Upload,
  FileCheck,
  History,
  RotateCcw,
  Layers,
  Eye,
  ArrowRight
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
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  // Right column tab: 'preview' | 'history'
  const [activeTab, setActiveTab] = useState('preview');

  // Version management & history
  const [versions, setVersions] = useState([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [versionsError, setVersionsError] = useState('');
  const [selectedVersion, setSelectedVersion] = useState(null); // null means current / latest

  // Replace proof modal state
  const [isReplaceModalOpen, setIsReplaceModalOpen] = useState(false);
  const [replaceFile, setReplaceFile] = useState(null);
  const [replaceReason, setReplaceReason] = useState('');
  const [replaceLoading, setReplaceLoading] = useState(false);
  const [replaceError, setReplaceError] = useState('');

  // Ref to hold blob URL for safe revocation without triggering effect re-runs
  const proofUrlRef = useRef(null);
  const proofRequestRef = useRef(0);
  const versionsRequestRef = useRef(0);

  // Only administrators can access historical versions.
  const loadVersions = useCallback(async (withdrawalId) => {
    if (!withdrawalId || role !== 'admin') return;
    const requestId = ++versionsRequestRef.current;
    try {
      setLoadingVersions(true);
      setVersionsError('');
      setVersions([]);
      const res = await financeService.getWithdrawalProofVersions(withdrawalId);
      if (requestId !== versionsRequestRef.current) return;
      if (!Array.isArray(res.data) || !res.data.some(v => v.current && Number.isInteger(v.version) && v.version > 0)) {
        throw new Error('Invalid proof versions');
      }
      const list = res.data;
      setVersions(list);
    } catch (err) {
      if (requestId !== versionsRequestRef.current) return;
      setVersions([]);
      setVersionsError('Không thể tải lịch sử chứng từ. Vui lòng thử lại.');
    } finally {
      if (requestId === versionsRequestRef.current) setLoadingVersions(false);
    }
  }, [role]);

  // Load proof blob from backend (either latest or a specific historical version)
  const loadProof = useCallback(async (targetId, targetVersion = null) => {
    const idToLoad = targetId || withdrawal?.id;
    if (!idToLoad) return;
    const requestId = ++proofRequestRef.current;
    try {
      setLoadingProof(true);
      setProofError('');
      setSelectedVersion(targetVersion);
      if (proofUrlRef.current) window.URL.revokeObjectURL(proofUrlRef.current);
      proofUrlRef.current = null;
      setProofUrl(null);
      setProofType('');

      let fetchPromise;
      if (targetVersion) {
        if (role !== 'admin') return;
        fetchPromise = financeService.getWithdrawalProofVersion(idToLoad, targetVersion);
      } else {
        fetchPromise = role === 'organizer'
          ? financeService.getWithdrawalProof(idToLoad)
          : financeService.getAdminWithdrawalProof(idToLoad);
      }

      const response = await fetchPromise;
      if (requestId !== proofRequestRef.current) return;
      const rawType = response.headers?.['content-type'] 
        || response.headers?.get?.('content-type') 
        || response.data?.type 
        || '';
      const type = String(rawType).toLowerCase();
      setProofType(type);

      // Clean up previous blob URL before creating a new one
      if (proofUrlRef.current) {
        window.URL.revokeObjectURL(proofUrlRef.current);
        proofUrlRef.current = null;
      }

      const blob = response.data instanceof Blob
        ? response.data
        : new Blob([response.data], { type: type || 'application/octet-stream' });
      const url = window.URL.createObjectURL(blob);
      proofUrlRef.current = url;
      setProofUrl(url);
      setSelectedVersion(targetVersion);
    } catch (err) {
      if (requestId !== proofRequestRef.current) return;
      console.error('Failed to load proof:', err);
      setProofError('Không thể tải chứng từ để xem trước.');
    } finally {
      if (requestId === proofRequestRef.current) setLoadingProof(false);
    }
  }, [role, withdrawal?.id]);

  useEffect(() => {
    if (isOpen && withdrawal?.id && withdrawal?.hasProof) {
      setSelectedVersion(null);
      setActiveTab('preview');
      loadProof(withdrawal.id, null);
      loadVersions(withdrawal.id);
    } else {
      if (proofUrlRef.current) {
        window.URL.revokeObjectURL(proofUrlRef.current);
        proofUrlRef.current = null;
      }
      setProofUrl(null);
      setProofType('');
      setProofError('');
      setLoadingProof(false);
      setVersions([]);
      setVersionsError('');
      setLoadingVersions(false);
      setSelectedVersion(null);
      setActiveTab('preview');
      setIsReplaceModalOpen(false);
      setReplaceFile(null);
      setReplaceReason('');
      setReplaceError('');
    }

    return () => {
      proofRequestRef.current += 1;
      versionsRequestRef.current += 1;
      if (proofUrlRef.current) {
        window.URL.revokeObjectURL(proofUrlRef.current);
        proofUrlRef.current = null;
      }
    };
  }, [isOpen, withdrawal?.id, withdrawal?.hasProof, role, loadProof, loadVersions]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        if (isReplaceModalOpen) {
          setIsReplaceModalOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isReplaceModalOpen, onClose]);

  if (!isOpen || !withdrawal) return null;

  const currentVersion = versions.find((v) => v.current)?.version ?? null;
  const isViewingPastVersion = selectedVersion !== null && selectedVersion !== currentVersion;

  const handleDownloadProof = (targetVersion = null) => {
    const ver = targetVersion || selectedVersion || currentVersion;
    const activeUrl = proofUrlRef.current || proofUrl;

    if (targetVersion && targetVersion !== selectedVersion) {
      if (role !== 'admin') return;
      const fetchVersionPromise = financeService.getWithdrawalProofVersion(withdrawal.id, targetVersion);
      fetchVersionPromise
        .then((res) => {
          const type = res.headers?.['content-type'] || '';
          const ext = type.includes('png') ? 'png' : type.includes('jpeg') ? 'jpg' : 'pdf';
          const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type });
          const url = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `chung-tu-${String(withdrawal.id).substring(0, 8)}-v${targetVersion}.${ext}`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.URL.revokeObjectURL(url);
        })
        .catch((err) => {
          console.error('Failed to download proof version:', err);
        });
      return;
    }

    if (!activeUrl) return;
    const extension = proofType.includes('png') ? 'png' : proofType.includes('jpeg') ? 'jpg' : 'pdf';
    const link = document.createElement('a');
    link.href = activeUrl;
    link.download = `chung-tu-${String(withdrawal.id).substring(0, 8)}${ver ? `-v${ver}` : ''}.${extension}`;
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
      await loadVersions(withdrawal.id);
      await loadProof(withdrawal.id, null);
    } catch (err) {
      setUploadError(err.apiError?.message || err.response?.data?.message || 'Không thể tải chứng từ lên.');
    } finally {
      setUploading(false);
    }
  };

  const handleReplaceProof = async (e) => {
    e?.preventDefault();
    if (!replaceFile) {
      setReplaceError('Vui lòng chọn file chứng từ mới.');
      return;
    }
    if (!replaceReason.trim()) {
      setReplaceError('Vui lòng nhập lý do thay thế chứng từ.');
      return;
    }
    if (loadingVersions || versionsError || currentVersion === null) {
      setReplaceError('Vui lòng tải phiên bản hiện tại trước khi thay chứng từ.');
      return;
    }

    const expectedVersion = currentVersion;

    try {
      setReplaceLoading(true);
      setReplaceError('');

      await financeService.replaceWithdrawalProof(withdrawal.id, {
        file: replaceFile,
        reason: replaceReason.trim(),
        expectedVersion
      });

      setReplaceFile(null);
      setReplaceReason('');
      setIsReplaceModalOpen(false);

      if (onProofUploaded) {
        await onProofUploaded(withdrawal.id);
      }

      await loadVersions(withdrawal.id);
      await loadProof(withdrawal.id, null);
      setActiveTab('preview');
    } catch (err) {
      console.error('Failed to replace proof:', err);
      const status = err.apiError?.status || err.response?.status;
      if (status === 409) {
        setReplaceError('Chứng từ có thể đã thay đổi. Vui lòng kiểm tra phiên bản mới trước khi thử lại.');
        await loadVersions(withdrawal.id);
        await loadProof(withdrawal.id, null);
      } else {
        setReplaceError(err.apiError?.message || err.response?.data?.message || 'Không thể thay thế chứng từ.');
      }
    } finally {
      setReplaceLoading(false);
    }
  };

  const isPdf = proofType.includes('pdf');
  const isImage = proofType.includes('image') || proofType.includes('png') || proofType.includes('jpeg') || proofType.includes('jpg');

  const modalContent = (
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-slate-950/60 backdrop-blur-md overflow-y-auto no-scrollbar">
        {/* Backdrop click */}
        <div className="fixed inset-0" onClick={onClose} />

        <Motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="font-sans antialiased relative bg-white dark:bg-slate-900 rounded-md w-full max-w-5xl shadow-2xl border border-slate-100 dark:border-slate-800 flex flex-col max-h-[90vh] overflow-hidden z-10"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top Header Bar */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm sticky top-0 z-20">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 shadow-xs border border-indigo-100 dark:border-indigo-900/40">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="font-bold text-slate-900 dark:text-white text-base tracking-tight">
                    Chi tiết Lệnh Rút Tiền
                  </h3>
                  <span
                    className={`inline-flex items-center px-3 py-1 rounded text-[11px] font-bold ${
                      withdrawal.status === 'COMPLETED'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60'
                        : withdrawal.status === 'PROCESSING'
                        ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200/60 dark:border-sky-800/60'
                        : withdrawal.status === 'REJECTED'
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60'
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
                <div className="flex items-center gap-2 mt-0.5 text-[13px]">
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">
                    #{String(withdrawal.id).substring(0, 8).toUpperCase()}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-[13px] text-slate-400 font-medium">
                    {formatDateTime(withdrawal.requestedAt)}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer"
              title="Đóng (ESC)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Modal Content Body: 2 Columns */}
          <div
            className="flex-1 overflow-y-auto no-scrollbar p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-slate-50/40 dark:bg-slate-950/30"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {/* Column 1: Financial Details & Transfer Audit (5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              {/* Card 1: Amount & Beneficiary Header */}
              <div className="p-5 rounded-md bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
                <div>
                  <span className="text-[13px] uppercase font-bold text-slate-400 tracking-wider block">
                    Số tiền yêu cầu giải ngân
                  </span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-2xl sm:text-3xl font-extrabold text-indigo-600 dark:text-indigo-400 tracking-tight">
                      {formatCurrency(withdrawal.amount)}
                    </span>
                  </div>
                  <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {withdrawal.status === 'COMPLETED'
                      ? 'Khoản tiền đã được hạch toán và chuyển tới tài khoản ngân hàng thụ hưởng.'
                      : withdrawal.status === 'REJECTED'
                      ? 'Yêu cầu bị từ chối. Số tiền đã được hoàn lại ví khả dụng của Nhà tổ chức.'
                      : 'Yêu cầu đang trong quy trình đối soát và xử lý giải ngân.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-700/60 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-300">
                    <Building2 className="w-4 h-4 text-indigo-500" />
                    <span>Tài khoản nhận tiền</span>
                  </div>

                  <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-2 text-[13px]">
                    <div>
                      <span className="text-[13px] uppercase font-bold text-slate-400 block">Ngân hàng</span>
                      <span className="font-bold text-slate-900 dark:text-white block mt-0.5 text-sm">
                        {withdrawal.bankName || '--'}
                      </span>
                    </div>

                    <div className="pt-1">
                      <span className="text-[13px] uppercase font-bold text-slate-400 block">Số tài khoản</span>
                      <span className="font-bold text-slate-900 dark:text-white text-sm">
                        {withdrawal.bankAccount || '--'}
                      </span>
                    </div>

                    <div className="pt-1 border-t border-slate-200/60 dark:border-slate-800">
                      <span className="text-[13px] uppercase font-bold text-slate-400 block">Chủ tài khoản</span>
                      <span className="font-bold uppercase text-slate-800 dark:text-slate-200 block mt-0.5 text-sm">
                        {withdrawal.accountOwner || '--'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 2: FT Code (Bank Reference) & Notes */}
              <div className="p-4 rounded-md bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
                {/* FT Code Section */}
                <div className="space-y-1.5">
                  <div>
                    <span className="text-[13px] uppercase font-bold text-indigo-600 dark:text-indigo-400 tracking-wider flex items-center gap-1">
                      <FileCheck className="w-3.5 h-3.5" />
                      Mã tham chiếu ngân hàng (FT Code)
                    </span>
                  </div>

                  {withdrawal.transferReference ? (
                    <div className="font-bold text-sm text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-900 px-3 py-2 rounded border border-indigo-100 dark:border-indigo-950">
                      <span>{withdrawal.transferReference}</span>
                    </div>
                  ) : (
                    <p className="text-[13px] text-slate-400 italic py-1">
                      {withdrawal.status === 'COMPLETED'
                        ? 'Chưa cập nhật mã giao dịch'
                        : 'Mã FT sẽ được tạo sau khi Admin hoàn tất chuyển tiền'}
                    </p>
                  )}
                </div>

                {/* Accounting Note / Reject Reason */}
                {(withdrawal.note || withdrawal.adminNote) && (
                  <div
                    className={`p-3 rounded text-[13px] space-y-1 ${
                      withdrawal.status === 'REJECTED'
                        ? 'bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 text-rose-800 dark:text-rose-300'
                        : 'bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span className="text-[13px] uppercase font-bold tracking-wider opacity-70 block">
                      {withdrawal.status === 'REJECTED' ? 'Lý do từ chối giải ngân' : 'Ghi chú'}
                    </span>
                    <p className="font-medium leading-relaxed">
                      {withdrawal.note || withdrawal.adminNote}
                    </p>
                  </div>
                )}
              </div>

              {/* Card 3: Processing Timeline Stepper */}
              <div className="p-4 rounded-md bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-2.5 text-[13px]">
                <span className="text-[13px] uppercase font-bold text-slate-400 block tracking-wider">
                  Tiến trình đối soát
                </span>

                <div className="space-y-2 text-[13px]">
                  {/* Step 1: Requested */}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">Khởi tạo lệnh rút</span>
                    <span className="text-[13px] text-slate-400 font-medium">
                      {formatDateTime(withdrawal.requestedAt)}
                    </span>
                  </div>

                  {/* Step 2: Processing (if exists) */}
                  {withdrawal.processingStartedAt && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300 font-medium">Tiếp nhận xử lý</span>
                      <span className="text-[13px] text-slate-400 font-medium">
                        {formatDateTime(withdrawal.processingStartedAt)}
                      </span>
                    </div>
                  )}

                  {/* Step 3: Completed / Rejected */}
                  {(withdrawal.paidAt || withdrawal.processedAt) && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-800 dark:text-slate-200 font-bold">
                        {withdrawal.status === 'COMPLETED' ? 'Hoàn tất chuyển tiền' : 'Từ chối xử lý'}
                      </span>
                      <span className="text-[13px] text-emerald-600 dark:text-emerald-400 font-bold">
                        {formatDateTime(withdrawal.paidAt || withdrawal.processedAt)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Column 2: Document Inspector & Version Management (7 cols) */}
            <div className="lg:col-span-7 flex flex-col space-y-3">
              {/* Toolbar & Tab Switcher */}
              <div className="flex items-center justify-between flex-wrap gap-2 pb-0.5">
                {/* Segmented Tab: [Chứng từ] | [Lịch sử (N)] */}
                <div className="flex items-center bg-slate-200/70 dark:bg-slate-800/80 p-1 rounded">
                  <button
                    type="button"
                    onClick={() => setActiveTab('preview')}
                    className={`px-3.5 py-1.5 rounded text-[13px] font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeTab === 'preview'
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Minh chứng</span>
                  </button>

                  {role === 'admin' && withdrawal.hasProof && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('history')}
                      className={`px-3.5 py-1.5 rounded text-[13px] font-bold transition flex items-center gap-1.5 cursor-pointer ${
                        activeTab === 'history'
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Lịch sử phiên bản</span>
                    </button>
                  )}
                </div>

                {/* Right Action Buttons */}
                <div className="flex items-center gap-2">
                  {role === 'admin' && withdrawal.status !== 'REJECTED' && withdrawal.hasProof && (
                    <button
                      type="button"
                      disabled={loadingVersions || !!versionsError || currentVersion === null}
                      onClick={() => {
                        setReplaceFile(null);
                        setReplaceReason('');
                        setReplaceError('');
                        setIsReplaceModalOpen(true);
                      }}
                      className="h-8 px-3.5 inline-flex items-center justify-center gap-1.5 rounded text-[13px] font-bold leading-none border border-amber-200 dark:border-amber-800/70 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 transition shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                      title="Thay thế chứng từ hiện tại bằng tệp mới"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Thay thế</span>
                    </button>
                  )}

                  {withdrawal.hasProof && proofUrl && (
                    <button
                      type="button"
                      onClick={() => handleDownloadProof()}
                      className="h-8 px-3.5 inline-flex items-center justify-center gap-1.5 rounded text-[13px] font-bold leading-none border border-indigo-600 bg-indigo-600 hover:bg-indigo-700 text-white transition shadow-xs cursor-pointer shrink-0"
                      title="Tải tệp chứng từ đang xem về máy"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Tải về</span>
                    </button>
                  )}
                </div>
              </div>

              {role === 'admin' && withdrawal.hasProof && versionsError && (
                <div className="flex items-center gap-2 text-xs text-rose-600" role="alert">
                  <span>{versionsError}</span>
                  <button type="button" onClick={() => loadVersions(withdrawal.id)} className="font-bold underline">
                    Thử lại
                  </button>
                </div>
              )}

              {/* TAB 1: PROOF PREVIEW CANVAS */}
              {activeTab === 'preview' && (
                <div className="flex-1 flex flex-col space-y-2">
                  {/* Banner when previewing a historical/past version */}
                  {isViewingPastVersion && (
                    <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between text-[13px] text-amber-800 dark:text-amber-200 animate-fade-in shadow-xs">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>
                          Đang xem phiên bản lưu trữ <strong>v{selectedVersion}</strong>.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => loadProof(withdrawal.id, null)}
                        className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded text-[13px] font-bold transition cursor-pointer"
                      >
                        Về bản mới nhất (v{currentVersion})
                      </button>
                    </div>
                  )}

                  {/* Main Display Frame */}
                  <div className="flex-1 flex flex-col items-center justify-start relative">
                    {withdrawal.hasProof ? (
                      loadingProof ? (
                        <div className="flex flex-col items-center justify-center p-8 text-center space-y-3 my-auto min-h-[280px]">
                          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                          <p className="text-[13px] font-bold text-slate-500">
                            {selectedVersion
                              ? `Đang tải phiên bản v${selectedVersion}...`
                              : 'Đang tải minh chứng từ hệ thống...'}
                          </p>
                        </div>
                      ) : proofError ? (
                        <div className="flex flex-col items-center justify-center p-8 text-center space-y-3 bg-white dark:bg-slate-800/80 rounded-md border border-slate-200 dark:border-slate-700 w-full my-auto">
                          <div className="w-12 h-12 rounded bg-rose-50 dark:bg-rose-950/50 flex items-center justify-center text-rose-500">
                            <AlertCircle className="w-6 h-6" />
                          </div>
                          <p className="text-[13px] text-rose-600 font-medium">{proofError}</p>
                          <button
                            type="button"
                            onClick={() => loadProof(withdrawal.id, selectedVersion)}
                            className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[13px] font-bold transition shadow-sm cursor-pointer"
                          >
                            Thử tải lại
                          </button>
                        </div>
                      ) : isPdf ? (
                        <iframe
                          src={proofUrl}
                          title="Chứng từ PDF"
                          className="w-full h-[500px] min-h-[440px] rounded border border-slate-200 dark:border-slate-800 bg-white"
                        />
                      ) : isImage ? (
                        <div className="w-full flex items-center justify-center p-1">
                          <img
                            src={proofUrl}
                            alt="Minh chứng chuyển khoản"
                            className="max-h-[480px] max-w-full w-auto object-contain rounded shadow-sm border border-slate-200/90 dark:border-slate-700 cursor-pointer hover:opacity-95 transition"
                            onClick={() => window.open(proofUrl, '_blank')}
                            title="Bấm để xem kích thước lớn trong tab mới"
                          />
                        </div>
                      ) : (
                        <div className="text-center p-8 space-y-3 bg-white dark:bg-slate-800/80 rounded-md border border-slate-200 dark:border-slate-700 w-full my-auto">
                          <FileText className="w-12 h-12 text-indigo-600 mx-auto" />
                          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                            Chứng từ định dạng tệp đính kèm
                          </p>
                          <button
                            type="button"
                            onClick={() => handleDownloadProof()}
                            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[13px] font-bold transition inline-flex items-center gap-2 cursor-pointer shadow-sm"
                          >
                            <Download className="w-4 h-4" />
                            Tải chứng từ về máy
                          </button>
                        </div>
                      )
                    ) : (
                      // No Proof Attached
                      <div className="flex flex-col items-center justify-center p-8 text-center space-y-3 max-w-sm bg-white dark:bg-slate-800/80 rounded-md border border-slate-200 dark:border-slate-700 w-full my-auto">
                        <div className="w-14 h-14 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                          <FileText className="w-7 h-7" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300">
                            Chưa có chứng từ đính kèm
                          </h4>
                          <p className="text-[13px] text-slate-400 mt-1 leading-relaxed">
                            {role === 'admin'
                              ? 'Lệnh rút tiền này chưa được tải lên file ảnh chụp màn hình ngân hàng hoặc ủy nhiệm chi PDF.'
                              : 'Admin chưa tải lên ủy nhiệm chi. Bạn có thể sử dụng Mã tham chiếu ngân hàng (FT Code) bên trái để đối soát.'}
                          </p>
                        </div>

                        {/* Admin upload directly inside modal */}
                        {role === 'admin' && withdrawal.status !== 'REJECTED' && (
                          <div className="pt-2 w-full">
                            <label
                              className={`w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[13px] font-bold transition shadow-sm flex items-center justify-center gap-2 ${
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
                            <p className="text-[13px] text-slate-400 mt-1">PNG, JPEG hoặc PDF (tối đa 5 MB)</p>
                            {uploadError && (
                              <p className="text-[13px] text-rose-600 mt-1.5 font-medium">{uploadError}</p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: VERSION HISTORY LIST */}
              {role === 'admin' && activeTab === 'history' && (
                <div className="flex-1 bg-white dark:bg-slate-900 rounded-md border border-slate-200/90 dark:border-slate-800 p-4 space-y-3 flex flex-col shadow-xs min-h-[460px]">
                  <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
                    <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                      Lịch sử thay đổi & Thay thế chứng từ
                    </h4>
                    <p className="text-[13px] text-slate-400 mt-0.5">
                      Tất cả các phiên bản chứng từ đã từng được tải lên được lưu giữ đầy đủ để kiểm toán.
                    </p>
                  </div>

                  <div className="flex-1 overflow-y-auto no-scrollbar space-y-2.5 pr-1">
                    {versions.map((v) => {
                      const isCurrent = v.current;
                      const isViewingThis = (selectedVersion === v.version) || (selectedVersion === null && isCurrent);

                      return (
                        <div
                          key={v.version}
                          className={`p-3.5 rounded border text-[13px] transition space-y-2 ${
                            isViewingThis
                              ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/80 shadow-xs'
                              : 'bg-slate-50/60 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-700/80 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {isCurrent ? (
                                <span className="px-2 py-0.5 rounded text-[13px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                  Phiên bản hiện tại
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[13px] font-bold bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                                  Bản lưu trữ cũ
                                </span>
                              )}
                              <span className="text-[13px] text-slate-400 font-medium">
                                {formatDateTime(v.uploadedAt)}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {isViewingThis ? (
                                <span className="px-2.5 py-1 text-[13px] font-bold text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900 rounded border border-indigo-200 dark:border-indigo-800">
                                  Đang xem
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    loadProof(withdrawal.id, isCurrent ? null : v.version);
                                    setActiveTab('preview');
                                  }}
                                  className="px-2.5 py-1 text-[13px] font-bold rounded bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950 transition cursor-pointer border border-slate-200 dark:border-slate-700 flex items-center gap-1"
                                >
                                  <Eye className="w-3 h-3" />
                                  Xem tệp này
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDownloadProof(v.version)}
                                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-white dark:hover:bg-slate-800 rounded transition cursor-pointer border border-transparent hover:border-slate-200"
                                title={`Tải xuống tệp v${v.version}`}
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Reason Quote */}
                          <div className="p-2.5 rounded bg-white/80 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 text-[13px]">
                            <span className="text-[13px] uppercase font-bold text-slate-400 block mb-0.5">
                              Lý do ghi nhận
                            </span>
                            <p className="text-slate-700 dark:text-slate-300 font-medium italic">
                              {v.reason ? `"${v.reason}"` : 'Chứng từ khởi tạo ban đầu'}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </Motion.div>

        {/* MODAL PHỤ: THAY THẾ CHỨNG TỪ (ADMIN ONLY) */}
        {isReplaceModalOpen && (
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            onClick={() => !replaceLoading && setIsReplaceModalOpen(false)}
          >
            <div
              className="font-sans antialiased bg-white dark:bg-slate-900 rounded-md max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-scale-up text-slate-800 dark:text-slate-100"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-200/60 dark:border-amber-900/50">
                    <RotateCcw className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                      Thay thế chứng từ chuyển khoản
                    </h4>
                    <p className="text-[13px] text-slate-400">
                      Phiên bản hiện tại: <span className="font-bold text-indigo-600 dark:text-indigo-400">v{currentVersion}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={replaceLoading}
                  onClick={() => setIsReplaceModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3.5 text-[13px]">
                {/* File Upload Selector */}
                <div>
                  <label className="block text-[13px] uppercase font-bold text-slate-500 mb-1.5">
                    Chọn tệp chứng từ mới *
                  </label>
                  <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-600 rounded p-4 text-center transition bg-slate-50/50 dark:bg-slate-800/30">
                    <input
                      type="file"
                      id="replaceProofFile"
                      className="sr-only"
                      accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
                      disabled={replaceLoading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        if (f.size === 0 || f.size > 5 * 1024 * 1024) {
                          setReplaceError('Chứng từ phải có dung lượng từ 1 byte đến 5 MB.');
                          return;
                        }
                        if (!/\.(png|jpe?g|pdf)$/i.test(f.name)) {
                          setReplaceError('Chỉ hỗ trợ file chứng từ PNG, JPEG hoặc PDF.');
                          return;
                        }
                        setReplaceFile(f);
                        setReplaceError('');
                      }}
                    />
                    <label htmlFor="replaceProofFile" className="cursor-pointer block">
                      {replaceFile ? (
                        <div className="flex items-center justify-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span className="truncate max-w-[260px]">{replaceFile.name}</span>
                          <span className="text-[13px] text-slate-400 font-normal">
                            ({(replaceFile.size / 1024 / 1024).toFixed(2)} MB)
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <Upload className="w-6 h-6 text-slate-400 mx-auto" />
                          <p className="text-slate-700 dark:text-slate-300 font-bold">
                            Bấm để chọn file chứng từ thay thế
                          </p>
                          <p className="text-[13px] text-slate-400">
                            PNG, JPEG hoặc PDF (tối đa 5 MB)
                          </p>
                        </div>
                      )}
                    </label>
                  </div>
                </div>

                {/* Reason Field (Mandatory) */}
                <div>
                  <label className="block text-[13px] uppercase font-bold text-slate-500 mb-1.5">
                    Lý do thay thế chứng từ *
                  </label>
                  <textarea
                    value={replaceReason}
                    onChange={(e) => setReplaceReason(e.target.value)}
                    rows={3}
                    disabled={replaceLoading}
                    placeholder="Ví dụ: Cập nhật ủy nhiệm chi ngân hàng có mộc đỏ, thay ảnh chụp mờ..."
                    className="w-full px-3 py-2 rounded-none border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-[13px] resize-none"
                  />
                </div>

                {/* Audit notice */}
                <div className="p-3 rounded bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/40 text-[13px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Chứng từ hiện tại sẽ được lưu trữ vào lịch sử phiên bản để phục vụ kiểm toán tài chính. Quá trình thay thế sẽ tạo phiên bản mới <strong>v{currentVersion + 1}</strong>.
                  </span>
                </div>

                {/* Error Banner */}
                {replaceError && (
                  <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-[13px] text-rose-600 dark:text-rose-400 font-medium flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{replaceError}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={replaceLoading}
                  onClick={() => setIsReplaceModalOpen(false)}
                  className="px-4 py-2 rounded text-[13px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={replaceLoading || loadingVersions || !!versionsError || currentVersion === null || !replaceFile || !replaceReason.trim()}
                  onClick={handleReplaceProof}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded text-[13px] font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  {replaceLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {replaceLoading ? 'Đang cập nhật...' : 'Xác nhận thay thế'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

export default WithdrawalDetailModal;
