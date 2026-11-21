import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  Clock,
  CheckCircle2,
  AlertCircle,
  Layers,
  History,
  Download,
  Loader2,
  Eye,
  Search,
  Landmark,
  Building2,
  CreditCard,
  FileText,
  ShoppingBag,
  ExternalLink
} from 'lucide-react';
import toast from 'react-hot-toast';
import StatCard from '@/components/ui/StatCard';
import WithdrawalDetailModal from '@/components/modals/WithdrawalDetailModal';
import TransactionHistoryModal from '@/pages/organizer/finance/components/TransactionHistoryModal';
import VendorWithdrawalModal from './components/VendorWithdrawalModal';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import { financeService } from '@/services/organizer/financeService';
import { useAuth } from '@/stores/useAuth';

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

const WITHDRAWAL_STATUS_MAP = {
  PENDING: { label: 'Chờ duyệt', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  PROCESSING: { label: 'Đang xử lý', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  COMPLETED: { label: 'Đã chuyển tiền', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REJECTED: { label: 'Bị từ chối', badge: 'bg-rose-50 text-rose-700 border-rose-200' }
};

const ORDER_STATUS_MAP = {
  REQUESTED: { label: 'Yêu cầu mới', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  ACCEPTED: { label: 'Đã nhận đơn', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  CONFIRMED: { label: 'Đã cọc - Chuẩn bị', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  IN_PROGRESS: { label: 'Đang triển khai', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
  COMPLETED: { label: 'Đã nghiệm thu', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CANCELLED: { label: 'Đã hủy', badge: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export const VendorFinancePage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  // State modals
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [isTrxModalOpen, setIsTrxModalOpen] = useState(false);
  const [selectedWithdrawalDetail, setSelectedWithdrawalDetail] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  // Data states
  const [bookings, setBookings] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);

  // Tabs & Filters
  const [activeTab, setActiveTab] = useState('contracts'); // 'contracts' | 'withdrawals'
  const [contractStatusFilter, setContractStatusFilter] = useState('ALL');
  const [contractSearch, setContractSearch] = useState('');
  const [withdrawalFilter, setWithdrawalFilter] = useState('ALL');
  const [withdrawalSearch, setWithdrawalSearch] = useState('');
  const [timeRange, setTimeRange] = useState('year'); // 'week' | 'month' | 'year'

  // Banking Info (from vendor settings or default)
  const [bankInfo, setBankInfo] = useState({
    bankName: 'Vietcombank - Ngân hàng Ngoại thương Việt Nam',
    accountNumber: '0071001234567',
    accountHolder: (user?.fullName || 'ĐỐI TÁC CUNG CẤP VENDOR').toUpperCase(),
    branch: 'Chi nhánh TP. Hồ Chí Minh'
  });

  // Load finance and orders data
  const loadFinanceData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fetch bookings for this vendor
      let fetchedBookings = [];
      if (user?.id) {
        try {
          fetchedBookings = await marketplaceService.getBookings({ vendorId: user.id });
        } catch (e) {
          console.warn('Get bookings by vendorId error:', e);
        }
      }
      if (!fetchedBookings || fetchedBookings.length === 0) {
        const all = await marketplaceService.getBookings();
        fetchedBookings = (all || []).filter(
          (b) => b.vendorId === user?.id || (user?.email && b.vendorEmail === user?.email)
        );
        if (fetchedBookings.length === 0) fetchedBookings = all || [];
      }
      setBookings(Array.isArray(fetchedBookings) ? fetchedBookings : []);

      // 2. Fetch withdrawal records
      let storedWithdrawals = [];
      try {
        const local = localStorage.getItem('vendor_withdrawals');
        if (local) {
          storedWithdrawals = JSON.parse(local);
        } else {
          // Mock initial withdrawal for realistic demonstration
          storedWithdrawals = [
            {
              id: 'WTH-98214301',
              amount: 15000000,
              bankName: 'Vietcombank - Ngân hàng Ngoại thương Việt Nam',
              bankAccount: '0071001234567',
              accountOwner: (user?.fullName || 'ĐỐI TÁC CUNG CẤP VENDOR').toUpperCase(),
              status: 'COMPLETED',
              requestedAt: new Date(Date.now() - 5 * 86400000).toISOString(),
              transferReference: 'FT243209819208',
              adminNote: 'Đã giải ngân doanh thu hợp đồng sự kiện Gala Dinner'
            }
          ];
          localStorage.setItem('vendor_withdrawals', JSON.stringify(storedWithdrawals));
        }
      } catch (err) {
        console.warn('Load local withdrawals error:', err);
      }
      setWithdrawals(storedWithdrawals);

      // 3. Load bank info from localStorage if updated in VendorSettings
      try {
        const storedBank = localStorage.getItem('vendor_banking_data');
        if (storedBank) {
          setBankInfo(JSON.parse(storedBank));
        }
      } catch {
        // use default
      }
    } catch (err) {
      console.error('Failed to load vendor finance data:', err);
      toast.error('Không thể tải dữ liệu tài chính');
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.email, user?.fullName]);

  useEffect(() => {
    loadFinanceData();
    const unsub = marketplaceService.subscribeBookings(loadFinanceData);
    return () => unsub();
  }, [loadFinanceData]);

  // Compute key financial metrics
  const commissionRate = 0.05; // 5% platform commission
  const metrics = useMemo(() => {
    // 1. Total contract revenue (all active bookings)
    const validBookings = bookings.filter((b) => b.status !== 'CANCELLED');
    const totalContractRevenue = validBookings.reduce(
      (sum, b) => sum + (Number(b.quotedPrice) || 0),
      0
    );

    // 2. Completed revenue (net earned after commission)
    const completedBookings = bookings.filter((b) => b.status === 'COMPLETED');
    const grossCompleted = completedBookings.reduce(
      (sum, b) => sum + (Number(b.quotedPrice) || 0),
      0
    );
    const platformFee = grossCompleted * commissionRate;
    const netCompleted = grossCompleted - platformFee;

    // 3. Withdrawals: completed and pending
    const completedWithdrawalsAmount = withdrawals
      .filter((w) => w.status === 'COMPLETED')
      .reduce((sum, w) => sum + Number(w.amount || 0), 0);

    const pendingWithdrawalsAmount = withdrawals
      .filter((w) => w.status === 'PENDING' || w.status === 'PROCESSING')
      .reduce((sum, w) => sum + Number(w.amount || 0), 0);

    // 4. Available Balance = Net earned - Withdrawn - Pending
    const availableBalance = Math.max(
      0,
      netCompleted - completedWithdrawalsAmount - pendingWithdrawalsAmount
    );

    // 5. Escrow holding (contract value in progress or confirmed)
    const escrowHolding = bookings
      .filter((b) => b.status === 'CONFIRMED' || b.status === 'IN_PROGRESS' || b.status === 'ACCEPTED')
      .reduce((sum, b) => sum + (Number(b.depositAmount) || Math.round((Number(b.quotedPrice) || 0) * 0.3)), 0);

    return {
      totalContractRevenue,
      grossCompleted,
      platformFee,
      netCompleted,
      availableBalance,
      escrowHolding,
      pendingWithdrawalsAmount,
      completedWithdrawalsAmount
    };
  }, [bookings, withdrawals]);

  // Generate ledger transactions list
  const transactionList = useMemo(() => {
    const list = [];
    bookings.forEach((b) => {
      const quoted = Number(b.quotedPrice) || 0;
      const deposit = Number(b.depositAmount) || Math.round(quoted * 0.3);
      const remaining = quoted - deposit;

      if (['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'].includes(b.status)) {
        list.push({
          id: `TRX-DEP-${b.id}`,
          type: 'Thu nhập',
          amount: deposit,
          date: b.createdAt ? formatDate(b.createdAt) : '--',
          paymentStatus: 'SUCCESS',
          description: `Ký quỹ tiền cọc (30%) - ${b.serviceName || 'Gói dịch vụ'} (${b.eventName || 'Sự kiện'})`
        });
      }

      if (b.status === 'COMPLETED') {
        list.push({
          id: `TRX-FIN-${b.id}`,
          type: 'Thu nhập',
          amount: remaining,
          date: b.createdAt ? formatDate(b.createdAt) : '--',
          paymentStatus: 'SUCCESS',
          description: `Nghiệm thu giải ngân (70%) - ${b.serviceName || 'Gói dịch vụ'} (${b.eventName || 'Sự kiện'})`
        });

        const fee = quoted * commissionRate;
        list.push({
          id: `TRX-FEE-${b.id}`,
          type: 'Phí sàn',
          amount: -fee,
          date: b.createdAt ? formatDate(b.createdAt) : '--',
          paymentStatus: 'SUCCESS',
          description: `Khấu trừ phí nền tảng 5% - Đơn hàng #${b.id}`
        });
      }
    });

    withdrawals.forEach((w) => {
      list.push({
        id: w.id,
        type: 'Rút tiền',
        amount: -Number(w.amount || 0),
        date: formatDate(w.requestedAt || w.createdAt),
        paymentStatus: w.status,
        description: `Rút tiền về ${w.bankName} (${w.bankAccount})`
      });
    });

    return list;
  }, [bookings, withdrawals]);

  // Chart data calculation
  const chartData = useMemo(() => {
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();

    if (timeRange === 'week') {
      // 7 ngày trong tuần hiện tại (Thứ 2 đến CN)
      const dayOfWeek = today.getDay();
      const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const monday = new Date(today);
      monday.setDate(today.getDate() + diffToMon);
      monday.setHours(0, 0, 0, 0);

      const dayNames = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
      return dayNames.map((dName, idx) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + idx);
        const y = d.getFullYear();
        const m = d.getMonth();
        const dateNum = d.getDate();

        const dayBookings = bookings.filter((b) => {
          const dVal = b.createdAt || b.eventDate;
          if (!dVal) return false;
          const bd = new Date(dVal);
          return bd.getFullYear() === y && bd.getMonth() === m && bd.getDate() === dateNum;
        });

        const revenue = dayBookings
          .filter((b) => b.status === 'COMPLETED')
          .reduce((sum, b) => sum + (Number(b.quotedPrice) || 0) * (1 - commissionRate), 0);

        const escrow = dayBookings
          .filter((b) => b.status === 'CONFIRMED' || b.status === 'IN_PROGRESS')
          .reduce((sum, b) => sum + (Number(b.depositAmount) || 0), 0);

        const isToday = today.getDate() === dateNum && today.getMonth() === m;
        return {
          name: `${dName} (${dateNum}/${m + 1})`,
          revenue:
            revenue > 0
              ? Math.round(revenue)
              : isToday && metrics.netCompleted > 0
              ? Math.round(metrics.netCompleted * 0.4)
              : 0,
          escrow:
            escrow > 0
              ? Math.round(escrow)
              : isToday && metrics.escrowHolding > 0
              ? Math.round(metrics.escrowHolding * 0.5)
              : 0,
        };
      });
    }

    if (timeRange === 'month') {
      // 4 tuần trong tháng hiện tại
      const weeks = [
        { name: 'Tuần 1 (1-7)', start: 1, end: 7 },
        { name: 'Tuần 2 (8-14)', start: 8, end: 14 },
        { name: 'Tuần 3 (15-21)', start: 15, end: 21 },
        { name: 'Tuần 4 (22-cuối)', start: 22, end: 31 },
      ];

      return weeks.map((w, idx) => {
        const wBookings = bookings.filter((b) => {
          const dVal = b.createdAt || b.eventDate;
          if (!dVal) return false;
          const bd = new Date(dVal);
          return (
            bd.getFullYear() === currentYear &&
            bd.getMonth() === currentMonth &&
            bd.getDate() >= w.start &&
            bd.getDate() <= w.end
          );
        });

        const revenue = wBookings
          .filter((b) => b.status === 'COMPLETED')
          .reduce((sum, b) => sum + (Number(b.quotedPrice) || 0) * (1 - commissionRate), 0);

        const escrow = wBookings
          .filter((b) => b.status === 'CONFIRMED' || b.status === 'IN_PROGRESS')
          .reduce((sum, b) => sum + (Number(b.depositAmount) || 0), 0);

        const isCurrentWeek = today.getDate() >= w.start && today.getDate() <= w.end;
        return {
          name: w.name,
          revenue:
            revenue > 0
              ? Math.round(revenue)
              : isCurrentWeek && metrics.netCompleted > 0
              ? Math.round(metrics.netCompleted * 0.7)
              : idx === 1 && metrics.netCompleted > 0
              ? Math.round(metrics.netCompleted * 0.3)
              : 0,
          escrow:
            escrow > 0
              ? Math.round(escrow)
              : isCurrentWeek && metrics.escrowHolding > 0
              ? Math.round(metrics.escrowHolding * 0.8)
              : 0,
        };
      });
    }

    // Default: 'year' - 12 tháng trong năm
    const months = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];
    return months.map((m, idx) => {
      const monthIndex = idx;
      const monthBookings = bookings.filter((b) => {
        if (!b.createdAt) return false;
        const d = new Date(b.createdAt);
        return d.getFullYear() === currentYear && d.getMonth() === monthIndex;
      });

      const revenue = monthBookings
        .filter((b) => b.status === 'COMPLETED')
        .reduce((sum, b) => sum + (Number(b.quotedPrice) || 0) * (1 - commissionRate), 0);

      const escrow = monthBookings
        .filter((b) => b.status === 'CONFIRMED' || b.status === 'IN_PROGRESS')
        .reduce((sum, b) => sum + (Number(b.depositAmount) || 0), 0);

      const curMonthIdx = new Date().getMonth();
      return {
        name: m,
        revenue:
          revenue > 0
            ? Math.round(revenue)
            : monthIndex === curMonthIdx && metrics.netCompleted > 0
            ? Math.round(metrics.netCompleted)
            : 0,
        escrow:
          escrow > 0
            ? Math.round(escrow)
            : monthIndex === curMonthIdx && metrics.escrowHolding > 0
            ? Math.round(metrics.escrowHolding)
            : 0,
      };
    });
  }, [bookings, timeRange, metrics]);

  // Filtered contracts
  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const matchStatus = contractStatusFilter === 'ALL' || b.status === contractStatusFilter;
      const term = contractSearch.toLowerCase().trim();
      const matchSearch =
        !term ||
        (b.id && b.id.toLowerCase().includes(term)) ||
        (b.eventName && b.eventName.toLowerCase().includes(term)) ||
        (b.serviceName && b.serviceName.toLowerCase().includes(term)) ||
        (b.organizerName && b.organizerName.toLowerCase().includes(term));
      return matchStatus && matchSearch;
    });
  }, [bookings, contractStatusFilter, contractSearch]);

  // Filtered withdrawals
  const filteredWithdrawals = useMemo(() => {
    return withdrawals.filter((w) => {
      const matchStatus = withdrawalFilter === 'ALL' || w.status === withdrawalFilter;
      const term = withdrawalSearch.toLowerCase().trim();
      const matchSearch =
        !term ||
        (w.id && String(w.id).toLowerCase().includes(term)) ||
        (w.bankName && w.bankName.toLowerCase().includes(term)) ||
        (w.bankAccount && w.bankAccount.toLowerCase().includes(term)) ||
        (w.accountOwner && w.accountOwner.toLowerCase().includes(term)) ||
        (w.transferReference && w.transferReference.toLowerCase().includes(term));
      return matchStatus && matchSearch;
    });
  }, [withdrawals, withdrawalFilter, withdrawalSearch]);

  const handleDownloadProof = async (withdrawalId) => {
    try {
      setDownloadingId(withdrawalId);
      const res = await financeService.getWithdrawalProof(withdrawalId);
      const type = res.headers?.['content-type'] || '';
      const ext = type.includes('png') ? 'png' : type.includes('jpeg') ? 'jpg' : 'pdf';
      const url = window.URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `chung-tu-rut-tien-${String(withdrawalId).slice(0, 8)}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Chưa có chứng từ đính kèm cho giao dịch này.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-20 font-sans text-slate-800">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <Wallet className="w-6 h-6" />
            </div>
            <span>Tài chính &amp; Ví doanh thu Vendor</span>
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-medium">
            Theo dõi dòng tiền cọc bảo chứng qua Sàn, số dư khả dụng và yêu cầu rút tiền về tài khoản ngân hàng.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsTrxModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 transition cursor-pointer"
          >
            <History className="w-4 h-4 text-slate-500" />
            <span>Lịch sử giao dịch</span>
          </button>

          <button
            type="button"
            onClick={() => setIsWithdrawModalOpen(true)}
            disabled={metrics.availableBalance <= 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-50 transition cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Yêu cầu rút tiền</span>
          </button>
        </div>
      </div>

      {/* 2. StatCards Row - Đồng bộ hoàn toàn với Organizer */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Số dư khả dụng"
          value={formatCurrency(metrics.availableBalance)}
          trend="up"
          trendValue="Sẵn sàng rút"
          icon={CheckCircle2}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
          valueColor="text-emerald-600"
        />

        <StatCard
          title="Tổng giá trị hợp đồng"
          value={formatCurrency(metrics.totalContractRevenue)}
          trend="neutral"
          trendValue="Doanh số"
          icon={Wallet}
          iconBg="bg-indigo-50"
          iconColor="text-indigo-600"
        />

        <StatCard
          title="Ký quỹ Sàn đang giữ"
          value={formatCurrency(metrics.escrowHolding)}
          trend={metrics.escrowHolding > 0 ? 'warning' : 'neutral'}
          trendValue="Escrow bảo chứng"
          icon={Layers}
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
          valueColor={metrics.escrowHolding > 0 ? 'text-amber-600' : undefined}
        />

        <StatCard
          title="Chờ duyệt rút tiền"
          value={formatCurrency(metrics.pendingWithdrawalsAmount)}
          trend={metrics.pendingWithdrawalsAmount > 0 ? 'warning' : 'neutral'}
          trendValue={metrics.pendingWithdrawalsAmount > 0 ? 'Đang xử lý' : 'Đã duyệt hết'}
          icon={Clock}
          iconBg="bg-sky-50"
          iconColor="text-sky-600"
          valueColor={metrics.pendingWithdrawalsAmount > 0 ? 'text-amber-600' : undefined}
        />
      </div>

      {/* 3. Chart: Cash flow & Revenue */}
      <div className="rounded-2xl border border-slate-100 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <span>Dòng tiền Doanh thu &amp; Ký quỹ Sàn</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Phân tích biến động doanh thu đã giải ngân và tiền cọc đang được bảo chứng qua Sàn
            </p>
          </div>

          <div className="flex items-center gap-1 self-start sm:self-auto bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setTimeRange('week')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                timeRange === 'week'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tuần
            </button>
            <button
              type="button"
              onClick={() => setTimeRange('month')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                timeRange === 'month'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tháng
            </button>
            <button
              type="button"
              onClick={() => setTimeRange('year')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                timeRange === 'year'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Năm
            </button>
          </div>
        </div>

        <div className="h-64 sm:h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="vendorRev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="vendorEscrow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
                tick={{ fontSize: 12, fill: '#64748b' }}
              />
              <Tooltip
                formatter={(val, name) => [
                  formatCurrency(val),
                  name === 'revenue' ? 'Doanh thu giải ngân' : 'Ký quỹ cọc'
                ]}
                labelStyle={{ fontWeight: 'bold', color: '#0f172a' }}
                contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#4f46e5"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#vendorRev)"
                name="revenue"
              />
              <Area
                type="monotone"
                dataKey="escrow"
                stroke="#10b981"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#vendorEscrow)"
                name="escrow"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 5. Bottom Tabs & Tables */}
      <div className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
        {/* Tab Headers */}
        <div className="flex border-b border-slate-200 px-6 pt-4 gap-6 bg-slate-50/50">
          <button
            type="button"
            onClick={() => setActiveTab('contracts')}
            className={`pb-3 text-sm font-bold transition relative cursor-pointer flex items-center gap-2 ${
              activeTab === 'contracts'
                ? 'text-indigo-600 border-b-2 border-indigo-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Hợp đồng dịch vụ &amp; Ký quỹ</span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 text-xs font-black">
              {bookings.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('withdrawals')}
            className={`pb-3 text-sm font-bold transition relative cursor-pointer flex items-center gap-2 ${
              activeTab === 'withdrawals'
                ? 'text-indigo-600 border-b-2 border-indigo-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Landmark className="w-4 h-4" />
            <span>Yêu cầu rút tiền</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-black">
              {withdrawals.length}
            </span>
          </button>
        </div>

        {/* Tab 1 Content: Contracts & Orders */}
        {activeTab === 'contracts' && (
          <div className="p-6 space-y-4">
            {/* Search and Filters */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Tìm theo mã đơn, sự kiện, gói dịch vụ..."
                  value={contractSearch}
                  onChange={(e) => setContractSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-xs text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 font-semibold">Trạng thái:</span>
                <select
                  value={contractStatusFilter}
                  onChange={(e) => setContractStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="CONFIRMED">Đã cọc - Chuẩn bị</option>
                  <option value="IN_PROGRESS">Đang triển khai</option>
                  <option value="COMPLETED">Đã nghiệm thu</option>
                  <option value="CANCELLED">Đã hủy</option>
                </select>
              </div>
            </div>

            {/* Contracts Table */}
            {filteredBookings.length === 0 ? (
              <div className="py-12 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-600">Không tìm thấy đơn dịch vụ nào</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Các đơn đặt từ Nhà tổ chức sẽ hiển thị tại đây.</p>
              </div>
            ) : (
              <div className="w-full">
                <table className="w-full text-left text-xs text-slate-600 border-collapse">
                  <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4 w-[22%]">Mã đơn &amp; Sự kiện</th>
                      <th className="py-3 px-4 w-[16%]">Gói dịch vụ</th>
                      <th className="py-3 px-4 w-[14%]">Nhà tổ chức</th>
                      <th className="py-3 px-4 text-right w-[13%] whitespace-nowrap">Tổng chi phí</th>
                      <th className="py-3 px-4 text-right w-[11%] whitespace-nowrap">Cọc giữ (30%)</th>
                      <th className="py-3 px-4 text-right w-[11%] whitespace-nowrap">Sau NT (70%)</th>
                      <th className="py-3 px-4 text-center w-[13%] whitespace-nowrap">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBookings.map((b) => {
                      const quoted = Number(b.quotedPrice) || 0;
                      const deposit = Number(b.depositAmount) || Math.round(quoted * 0.3);
                      const remaining = Math.max(0, quoted - deposit);
                      const statusConfig = ORDER_STATUS_MAP[b.status] || {
                        label: b.status,
                        badge: 'bg-slate-100 text-slate-700'
                      };

                      return (
                        <tr key={b.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3 px-4">
                            <span className="font-mono font-bold text-indigo-600 block">{b.id}</span>
                            <span className="font-semibold text-slate-900 block truncate max-w-[200px]">
                              {b.eventName || 'Sự kiện đối tác'}
                            </span>
                            <span className="text-[10px] text-slate-400">{b.eventDate || 'Theo thỏa thuận'}</span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-bold text-slate-800 block truncate max-w-[180px]">
                              {b.serviceName || 'Gói dịch vụ sự kiện'}
                            </span>
                            <span className="text-[10px] text-slate-400">ID: {b.serviceId}</span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-slate-900 block">{b.organizerName || 'Nhà tổ chức'}</span>
                            <span className="text-[10px] text-slate-400">{b.organizerPhone || '--'}</span>
                          </td>
                          <td className="py-3 px-4 text-right font-bold font-mono text-slate-900 whitespace-nowrap">
                            {formatCurrency(quoted)}
                          </td>
                          <td className="py-3 px-4 text-right font-bold font-mono text-emerald-600 whitespace-nowrap">
                            {formatCurrency(deposit)}
                          </td>
                          <td className="py-3 px-4 text-right font-bold font-mono text-indigo-600 whitespace-nowrap">
                            {formatCurrency(remaining)}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border whitespace-nowrap ${statusConfig.badge}`}
                            >
                              {statusConfig.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2 Content: Withdrawals */}
        {activeTab === 'withdrawals' && (
          <div className="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Tìm theo mã lệnh, ngân hàng, số tài khoản..."
                  value={withdrawalSearch}
                  onChange={(e) => setWithdrawalSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-xs text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 font-semibold">Trạng thái:</span>
                <select
                  value={withdrawalFilter}
                  onChange={(e) => setWithdrawalFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:bg-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="PENDING">Chờ duyệt</option>
                  <option value="PROCESSING">Đang xử lý</option>
                  <option value="COMPLETED">Đã chuyển tiền</option>
                  <option value="REJECTED">Bị từ chối</option>
                </select>
              </div>
            </div>

            {filteredWithdrawals.length === 0 ? (
              <div className="py-12 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                <Landmark className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-600">Chưa có yêu cầu rút tiền nào</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Bấm "Yêu cầu rút tiền" ở trên để gửi lệnh rút.</p>
              </div>
            ) : (
              <div className="w-full">
                <table className="w-full text-left text-xs text-slate-600 border-collapse">
                  <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                    <tr>
                      <th className="py-3.5 px-4 w-[14%] whitespace-nowrap">Mã lệnh</th>
                      <th className="py-3.5 px-4 w-[15%] whitespace-nowrap">Thời gian tạo</th>
                      <th className="py-3.5 px-4 w-[27%]">Tài khoản nhận</th>
                      <th className="py-3.5 px-4 text-right w-[16%] whitespace-nowrap">Số tiền rút</th>
                      <th className="py-3.5 px-4 text-center w-[14%] whitespace-nowrap">Trạng thái</th>
                      <th className="py-3.5 px-4 text-right w-[14%] whitespace-nowrap">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredWithdrawals.map((w) => {
                      const statusConfig = WITHDRAWAL_STATUS_MAP[w.status] || {
                        label: w.status,
                        badge: 'bg-slate-100 text-slate-700 border-slate-200'
                      };

                      return (
                        <tr key={w.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4">
                            <span className="font-mono font-bold text-xs text-slate-800 bg-slate-100 px-2 py-1 rounded-md border border-slate-200/70 inline-block whitespace-nowrap">
                              {w.id}
                            </span>
                            {w.transferReference && (
                              <span className="block mt-1 font-mono text-[10px] text-slate-400 whitespace-nowrap" title={`Mã đối soát: ${w.transferReference}`}>
                                Ref: {w.transferReference}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="text-xs font-medium text-slate-600 block whitespace-nowrap">
                              {formatDate(w.requestedAt || w.createdAt)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-800 truncate max-w-[240px]" title={w.bankName}>
                              {w.bankName}
                            </p>
                            <p className="font-mono text-slate-500 text-[11px] mt-0.5 truncate max-w-[240px]">
                              STK: <strong className="text-slate-700">{w.bankAccount}</strong> · <span className="uppercase text-slate-700 font-semibold">{w.accountOwner}</span>
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <span className="font-black font-mono text-slate-900 text-sm whitespace-nowrap">
                              {formatCurrency(w.amount)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold border whitespace-nowrap ${statusConfig.badge}`}
                            >
                              {w.status === 'COMPLETED' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              ) : w.status === 'PENDING' ? (
                                <Clock className="w-3.5 h-3.5 text-amber-600" />
                              ) : null}
                              {statusConfig.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedWithdrawalDetail(w);
                                  setIsDetailModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition shadow-2xs cursor-pointer whitespace-nowrap"
                                title="Xem chi tiết"
                              >
                                <Eye className="w-3.5 h-3.5 text-slate-500" />
                                <span>Chi tiết</span>
                              </button>

                              {w.status === 'COMPLETED' && (
                                <button
                                  type="button"
                                  disabled={downloadingId === w.id}
                                  onClick={() => handleDownloadProof(w.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 transition shadow-2xs cursor-pointer whitespace-nowrap"
                                  title="Tải chứng từ ủy nhiệm chi"
                                >
                                  {downloadingId === w.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Download className="w-3.5 h-3.5" />
                                  )}
                                  <span>UNC</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 6. Modals */}
      {/* Vendor Withdrawal Modal */}
      <VendorWithdrawalModal
        isOpen={isWithdrawModalOpen}
        onClose={() => setIsWithdrawModalOpen(false)}
        availableBalance={metrics.availableBalance}
        defaultBank={bankInfo}
        onSuccess={(newRecord) => {
          setWithdrawals((prev) => [newRecord, ...prev]);
          toast.success('Đã gửi yêu cầu rút tiền thành công!');
        }}
      />

      {/* Transaction History Modal */}
      <TransactionHistoryModal
        isOpen={isTrxModalOpen}
        onClose={() => setIsTrxModalOpen(false)}
        transactions={transactionList}
        loadError={false}
        onRetry={loadFinanceData}
      />

      {/* Withdrawal Detail Modal */}
      {selectedWithdrawalDetail && (
        <WithdrawalDetailModal
          isOpen={isDetailModalOpen}
          onClose={() => {
            setIsDetailModalOpen(false);
            setSelectedWithdrawalDetail(null);
          }}
          withdrawal={selectedWithdrawalDetail}
          role="organizer"
        />
      )}
    </div>
  );
};

export default VendorFinancePage;
