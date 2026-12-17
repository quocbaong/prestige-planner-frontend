import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  Wallet,
  Download,
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  Search,
  Filter,
  DollarSign,
  Building,
  User,
  CreditCard,
  FileSpreadsheet,
  AlertCircle,
  Layers,
  ShieldCheck,
  HelpCircle,
  Send,
  Eye,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  X
} from 'lucide-react';
import { financeService } from '@/services/organizer/financeService';
import WithdrawalDetailModal from '@/components/modals/WithdrawalDetailModal';
import StatCard from '@/components/ui/StatCard';
import BookingRefundsTab from './components/BookingRefundsTab';
import BookingShortfallsSection from './components/BookingShortfallsSection';
import BookingEscrowSection from './components/BookingEscrowSection';

const formatCurrency = (val) => {
  if (val === undefined || val === null) return '0 đ';
  const num = Number(val) || 0;
  return `${num.toLocaleString('vi-VN')} đ`;
};

const formatDate = (dateStr) => {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

// Escrow statuses from payment-service. A refund hold is owed back to the attendee, so it never
// reaches the organizer's wallet and shows no fee or net.
const ESCROW_STATUSES = {
  HELD: { label: 'Đang tạm giữ', className: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400' },
  RELEASED: { label: 'Đã giải phóng', className: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400' },
  REFUND_PENDING: { label: 'Đóng băng chờ hoàn', className: 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400' },
  REFUNDED: { label: 'Đã hoàn trả', className: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
};
const TRANSACTION_TYPE_META = {
  TICKET_SALE: { label: 'Bán vé', className: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300' },
  BOOKING_DEPOSIT: { label: 'Đặt cọc DV', className: 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300' },
  BOOKING_SHORTFALL: { label: 'Đóng bù DV', className: 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300' },
  PLATFORM_FEE: { label: 'Hoa hồng sàn', className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' },
  WITHDRAWAL: { label: 'Rút tiền', className: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' },
  REFUND: { label: 'Hoàn tiền', className: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300' },
};
const isRefundEscrow = (status) => status === 'REFUND_PENDING' || status === 'REFUNDED';
const getPayeeTypeLabel = (payeeType) => (payeeType === 'VENDOR' ? 'Nhà cung cấp' : 'Nhà tổ chức');
const getPurposeLabel = (purpose) => (purpose === 'SERVICE_BOOKING' ? 'Đơn dịch vụ' : 'Vé sự kiện');

const AdminFinancePage = () => {
  const [activeTab, setActiveTab] = useState('payouts'); // 'payouts' | 'refunds' | 'booking-refunds' | 'escrow' | 'transactions'
  const [loading, setLoading] = useState(true);

  // Overview metrics
  const [overview, setOverview] = useState({
    totalRevenue: 0,
    bookingPaymentVolume: 0,
    bookingDepositTotal: 0,
    bookingShortfallTotal: 0,
    platformFee: 0,
    pendingWithdrawals: 0,
    heldTicketEscrow: 0,
    heldBookingEscrow: 0,
    heldTicketCount: 0,
    heldBookingCount: 0,
    commissionRate: null,
    transactionCount: 0
  });

  // Data lists
  const [withdrawals, setWithdrawals] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [refunds, setRefunds] = useState([]);

  // Filters & Search
  const [payoutFilter, setPayoutFilter] = useState('ALL');
  const [refundFilter, setRefundFilter] = useState('REQUIRED');
  const [trxFilter, setTrxFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Modals state
  const [selectedPayout, setSelectedPayout] = useState(null);
  const [viewingPayout, setViewingPayout] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [payoutModalAction, setPayoutModalAction] = useState(null); // 'COMPLETE' | 'REJECT' | 'START'
  const [transferRefInput, setTransferRefInput] = useState('');
  const [adminNoteInput, setAdminNoteInput] = useState('');
  const [proofFile, setProofFile] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Refund Modal state
  const [selectedRefund, setSelectedRefund] = useState(null);
  const [refundNoteInput, setRefundNoteInput] = useState('');

  // Escrow Management state
  const [escrowScope, setEscrowScope] = useState('organizer'); // 'organizer' | 'vendor'
  const [escrowHolds, setEscrowHolds] = useState([]);
  const [escrowFilter, setEscrowFilter] = useState('HELD');
  const [escrowPage, setEscrowPage] = useState(0);
  const [escrowTotalPages, setEscrowTotalPages] = useState(0);
  const [escrowError, setEscrowError] = useState('');
  const [bookingEscrows, setBookingEscrows] = useState([]);
  const [bookingEscrowPage, setBookingEscrowPage] = useState(0);
  const [bookingEscrowTotalPages, setBookingEscrowTotalPages] = useState(0);
  const [bookingEscrowsLoading, setBookingEscrowsLoading] = useState(false);
  const [bookingEscrowsError, setBookingEscrowsError] = useState('');
  const [detailEvent, setDetailEvent] = useState(null);
  const [detailHolds, setDetailHolds] = useState([]);
  const [detailPage, setDetailPage] = useState(0);
  const [detailTotalPages, setDetailTotalPages] = useState(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [selectedEscrowHold, setSelectedEscrowHold] = useState(null);
  const [escrowReasonInput, setEscrowReasonInput] = useState('Sự kiện kết thúc thành công, giải phóng tiền cho Organizer');
  const [bookingRefunds, setBookingRefunds] = useState([]);
  const [bookingRefundFilter, setBookingRefundFilter] = useState('REFUND_PENDING');
  const [bookingRefundsLoading, setBookingRefundsLoading] = useState(false);
  const [bookingRefundsError, setBookingRefundsError] = useState('');
  const [shortfalls, setShortfalls] = useState([]);
  const [shortfallsLoading, setShortfallsLoading] = useState(false);
  const [shortfallsError, setShortfallsError] = useState('');
  const [toast, setToast] = useState({ message: '', type: 'success', visible: false });

  const showToast = (message, type = 'success') => {
    setToast({ message, type, visible: true });
    setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 4000);
  };

  const fetchAllData = useCallback(async () => {
    try {
      setLoading(true);
      const [overviewRes, withdrawalsRes, transRes, refundsRes, escrowRes] = await Promise.all([
        financeService.getAdminOverview().catch(() => ({ data: {} })),
        financeService.getAdminWithdrawals().catch(() => ({ data: [] })),
        financeService.getAdminTransactions().catch(() => ({ data: [] })),
        financeService.getAdminRefunds(refundFilter).catch(() => ({ data: [] })),
        financeService.getEscrowEvents(escrowFilter, escrowPage).then(res => { setEscrowError(''); return res; }).catch(() => { setEscrowError('Không thể tải danh sách ký quỹ. Vui lòng thử lại.'); return { data: {} }; })
      ]);

      setOverview(overviewRes.data || {});
      setWithdrawals(Array.isArray(withdrawalsRes.data) ? withdrawalsRes.data : []);
      setTransactions(Array.isArray(transRes.data) ? transRes.data : []);
      setRefunds(Array.isArray(refundsRes.data) ? refundsRes.data : []);
      setEscrowHolds(Array.isArray(escrowRes.data?.content) ? escrowRes.data.content : []);
      setEscrowTotalPages(escrowRes.data?.totalPages || 0);
    } catch (err) {
      console.error('Failed to load admin finance data:', err);
      showToast('Không thể tải dữ liệu tài chính từ máy chủ', 'error');
    } finally {
      setLoading(false);
    }
  }, [refundFilter, escrowFilter, escrowPage]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const fetchBookingRefunds = useCallback(async () => {
    try {
      setBookingRefundsLoading(true);
      setBookingRefundsError('');
      const res = await financeService.getBookingRefunds(bookingRefundFilter);
      setBookingRefunds(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setBookingRefunds([]);
      setBookingRefundsError(
        err.apiError?.message || err.response?.data?.message || 'Không thể tải danh sách hoàn cọc dịch vụ.'
      );
    } finally {
      setBookingRefundsLoading(false);
    }
  }, [bookingRefundFilter]);

  const fetchShortfalls = useCallback(async () => {
    try {
      setShortfallsLoading(true);
      setShortfallsError('');
      const res = await financeService.getBookingShortfalls('OPEN');
      setShortfalls(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setShortfalls([]);
      setShortfallsError(
        err.apiError?.message || err.response?.data?.message || 'Không thể tải danh sách công nợ dịch vụ.'
      );
    } finally {
      setShortfallsLoading(false);
    }
  }, []);

  const fetchBookingEscrows = useCallback(async () => {
    try {
      setBookingEscrowsLoading(true);
      setBookingEscrowsError('');
      const res = await financeService.getBookingEscrows(escrowFilter, bookingEscrowPage);
      setBookingEscrows(Array.isArray(res.data?.content) ? res.data.content : []);
      setBookingEscrowTotalPages(res.data?.totalPages || 0);
    } catch (err) {
      setBookingEscrows([]);
      setBookingEscrowsError(
        err.apiError?.message || err.response?.data?.message || 'Không thể tải danh sách ký quỹ cọc dịch vụ.'
      );
    } finally {
      setBookingEscrowsLoading(false);
    }
  }, [escrowFilter, bookingEscrowPage]);

  useEffect(() => {
    fetchBookingEscrows();
  }, [fetchBookingEscrows]);

  useEffect(() => {
    fetchBookingRefunds();
  }, [fetchBookingRefunds]);

  useEffect(() => {
    fetchShortfalls();
  }, [fetchShortfalls]);

  useEffect(() => {
    if (!detailEvent) return undefined;
    let active = true;
    setDetailLoading(true);
    setDetailError('');
    financeService.getEscrowEventHolds(detailEvent.eventId, escrowFilter, detailPage)
      .then(({ data }) => {
        if (active) {
          setDetailHolds(data.content || []);
          setDetailTotalPages(data.totalPages || 0);
        }
      })
      .catch(() => {
        if (active) {
          setDetailHolds([]);
          setDetailError('Không thể tải chi tiết ký quỹ.');
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => { active = false; };
  }, [detailEvent, detailPage, escrowFilter]);

  // Handle Export CSV / Excel
  const handleExportCSV = async () => {
    try {
      showToast('Đang tạo và xuất báo cáo tài chính...', 'info');
      const response = await financeService.exportAdmin();
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Bao_cao_tai_chinh_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      showToast('Tải xuống báo cáo tài chính thành công!', 'success');
    } catch (err) {
      console.error('Export error:', err);
      showToast('Lỗi khi xuất tệp báo cáo tài chính', 'error');
    }
  };

  // Handle Payout Actions
  const handlePayoutError = async (err, fallback) => {
    const status = err.apiError?.status || err.response?.status;
    if (status === 404 || status === 409) {
      setSelectedPayout(null);
      setPayoutModalAction(null);
      setTransferRefInput('');
      setAdminNoteInput('');
      setProofFile(null);

      const message = status === 404
        ? 'Không tìm thấy lệnh rút. Danh sách có thể đã thay đổi.'
        : 'Lệnh rút đã được xử lý hoặc thay đổi bởi người khác.';
      try {
        const response = await financeService.getAdminWithdrawals();
        setWithdrawals(Array.isArray(response.data) ? response.data : []);
        showToast(`${message} Danh sách đã được cập nhật.`, 'error');
      } catch {
        showToast(`${message} Không thể cập nhật danh sách, vui lòng tải lại trang.`, 'error');
      }
      return;
    }
    if (status === 400) {
      const message = err.apiError?.message || err.response?.data?.message || '';
      if (message.toLowerCase().includes('transfer proof')) {
        setSelectedPayout(prev => prev ? { ...prev, hasProof: false } : prev);
        setWithdrawals(prev => prev.map(w => w.id === selectedPayout?.id ? { ...w, hasProof: false } : w));
        showToast('Lệnh rút chưa có chứng từ. Vui lòng tải chứng từ trước khi hoàn tất.', 'error');
        return;
      }
      showToast(message.toLowerCase().includes('transfer reference')
        ? 'Vui lòng nhập mã tham chiếu ngân hàng hợp lệ.'
        : 'Thông tin xử lý lệnh rút không hợp lệ. Vui lòng kiểm tra lại.', 'error');
      return;
    }
    showToast(err.apiError?.message || err.response?.data?.message || fallback, 'error');
  };

  const handleStartProcessingPayout = async (withdrawalId) => {
    try {
      setActionLoading(true);
      await financeService.processWithdrawal(withdrawalId, {
        status: 'PROCESSING',
        adminNote: 'Admin đang tiến hành kiểm tra và chuyển khoản ngân hàng'
      });
      showToast('Đã chuyển trạng thái lệnh rút sang Đang xử lý (PROCESSING)');
      fetchAllData();
    } catch (err) {
      console.error('Start processing error:', err);
      await handlePayoutError(err, 'Không thể cập nhật trạng thái');
    } finally {
      setActionLoading(false);
    }
  };

  const validProof = (file) => {
    if (!file || file.size === 0 || file.size > 5 * 1024 * 1024) {
      showToast('Chứng từ phải có dung lượng từ 1 byte đến 5 MB.', 'error');
      return false;
    }
    if (!/\.(png|jpe?g|pdf)$/i.test(file.name)) {
      showToast('Chỉ hỗ trợ chứng từ PNG, JPEG hoặc PDF.', 'error');
      return false;
    }
    return true;
  };

  const handleDownloadProof = async (withdrawalId) => {
    try {
      const response = await financeService.getAdminWithdrawalProof(withdrawalId);
      const type = response.headers['content-type'] || '';
      const extension = type.includes('png') ? 'png' : type.includes('jpeg') ? 'jpg' : 'pdf';
      const url = window.URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `chung-tu-${withdrawalId}.${extension}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err.apiError?.message || 'Không thể tải chứng từ. Vui lòng thử lại.', 'error');
    }
  };

  const handleProofUploadedFromModal = async () => {
    await fetchAllData();
    setViewingPayout(prev => (prev ? { ...prev, hasProof: true } : prev));
    showToast('Đã tải chứng từ thành công.');
  };

  const handleCompletePayout = async () => {
    if (!selectedPayout) return;
    if (!transferRefInput.trim()) {
      showToast('Vui lòng nhập mã tham chiếu ngân hàng (FT Code).', 'error');
      return;
    }
    // Backend bắt buộc phải có chứng từ mới được hoàn tất lệnh rút
    if (!selectedPayout.hasProof && !proofFile) {
      showToast('Vui lòng chọn tệp chứng từ chuyển khoản (bắt buộc).', 'error');
      return;
    }
    if (proofFile && !validProof(proofFile)) return;

    try {
      setActionLoading(true);

      // Bước 1: Tải chứng từ lên backend trước nếu có chọn file
      if (proofFile) {
        try {
          await financeService.uploadWithdrawalProof(selectedPayout.id, proofFile);
          setSelectedPayout(prev => prev?.id === selectedPayout.id ? { ...prev, hasProof: true } : prev);
          setWithdrawals(prev => prev.map(w => w.id === selectedPayout.id ? { ...w, hasProof: true } : w));
          setProofFile(null);
        } catch (uploadErr) {
          console.error('Upload withdrawal proof error:', uploadErr);
          try {
            const response = await financeService.getAdminWithdrawals();
            if (!Array.isArray(response.data)) throw new Error('Invalid withdrawal list');
            setWithdrawals(response.data);
            const latest = response.data.find(w => w.id === selectedPayout.id);
            if (!latest || !['PENDING', 'PROCESSING'].includes(latest.status)) {
              setSelectedPayout(null);
              setPayoutModalAction(null);
              setProofFile(null);
              showToast('Lệnh rút không còn chờ xử lý. Danh sách đã được cập nhật.', 'error');
            } else if (latest.hasProof) {
              setSelectedPayout(latest);
              setProofFile(null);
              showToast('Lệnh đã có chứng từ. Vui lòng kiểm tra chứng từ trước khi hoàn tất.', 'info');
            } else {
              setSelectedPayout(latest);
              showToast('Chưa lưu được chứng từ. Vui lòng kiểm tra tệp và thử tải lại.', 'error');
            }
          } catch (refreshErr) {
            console.error('Refresh withdrawal after upload error:', refreshErr);
            showToast('Không xác định được trạng thái chứng từ. Vui lòng tải lại danh sách trước khi thử tiếp.', 'error');
            setSelectedPayout(null);
            setPayoutModalAction(null);
            setProofFile(null);
          }
          return;
        }
      }

      // Bước 2: Hoàn tất lệnh chuyển khoản sau khi chứng từ đã tồn tại trong database
      await financeService.processWithdrawal(selectedPayout.id, {
        status: 'COMPLETED',
        transferReference: transferRefInput.trim(),
        adminNote: adminNoteInput.trim() || 'Đã chuyển khoản thành công qua ngân hàng'
      });

      showToast(`Đã duyệt thành công lệnh rút ${formatCurrency(selectedPayout.amount)}!`, 'success');
      setSelectedPayout(null);
      setPayoutModalAction(null);
      setTransferRefInput('');
      setAdminNoteInput('');
      setProofFile(null);
      await fetchAllData();
    } catch (err) {
      console.error('Complete payout error:', err);
      await handlePayoutError(err, 'Không thể duyệt chuyển khoản');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectPayout = async () => {
    if (!selectedPayout) return;
    if (!adminNoteInput.trim()) {
      showToast('Vui lòng nhập lý do từ chối lệnh rút!', 'error');
      return;
    }
    try {
      setActionLoading(true);
      await financeService.processWithdrawal(selectedPayout.id, {
        status: 'REJECTED',
        adminNote: adminNoteInput.trim()
      });
      showToast(`Đã từ chối lệnh rút của đối tác. Tiền đã được hoàn lại ví.`);
      setSelectedPayout(null);
      setPayoutModalAction(null);
      setAdminNoteInput('');
      fetchAllData();
    } catch (err) {
      console.error('Reject payout error:', err);
      await handlePayoutError(err, 'Không thể từ chối lệnh rút');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Refund Action
  const handleResolveRefund = async () => {
    if (!selectedRefund) return;
    try {
      setActionLoading(true);
      await financeService.resolveRefund(selectedRefund.id, {
        note: refundNoteInput.trim() || 'Admin đã đối soát và hoàn tất hoàn tiền'
      });
      showToast(`Đã xác nhận giải quyết hoàn tiền #${selectedRefund.id.slice(0, 8)} thành công!`);
      setSelectedRefund(null);
      setRefundNoteInput('');
      fetchAllData();
    } catch (err) {
      console.error('Resolve refund error:', err);
      showToast(err.response?.data?.message || 'Không thể giải quyết hoàn tiền', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Escrow Release
  const handleReleaseEscrow = async () => {
    if (!selectedEscrowHold?.eventId) return;
    try {
      setActionLoading(true);
      const res = await financeService.releaseEventEscrow(selectedEscrowHold.eventId, {
        reason: escrowReasonInput.trim() || 'Sự kiện kết thúc thành công, giải phóng tiền cho Organizer'
      });
      showToast(`Đã giải phóng ${Array.isArray(res.data) ? res.data.length : 0} khoản ký quỹ.`);
      setSelectedEscrowHold(null);
      setDetailEvent(null);
      setEscrowReasonInput('Sự kiện kết thúc thành công, giải phóng tiền cho Organizer');
      if (escrowPage > 0 && escrowHolds.length === 1) setEscrowPage(escrowPage - 1);
      else fetchAllData();
    } catch (err) {
      console.error('Release escrow error:', err);
      showToast(err.response?.data?.message || 'Không thể giải phóng Escrow này hoặc đã được giải phóng trước đó', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmBookingRefund = async (holdId, note) => {
    try {
      await financeService.confirmBookingRefund(holdId, note);
      showToast('Đã xác nhận hoàn tiền đặt cọc booking thành công!');
      await Promise.all([fetchBookingRefunds(), fetchAllData()]);
    } catch (err) {
      showToast(
        err.apiError?.message || err.response?.data?.message || 'Không thể xác nhận hoàn tiền đặt cọc.',
        'error'
      );
      throw err;
    }
  };

  const handleSettleBooking = async (bookingId) => {
    try {
      await financeService.settleBooking(bookingId);
      showToast(`Đã quyết toán đơn dịch vụ ${bookingId} thành công!`);
      await Promise.all([fetchShortfalls(), fetchBookingEscrows(), fetchAllData()]);
    } catch (err) {
      showToast(
        err.apiError?.message || err.response?.data?.message || 'Không thể quyết toán đơn dịch vụ.',
        'error'
      );
    }
  };

  const visibleEscrowHolds = escrowHolds.filter(
    (h) => h.releaseBlockedReason !== 'Không thể xác minh sự kiện và nhà tổ chức'
  );

  // Filtered withdrawals
  const filteredWithdrawals = withdrawals.filter(w => {
    if (payoutFilter !== 'ALL' && w.status !== payoutFilter) return false;
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      (w.bankAccount && w.bankAccount.toLowerCase().includes(term)) ||
      (w.accountOwner && w.accountOwner.toLowerCase().includes(term)) ||
      (w.bankName && w.bankName.toLowerCase().includes(term)) ||
      (w.id && w.id.toLowerCase().includes(term))
    );
  });

  // Filtered transactions
  const filteredTransactions = transactions.filter(t => {
    if (trxFilter !== 'ALL' && t.type !== trxFilter) return false;
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      (t.description && t.description.toLowerCase().includes(term)) ||
      (t.id && t.id.toLowerCase().includes(term)) ||
      (t.eventTitle && t.eventTitle.toLowerCase().includes(term))
    );
  });

  return (
    <div className="space-y-6 animate-fade-in pb-16 font-sans text-slate-800 dark:text-slate-100">
      {/* Toast Notification */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
        {toast.visible && (
          <Motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className={`fixed top-6 right-6 z-[9999] px-5 py-3.5 rounded-2xl shadow-xl flex items-center gap-3 text-xs font-bold text-white ${
              toast.type === 'error' ? 'bg-rose-600' : toast.type === 'info' ? 'bg-indigo-600' : 'bg-emerald-600'
            }`}
          >
            {toast.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{toast.message}</span>
          </Motion.div>
        )}
      </AnimatePresence>,
        document.body
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Quản trị Tài chính & Dòng tiền
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-1">
            Theo dõi doanh thu nền tảng, xét duyệt giải ngân Organizer và đối soát giao dịch hệ thống
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-md shadow-indigo-600/20 active:scale-95 cursor-pointer"
            title="Xuất báo cáo tài chính định dạng Excel / CSV"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Xuất báo cáo tài chính</span>
          </button>
        </div>
      </div>

      {/* 4 Financial KPI Cards (Real Data from Ledger) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Tổng doanh thu bán vé"
          value={formatCurrency(overview.totalRevenue)}
          subtext="Doanh thu vé sự kiện"
          icon={DollarSign}
          iconBg="bg-indigo-50"
          iconColor="text-indigo-600"
        />
        <StatCard
          title="Tiền dịch vụ thu qua PayOS"
          value={formatCurrency(overview.bookingPaymentVolume || 0)}
          subtext={<>
            Cọc: {formatCurrency(overview.bookingDepositTotal)}<br />
            Đóng bù: {formatCurrency(overview.bookingShortfallTotal)}
          </>}
          icon={Building}
          iconBg="bg-purple-50"
          iconColor="text-purple-600"
        />
        <StatCard
          title="Quỹ ký quỹ đang giữ"
          value={formatCurrency(Number(overview.heldTicketEscrow || 0) + Number(overview.heldBookingEscrow || 0))}
          subtext={`Vé: ${formatCurrency(overview.heldTicketEscrow || 0)} · Cọc: ${formatCurrency(overview.heldBookingEscrow || 0)}`}
          icon={Layers}
          iconBg="bg-sky-50"
          iconColor="text-sky-600"
        />
        <StatCard
          title="Hoa hồng sàn đã thu"
          value={formatCurrency(overview.platformFee)}
          subtext={
            overview.commissionRate !== undefined && overview.commissionRate !== null
              ? `Biểu phí cấu hình: ${overview.commissionRate}%`
              : 'Lấy theo cài đặt Admin'
          }
          icon={ShieldCheck}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
        />
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-6 pt-4 gap-2">
          <button
            onClick={() => setActiveTab('payouts')}
            title="Duyệt Rút Tiền"
            className={`pb-4 px-1.5 text-[11px] xl:text-xs font-black transition relative flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'payouts' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <Wallet className="w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0" />
            Duyệt rút tiền ({withdrawals.filter(w => w.status === 'PENDING').length})
            {activeTab === 'payouts' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400 rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('refunds')}
            title="Hoàn tiền vé"
            className={`pb-4 px-1.5 text-[11px] xl:text-xs font-black transition relative flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'refunds' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0" />
            Hoàn tiền vé ({refunds.length})
            {activeTab === 'refunds' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400 rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('booking-refunds')}
            title="Hoàn cọc dịch vụ"
            className={`pb-4 px-1.5 text-[11px] xl:text-xs font-black transition relative flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'booking-refunds' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0" />
            Hoàn cọc dịch vụ ({bookingRefunds.length})
            {activeTab === 'booking-refunds' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400 rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('escrow')}
            title="Giải phóng Ký Quỹ (Escrow)"
            className={`pb-4 px-1.5 text-[11px] xl:text-xs font-black transition relative flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'escrow' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0" />
            Ký quỹ (Escrow)
            {activeTab === 'escrow' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400 rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('transactions')}
            title="Lịch sử Giao dịch"
            className={`pb-4 px-1.5 text-[11px] xl:text-xs font-black transition relative flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'transactions' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0" />
            Lịch sử giao dịch ({transactions.length})
            {activeTab === 'transactions' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400 rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('shortfalls')}
            title="Công nợ dịch vụ"
            className={`pb-4 px-1.5 text-[11px] xl:text-xs font-black transition relative flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'shortfalls' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0" />
            Công nợ dịch vụ ({shortfalls.length})
            {activeTab === 'shortfalls' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400 rounded-full" />
            )}
          </button>

        </div>

        {/* TAB 1: PAYOUT MANAGEMENT */}
        {activeTab === 'payouts' && (
          <div className="p-6 space-y-5">
            {/* Filter Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                {['ALL', 'PENDING', 'PROCESSING', 'COMPLETED', 'REJECTED'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setPayoutFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition ${
                      payoutFilter === st
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {st === 'ALL'
                      ? 'Tất cả'
                      : st === 'PENDING'
                      ? 'Chờ duyệt'
                      : st === 'PROCESSING'
                      ? 'Đang chuyển'
                      : st === 'COMPLETED'
                      ? 'Đã chuyển'
                      : 'Đã từ chối'}
                  </button>
                ))}
              </div>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Tìm tài khoản, số TK, mã..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none focus:border-indigo-500 font-medium"
                />
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              </div>
            </div>

            {/* Payouts Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase w-[11%]">Mã yêu cầu</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase w-[11%]">Đối tượng</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase w-[13%]">Thời gian</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase w-[22%]">Tài khoản nhận</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center w-[13%]">Số tiền rút</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center w-[12%]">Trạng thái</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center w-[18%]">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredWithdrawals.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400 italic">
                        Không có yêu cầu rút tiền nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredWithdrawals.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                        <td className="py-3.5 px-4 font-mono font-bold">
                          <button
                            type="button"
                            onClick={() => {
                              setViewingPayout(w);
                              setIsDetailModalOpen(true);
                            }}
                            className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 hover:underline cursor-pointer font-bold transition text-left"
                            title="Xem chi tiết lệnh rút"
                          >
                            #{String(w.id).substring(0, 8).toUpperCase()}
                          </button>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                              w.payeeType === 'VENDOR'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                                : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300'
                            }`}
                          >
                            {getPayeeTypeLabel(w.payeeType)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 font-medium">
                          {formatDate(w.requestedAt)}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-slate-900 dark:text-white">{w.bankName}</p>
                          <p className="text-[11px] text-slate-400 font-mono">
                            {w.bankAccount} · <span className="uppercase">{w.accountOwner}</span>
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-center font-black font-mono text-slate-900 dark:text-white text-sm">
                          {formatCurrency(w.amount)}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase ${
                              w.status === 'COMPLETED'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                : w.status === 'PROCESSING'
                                ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                                : w.status === 'REJECTED'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                            }`}
                          >
                            {w.status === 'COMPLETED'
                              ? 'Đã chuyển'
                              : w.status === 'PROCESSING'
                              ? 'Đang chuyển'
                              : w.status === 'REJECTED'
                              ? 'Từ chối'
                              : 'Chờ duyệt'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {w.status === 'PENDING' && (
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleStartProcessingPayout(w.id)}
                                className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300 rounded-lg font-bold text-[11px] transition cursor-pointer"
                              >
                                Nhận xử lý
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTransferRefInput('');
                                  setAdminNoteInput('');
                                  setProofFile(null);
                                  setSelectedPayout(w);
                                  setPayoutModalAction('COMPLETE');
                                }}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] transition shadow-xs cursor-pointer"
                              >
                                Duyệt chuyển
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPayout(w);
                                  setPayoutModalAction('REJECT');
                                }}
                                className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 rounded-lg font-bold text-[11px] transition cursor-pointer"
                              >
                                Từ chối
                              </button>
                            </div>
                          )}
                          {w.status === 'PROCESSING' && (
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setTransferRefInput('');
                                  setAdminNoteInput('');
                                  setProofFile(null);
                                  setSelectedPayout(w);
                                  setPayoutModalAction('COMPLETE');
                                }}
                                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] transition shadow-xs cursor-pointer"
                              >
                                Hoàn tất chuyển
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPayout(w);
                                  setPayoutModalAction('REJECT');
                                }}
                                className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 rounded-lg font-bold text-[11px] transition cursor-pointer"
                              >
                                Từ chối
                              </button>
                            </div>
                          )}
                          {w.status === 'COMPLETED' && (
                            <div className="flex items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingPayout(w);
                                  setIsDetailModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 font-bold text-xs transition cursor-pointer shadow-xs"
                                title="Xem chi tiết lệnh rút"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Xem chi tiết
                              </button>
                              {w.hasProof && (
                                <button
                                  type="button"
                                  onClick={() => handleDownloadProof(w.id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition cursor-pointer"
                                  title="Tải tệp chứng từ về máy"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Tải về
                                </button>
                              )}
                            </div>
                          )}
                          {w.status === 'REJECTED' && (
                            <div className="flex justify-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingPayout(w);
                                  setIsDetailModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-bold transition cursor-pointer"
                                title={`Lý do: ${w.note || 'Từ chối'}. Bấm để xem chi tiết`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Xem chi tiết
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: REFUND QUEUE */}
        {activeTab === 'refunds' && (
          <div className="p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex gap-2">
                {['REQUIRED', 'RESOLVED', 'ALL'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setRefundFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition ${
                      refundFilter === st
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {st === 'REQUIRED' ? 'Cần hoàn tiền' : st === 'RESOLVED' ? 'Đã giải quyết' : 'Tất cả'}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-400">
                Các khoản tiền phát sinh sau khi đơn huỷ hoặc bị lệch số tiền
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase">Mã Refund</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase">Khách hàng</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase">Lý do phát sinh</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase text-right">Số tiền hoàn</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center">Trạng thái</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {refunds.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 italic">
                        Không có yêu cầu hoàn tiền nào trong danh sách.
                      </td>
                    </tr>
                  ) : (
                    refunds.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                        <td className="py-3.5 px-4 font-mono font-bold text-purple-600 dark:text-purple-400">
                          #{String(r.id).substring(0, 8).toUpperCase()}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-slate-900 dark:text-white">{r.attendeeName || 'Khách hàng'}</p>
                          <p className="text-[11px] text-slate-400">{r.attendeeEmail}</p>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 max-w-xs leading-relaxed">
                          {r.reason}
                        </td>
                        <td className="py-3.5 px-4 text-right font-black font-mono text-purple-600 dark:text-purple-400 text-sm">
                          {formatCurrency(r.amount)}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase ${
                              r.status === 'RESOLVED'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                            }`}
                          >
                            {r.status === 'RESOLVED' ? 'Đã giải quyết' : 'Cần xử lý'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {r.status === 'REQUIRED' ? (
                            <button
                              onClick={() => setSelectedRefund(r)}
                              className="px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold text-[11px] transition shadow-sm"
                            >
                              Xác nhận hoàn
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 font-medium">
                              {r.resolvedAt ? formatDate(r.resolvedAt) : 'Đã duyệt'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: ESCROW HOLDS MANAGEMENT */}
        {activeTab === 'escrow' && (
          <div className="p-6 space-y-5">
            {/* Header */}
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-indigo-600" />
                Danh sách tiền ký quỹ Escrow
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {escrowScope === 'organizer'
                  ? 'Quỹ tiền vé sự kiện đang tạm giữ. Admin giải phóng sau khi sự kiện hoàn thành và đã quyết toán hết các đơn dịch vụ liên quan.'
                  : 'Quỹ tiền đặt cọc thuê dịch vụ của Nhà cung cấp. Hệ thống tự động quyết toán về ví Nhà cung cấp sau khi nghiệm thu theo biểu phí Admin cài đặt.'}
              </p>
            </div>

            {/* Filters Bar: Role Filter (left) & Status Filter (right) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 gap-1">
                {[
                  { key: 'organizer', label: 'Nhà tổ chức' },
                  { key: 'vendor', label: 'Nhà cung cấp dịch vụ' },
                ].map((scope) => (
                  <button
                    key={scope.key}
                    type="button"
                    onClick={() => {
                      setEscrowScope(scope.key);
                      setDetailEvent(null);
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                      escrowScope === scope.key
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {scope.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                {Object.entries(ESCROW_STATUSES).map(([key, { label }]) => ({ key, label })).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setEscrowPage(0);
                      setBookingEscrowPage(0);
                      setDetailEvent(null);
                      setEscrowFilter(tab.key);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                      escrowFilter === tab.key
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {escrowScope === 'organizer' ? (
              <>
                {/* Organizer Ticket Escrow Table */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1000px] table-fixed text-left text-xs">
                      <colgroup>
                        <col className="w-[21%]" />
                        <col className="w-[10%]" />
                        <col className="w-[10%]" />
                        <col className="w-[8%]" />
                        <col className="w-[11%]" />
                        <col className="w-[12%]" />
                        <col className="w-[11%]" />
                        <col className="w-[17%]" />
                      </colgroup>
                      <thead className="bg-slate-50/90 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-100 dark:border-slate-800 uppercase text-[11px] tracking-wide">
                        <tr>
                          <th className="py-3.5 px-4">Sự kiện</th>
                          <th className="py-3.5 px-3 text-right whitespace-nowrap">Tổng vé thu</th>
                          <th className="py-3.5 px-3 text-right whitespace-nowrap">Trích trả DV</th>
                          <th className="py-3.5 px-3 text-right whitespace-nowrap">Phí sàn</th>
                          <th className="py-3.5 px-3 text-right whitespace-nowrap">BTC thực nhận</th>
                          <th className="py-3.5 px-3 text-center whitespace-nowrap">Kết thúc</th>
                          <th className="py-3.5 px-3 text-center whitespace-nowrap">Trạng thái</th>
                          <th className="py-3.5 px-4 text-center whitespace-nowrap">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {visibleEscrowHolds.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                              <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-slate-300 opacity-60" />
                              {escrowError || 'Không có khoản tiền ký quỹ vé nào ở trạng thái này.'}
                            </td>
                          </tr>
                        ) : (
                          visibleEscrowHolds.map((h) => (
                            <tr key={h.eventId || 'unidentified'} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition">
                              <td className="py-3.5 px-4 max-w-[230px]">
                                <p className="font-bold text-slate-900 dark:text-white truncate" title={h.eventTitle || 'Không xác định'}>
                                  {h.eventTitle || 'Không xác định'}
                                </p>
                                {h.eventId && (
                                  <span className="font-mono text-[11px] text-slate-400 block mt-0.5">
                                    #{String(h.eventId).substring(0, 8).toUpperCase()}
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-3 text-right whitespace-nowrap font-bold text-slate-900 dark:text-white tabular-nums">
                                {formatCurrency(h.amount)}
                              </td>
                              <td className="py-3.5 px-3 text-right whitespace-nowrap font-semibold text-purple-600 dark:text-purple-400 tabular-nums">
                                {Number(h.consumedAmount || 0) > 0 ? formatCurrency(h.consumedAmount) : '—'}
                              </td>
                              <td className="py-3.5 px-3 text-right whitespace-nowrap font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                                {isRefundEscrow(h.status) ? '—' : formatCurrency(h.feeAmount)}
                              </td>
                              <td className="py-3.5 px-3 text-right whitespace-nowrap font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {isRefundEscrow(h.status) ? '—' : formatCurrency(h.netAmount)}
                              </td>
                              <td className="py-3.5 px-3 text-center whitespace-nowrap text-slate-500 dark:text-slate-400 tabular-nums">
                                {h.eventEndDate ? formatDate(h.eventEndDate) : 'Chưa rõ'}
                              </td>
                              <td className="py-3.5 px-3 text-center">
                                <span
                                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${
                                    (ESCROW_STATUSES[h.status] || ESCROW_STATUSES.HELD).className
                                  }`}
                                >
                                  {ESCROW_STATUSES[h.status]?.label || h.status}
                                </span>
                                {h.status === 'HELD' && !h.releaseEligible && h.releaseBlockedReason && (
                                  <span
                                    className="block text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 px-2 py-0.5 rounded font-medium mt-1 leading-snug max-w-[160px] mx-auto"
                                    title={h.releaseBlockedReason}
                                  >
                                    {h.releaseBlockedReason}
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-center whitespace-nowrap">
                                <div className="inline-flex items-center justify-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => { setDetailHolds([]); setDetailPage(0); setDetailEvent(h); }}
                                    className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/40 text-indigo-600 hover:text-indigo-700 border border-indigo-200 dark:border-indigo-800/60 text-xs font-bold transition shadow-2xs whitespace-nowrap shrink-0 cursor-pointer active:scale-95"
                                    title="Xem danh sách chi tiết các khoản ký quỹ"
                                  >
                                    <span>Chi tiết</span>
                                  </button>
                                  {h.status === 'HELD' && h.releaseEligible && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedEscrowHold(h);
                                        setEscrowReasonInput('Sự kiện kết thúc thành công, giải phóng tiền cho Organizer');
                                      }}
                                      className="inline-flex items-center px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-sm whitespace-nowrap shrink-0 active:scale-95 cursor-pointer"
                                      title="Giải phóng tiền ký quỹ về ví Organizer"
                                    >
                                      <span>Giải phóng</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Pagination */}
                <div className="flex justify-between items-center pt-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Trang {escrowPage + 1} / {Math.max(1, escrowTotalPages)}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={escrowPage === 0 || loading}
                      onClick={() => setEscrowPage(p => p - 1)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-2xs"
                      title="Trang trước"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-bold text-slate-700 dark:text-slate-300 px-1">
                      {escrowPage + 1}
                    </span>
                    <button
                      type="button"
                      disabled={loading || escrowPage + 1 >= escrowTotalPages}
                      onClick={() => setEscrowPage(p => p + 1)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-2xs"
                      title="Trang sau"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isRefundEscrow(escrowFilter) && (
                  <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-medium">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>
                        Đây là sổ đối soát các khoản tiền vé đã tách khỏi diện giải ngân cho Ban tổ chức (chế độ chỉ xem). Để xác nhận chuyển khoản hoàn tiền vé cho Khách hàng, thao tác tại tab <strong>Hoàn tiền vé</strong>.
                      </span>
                    </div>
                    {escrowFilter === 'REFUND_PENDING' && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('refunds')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition cursor-pointer shrink-0"
                      >
                        <span>Mở tab Hoàn tiền vé</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <BookingEscrowSection
                rows={bookingEscrows}
                loading={bookingEscrowsLoading}
                error={bookingEscrowsError}
                statusFilter={escrowFilter}
                page={bookingEscrowPage}
                totalPages={bookingEscrowTotalPages}
                escrowStatuses={ESCROW_STATUSES}
                isRefundEscrow={isRefundEscrow}
                commissionRate={overview.commissionRate}
                onPageChange={setBookingEscrowPage}
                onSettleBooking={handleSettleBooking}
                onOpenBookingRefunds={() => {
                  setBookingRefundFilter('REFUND_PENDING');
                  setActiveTab('booking-refunds');
                }}
                formatCurrency={formatCurrency}
                formatDate={formatDate}
              />
            )}
          </div>
        )}

        {/* TAB 4: TRANSACTIONS (LEDGER) */}
        {activeTab === 'transactions' && (
          <div className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {['ALL', 'TICKET_SALE', 'BOOKING_DEPOSIT', 'BOOKING_SHORTFALL', 'PLATFORM_FEE', 'WITHDRAWAL', 'REFUND'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setTrxFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                      trxFilter === st
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {st === 'ALL' ? 'Tất cả' : TRANSACTION_TYPE_META[st]?.label || st}
                  </button>
                ))}
              </div>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Tìm giao dịch, sự kiện..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none focus:border-indigo-500 font-medium"
                />
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase">Mã bút toán</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase">Thời gian</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase">Loại giao dịch</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase">Nội dung</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase text-right">Số tiền</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 italic">
                        Không có giao dịch nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-700 dark:text-slate-300">
                          #{String(t.id).substring(0, 8).toUpperCase()}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 font-medium">
                          {formatDate(t.createdAt)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase ${
                              TRANSACTION_TYPE_META[t.type]?.className || 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {TRANSACTION_TYPE_META[t.type]?.label || t.type}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 max-w-xs truncate text-slate-800 dark:text-slate-200">
                          {t.description || t.eventTitle || 'Giao dịch hệ thống'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-black font-mono text-sm">
                          <span
                            className={
                              t.type === 'WITHDRAWAL' || t.type === 'REFUND'
                                ? 'text-rose-600'
                                : 'text-emerald-600'
                            }
                          >
                            {formatCurrency(t.amount)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700">
                            {t.status || 'SUCCESS'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: BOOKING REFUNDS */}
        {activeTab === 'booking-refunds' && (
          <BookingRefundsTab
            rows={bookingRefunds}
            loading={bookingRefundsLoading}
            error={bookingRefundsError}
            statusFilter={bookingRefundFilter}
            onStatusFilterChange={setBookingRefundFilter}
            onRetry={fetchBookingRefunds}
            onConfirmRefund={handleConfirmBookingRefund}
            formatCurrency={formatCurrency}
            formatDate={formatDate}
          />
        )}

        {/* TAB: OUTSTANDING BOOKING SHORTFALLS */}
        {activeTab === 'shortfalls' && (
          <BookingShortfallsSection
            rows={shortfalls}
            loading={shortfallsLoading}
            error={shortfallsError}
            onRetry={fetchShortfalls}
            onSettleBooking={handleSettleBooking}
            formatCurrency={formatCurrency}
            formatDate={formatDate}
          />
        )}

      </div>

            {typeof document !== 'undefined' && createPortal(
        <>
          {/* MODAL: DUYỆT CHUYỂN KHOẢN (COMPLETE PAYOUT) */}
      <AnimatePresence>
        {selectedPayout && payoutModalAction === 'COMPLETE' && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 dark:border-slate-800 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="font-black text-slate-900 dark:text-white text-base flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  Xác nhận chuyển khoản ngân hàng
                </h3>
                <button
                  disabled={actionLoading}
                  onClick={() => {
                    setSelectedPayout(null);
                    setPayoutModalAction(null);
                  }}
                  className="p-1 hover:bg-slate-100 rounded-lg text-slate-400"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">Số tiền giải ngân:</span>
                  <span className="font-black text-emerald-600 font-mono text-sm">
                    {formatCurrency(selectedPayout.amount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Ngân hàng:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedPayout.bankName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Số tài khoản:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">{selectedPayout.bankAccount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Chủ tài khoản:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 uppercase">{selectedPayout.accountOwner}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Mã tham chiếu ngân hàng (FT Code) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  placeholder="VD: FT26051890123"
                  value={transferRefInput}
                  onChange={(e) => setTransferRefInput(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Ghi chú kế toán
                </label>
                <input
                  type="text"
                  placeholder="Đã chuyển thành công qua Internet Banking"
                  value={adminNoteInput}
                  onChange={(e) => setAdminNoteInput(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="withdrawal-proof" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Chứng từ chuyển khoản {selectedPayout.hasProof ? '' : <span className="text-rose-500">*</span>}
                </label>
                {selectedPayout.hasProof ? (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Lệnh này đã có chứng từ xác nhận chuyển khoản.</span>
                    <button type="button" onClick={() => handleDownloadProof(selectedPayout.id)}
                      className="font-bold underline text-emerald-700 dark:text-emerald-300 shrink-0">
                      Tải để kiểm tra
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      id="withdrawal-proof"
                      type="file"
                      accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
                      disabled={actionLoading}
                      onChange={(event) => setProofFile(event.target.files?.[0] || null)}
                      className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
                    />
                    <p className="text-[11px] text-slate-400">
                      Bắt buộc tải lên ảnh chụp GD hoặc ủy nhiệm chi PDF (tối đa 5 MB).
                    </p>
                  </>
                )}
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => {
                    setSelectedPayout(null);
                    setPayoutModalAction(null);
                  }}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={actionLoading || !transferRefInput.trim() || (!selectedPayout.hasProof && !proofFile)}
                  onClick={handleCompletePayout}
                  className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black transition shadow-sm cursor-pointer disabled:cursor-not-allowed"
                >
                  {actionLoading ? 'Đang hạch toán...' : 'Xác nhận hoàn tất'}
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: TỪ CHỐI RÚT TIỀN (REJECT PAYOUT) */}
      <AnimatePresence>
        {selectedPayout && payoutModalAction === 'REJECT' && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 dark:border-slate-800 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="font-black text-rose-600 text-base flex items-center gap-2">
                  <XCircle className="w-5 h-5" />
                  Từ chối lệnh rút tiền
                </h3>
                <button
                  onClick={() => {
                    setSelectedPayout(null);
                    setPayoutModalAction(null);
                  }}
                  className="p-1 hover:bg-slate-100 rounded-lg text-slate-400"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                Khi từ chối, số tiền <strong>{formatCurrency(selectedPayout.amount)}</strong> sẽ được tự động hoàn lại số dư khả dụng của Organizer.
              </p>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Lý do từ chối giải ngân <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows="3"
                  placeholder="Nhập lý do cụ thể (VD: Sai số tài khoản ngân hàng, tên không khớp...)"
                  value={adminNoteInput}
                  onChange={(e) => setAdminNoteInput(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-none text-xs outline-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPayout(null);
                    setPayoutModalAction(null);
                  }}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={actionLoading || !adminNoteInput.trim()}
                  onClick={handleRejectPayout}
                  className="flex-1 py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl text-xs font-black transition shadow-sm"
                >
                  {actionLoading ? 'Đang từ chối...' : 'Xác nhận từ chối'}
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: XÁC NHẬN HOÀN TIỀN (RESOLVE REFUND) */}
      <AnimatePresence>
        {selectedRefund && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 dark:border-slate-800 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="font-black text-slate-900 dark:text-white text-base flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-purple-600" />
                  Xác nhận hoàn tiền cho khách
                </h3>
                <button
                  onClick={() => setSelectedRefund(null)}
                  className="p-1 hover:bg-slate-100 rounded-lg text-slate-400"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">Khách hàng:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedRefund.attendeeName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Email:</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">{selectedRefund.attendeeEmail}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Số tiền hoàn:</span>
                  <span className="font-black text-purple-600 font-mono text-sm">{formatCurrency(selectedRefund.amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Lý do:</span>
                  <span className="text-slate-700 dark:text-slate-300 italic">{selectedRefund.reason}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Ghi chú hoàn tất (Mã giao dịch hoàn PayOS / Ngân hàng)
                </label>
                <input
                  type="text"
                  placeholder="VD: Đã chuyển khoản hoàn tiền ngày 27/10/2026..."
                  value={refundNoteInput}
                  onChange={(e) => setRefundNoteInput(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedRefund(null)}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleResolveRefund}
                  className="flex-1 py-3 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-xl text-xs font-black transition shadow-sm"
                >
                  {actionLoading ? 'Đang lưu...' : 'Xác nhận hoàn tất'}
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: GIẢI PHÓNG TIỀN KÝ QUỸ ESCROW (1 CHẠM) */}
      <AnimatePresence>
        {selectedEscrowHold && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 dark:border-slate-800 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="font-black text-slate-900 dark:text-white text-base flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-indigo-600" />
                  Xác nhận giải phóng tiền ký quỹ
                </h3>
                <button
                  onClick={() => setSelectedEscrowHold(null)}
                  className="p-1 hover:bg-slate-100 rounded-lg text-slate-400"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl text-xs space-y-2.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Sự kiện:</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {selectedEscrowHold.eventTitle || selectedEscrowHold.eventId}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Số khoản ký quỹ:</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {selectedEscrowHold.count}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200/50 dark:border-slate-700 pt-2">
                  <span className="text-slate-400">Tổng tiền ký quỹ:</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                    {formatCurrency(selectedEscrowHold.amount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Khấu trừ phí sàn:</span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    -{formatCurrency(selectedEscrowHold.feeAmount)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200/50 dark:border-slate-700 pt-2">
                  <span className="text-slate-900 dark:text-white font-bold">Thực chuyển ví BTC (Net):</span>
                  <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 text-base">
                    {formatCurrency(selectedEscrowHold.netAmount)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Lý do giải phóng ký quỹ <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="VD: Sự kiện đã diễn ra thành công, không có khiếu nại"
                  value={escrowReasonInput}
                  onChange={(e) => setEscrowReasonInput(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none font-medium"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedEscrowHold(null)}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={actionLoading || !escrowReasonInput.trim()}
                  onClick={handleReleaseEscrow}
                  className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow-sm flex items-center justify-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {actionLoading ? 'Đang hạch toán...' : 'Xác nhận giải phóng'}
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: CHI TIẾT KÝ QUỸ ESCROW */}
      <AnimatePresence>
        {detailEvent && (
          <div
            onClick={() => setDetailEvent(null)}
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          >
            <Motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-5xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0" />
                    <h3 className="font-black text-slate-900 dark:text-white text-base truncate">
                      Chi tiết ký quỹ: {detailEvent.eventTitle || detailEvent.eventId || 'Chưa xác định sự kiện'}
                    </h3>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                        (ESCROW_STATUSES[detailEvent.status] || ESCROW_STATUSES.HELD).className
                      }`}
                    >
                      {ESCROW_STATUSES[detailEvent.status]?.label || detailEvent.status}
                    </span>
                  </div>
                  {detailEvent.eventId && (
                    <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                      Mã sự kiện: #{String(detailEvent.eventId).substring(0, 8).toUpperCase()}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDetailEvent(null)}
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition shrink-0 cursor-pointer"
                  title="Đóng chi tiết"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Summary Strip */}
              <div className="px-6 py-3 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div className="bg-white dark:bg-slate-900 rounded-xl px-3.5 py-2.5 border border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-400 block">Số khoản ký quỹ</span>
                  <span className="font-black text-slate-900 dark:text-white text-sm tabular-nums">{detailEvent.count}</span>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-xl px-3.5 py-2.5 border border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-400 block">Tổng tiền vé thu</span>
                  <span className="font-black text-slate-900 dark:text-white text-sm tabular-nums">{formatCurrency(detailEvent.amount)}</span>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-xl px-3.5 py-2.5 border border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-400 block">Đã trích trả DV</span>
                  <span className="font-black text-purple-600 dark:text-purple-400 text-sm tabular-nums">
                    {Number(detailEvent.consumedAmount || 0) > 0 ? formatCurrency(detailEvent.consumedAmount) : '—'}
                  </span>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-xl px-3.5 py-2.5 border border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-400 block">Phí sàn</span>
                  <span className="font-black text-amber-600 dark:text-amber-400 text-sm tabular-nums">
                    {isRefundEscrow(detailEvent.status) ? '—' : formatCurrency(detailEvent.feeAmount)}
                  </span>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-xl px-3.5 py-2.5 border border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-400 block">BTC thực nhận</span>
                  <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm tabular-nums">
                    {isRefundEscrow(detailEvent.status) ? '—' : formatCurrency(detailEvent.netAmount)}
                  </span>
                </div>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {detailError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-300 text-xs font-medium">
                    {detailError}
                  </div>
                )}

                {detailLoading ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                    <RefreshCw className="w-6 h-6 animate-spin text-indigo-500" />
                    <span>Đang tải danh sách khoản ký quỹ...</span>
                  </div>
                ) : detailHolds.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-slate-300 opacity-60" />
                    {detailError ? 'Không có dữ liệu hiển thị.' : 'Không có khoản ký quỹ trên trang này.'}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/90 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-100 dark:border-slate-800 uppercase text-[11px]">
                        <tr>
                          <th className="py-3 px-3.5">Mã ký quỹ</th>
                          <th className="py-3 px-3">Mục đích / Booking</th>
                          <th className="py-3 px-3 whitespace-nowrap">Đối tượng</th>
                          <th className="py-3 px-3">Mã đăng ký</th>
                          <th className="py-3 px-3 text-right whitespace-nowrap">Số tiền</th>
                          <th className="py-3 px-3 text-right whitespace-nowrap">Trích trả DV</th>
                          <th className="py-3 px-3 text-right whitespace-nowrap">Phí sàn</th>
                          <th className="py-3 px-3 text-right whitespace-nowrap">Thực nhận</th>
                          <th className="py-3 px-3.5 text-center whitespace-nowrap">Ngày tạm giữ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {detailHolds.map((h) => (
                          <tr key={h.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition">
                            <td className="py-3 px-3.5 max-w-[130px]">
                              <span className="font-mono text-slate-700 dark:text-slate-300 block truncate" title={h.id}>
                                {h.id}
                              </span>
                              {h.releaseBlockedReason && (
                                <span className="block text-[10px] text-amber-700 dark:text-amber-300 mt-0.5 leading-snug">
                                  {h.releaseBlockedReason}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 max-w-[140px]">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap ${
                                  h.purpose === 'SERVICE_BOOKING'
                                    ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300'
                                    : 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                                }`}
                              >
                                {getPurposeLabel(h.purpose)}
                              </span>
                              {h.bookingId && (
                                <span className="block font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate" title={h.bookingId}>
                                  {h.bookingId}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  h.payeeType === 'VENDOR'
                                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                                    : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300'
                                }`}
                              >
                                {getPayeeTypeLabel(h.payeeType)}
                              </span>
                            </td>
                            <td className="py-3 px-3 max-w-[130px]">
                              <span className="font-mono text-slate-600 dark:text-slate-300 block truncate" title={h.registrationId}>
                                {h.registrationId || '—'}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                              {formatCurrency(h.amount)}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold text-purple-600 dark:text-purple-400 whitespace-nowrap tabular-nums">
                              {Number(h.consumedAmount || 0) > 0 ? formatCurrency(h.consumedAmount) : '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap tabular-nums">
                              {isRefundEscrow(h.status) ? '—' : formatCurrency(h.feeAmount)}
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap tabular-nums">
                              {isRefundEscrow(h.status) ? '—' : formatCurrency(h.netAmount)}
                            </td>
                            <td className="py-3 px-3.5 text-center text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                              {formatDate(h.heldAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Trang {detailPage + 1} / {Math.max(1, detailTotalPages)}</span>
                  <button
                    type="button"
                    disabled={detailPage === 0 || detailLoading}
                    onClick={() => setDetailPage(p => p - 1)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    title="Trang trước"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={detailLoading || detailPage + 1 >= detailTotalPages}
                    onClick={() => setDetailPage(p => p + 1)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    title="Trang sau"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  {detailEvent.status === 'HELD' && detailEvent.releaseEligible && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailEvent;
                        setDetailEvent(null);
                        setSelectedEscrowHold(target);
                        setEscrowReasonInput('Sự kiện kết thúc thành công, giải phóng tiền cho Organizer');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-sm cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Giải phóng ký quỹ</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDetailEvent(null)}
                    className="px-4 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: CHI TIẾT LỆNH RÚT & XEM TRƯỚC CHỨNG TỪ */}
      <WithdrawalDetailModal
        isOpen={isDetailModalOpen}
        onClose={() => {
          setIsDetailModalOpen(false);
          setViewingPayout(null);
        }}
        withdrawal={viewingPayout}
        role="admin"
        onProofUploaded={handleProofUploadedFromModal}
      />
        </>,
        document.body
      )}
    </div>
  );
};

export default AdminFinancePage;
