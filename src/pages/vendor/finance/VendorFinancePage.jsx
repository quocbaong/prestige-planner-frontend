import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import {
  Wallet,
  ArrowUpRight,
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
  FileText,
  ShoppingBag,
  RotateCcw
} from 'lucide-react';
import toast from 'react-hot-toast';
import StatCard from '@/components/ui/StatCard';
import WithdrawalDetailModal from '@/components/modals/WithdrawalDetailModal';
import TransactionHistoryModal from '@/pages/organizer/finance/components/TransactionHistoryModal';
import VendorWithdrawalModal from './components/VendorWithdrawalModal';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import {
  BOOKING_STATUS,
  getBookingStatusMeta,
  formatBookingDateTime,
  formatChartAxisAmount
} from '@/services/vendor/bookingStatus';
import { vendorFinanceService } from '@/services/vendor/vendorFinanceService';
import { userService } from '@/services/core/userService';
import { useAuth } from '@/stores/useAuth';

const INCOME_TYPES = new Set(['DEPOSIT', 'REMAINDER', 'SHORTFALL', 'TICKET_SALE', 'INCOME']);
const OUTFLOW_TYPES = new Set(['WITHDRAWAL', 'REFUND', 'PLATFORM_FEE']);
const ESCROWED_BOOKING_STATUSES = new Set(['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED']);

const formatCurrency = (val) => {
  if (val === undefined || val === null) return '0 đ';
  const num = Number(val) || 0;
  return `${num.toLocaleString('vi-VN')} đ`;
};

const formatDate = (dateStr) => formatBookingDateTime(dateStr, '--');

const WITHDRAWAL_STATUS_MAP = {
  PENDING: { label: 'Chờ duyệt', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  PROCESSING: { label: 'Đang xử lý', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  COMPLETED: { label: 'Đã chuyển tiền', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REJECTED: { label: 'Bị từ chối', badge: 'bg-rose-50 text-rose-700 border-rose-200' }
};

const mapTransactions = (list) =>
  list.map((t) => ({
    id: t.id,
    type:
      t.type === 'WITHDRAWAL'
        ? 'Rút tiền'
        : t.type === 'PLATFORM_FEE'
        ? 'Phí sàn'
        : t.type === 'REFUND'
        ? 'Hoàn tiền'
        : 'Thu nhập',
    amount: OUTFLOW_TYPES.has(t.type) ? -Math.abs(Number(t.amount) || 0) : Number(t.amount) || 0,
    date: t.createdAt ? formatDate(t.createdAt) : '--',
    paymentStatus: t.status,
    description:
      t.type === 'WITHDRAWAL'
        ? t.description || 'Rút tiền về tài khoản ngân hàng'
        : t.description || (t.eventTitle ? `Giao dịch - ${t.eventTitle}` : 'Giao dịch')
  }));

export const VendorFinancePage = () => {
  const { user } = useAuth();

  // State modals
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [isTrxModalOpen, setIsTrxModalOpen] = useState(false);
  const [selectedWithdrawalDetail, setSelectedWithdrawalDetail] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  // Data states
  const [overview, setOverview] = useState(null);
  const [rawTransactions, setRawTransactions] = useState([]);
  const [transactionsError, setTransactionsError] = useState(false);
  const [bookings, setBookings] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);

  // Tabs & Filters
  const [activeTab, setActiveTab] = useState('contracts'); // 'contracts' | 'withdrawals'
  const [contractStatusFilter, setContractStatusFilter] = useState('ALL');
  const [contractSearch, setContractSearch] = useState('');
  const [withdrawalFilter, setWithdrawalFilter] = useState('ALL');
  const [withdrawalSearch, setWithdrawalSearch] = useState('');
  const [timeRange, setTimeRange] = useState('year'); // 'week' | 'month' | 'year'

  // Banking Info (from /users/me/bank-account)
  const [bankInfo, setBankInfo] = useState(null);

  // Load finance and orders data
  const loadFinanceData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setTransactionsError(false);

    const [overviewRes, transactionsRes, withdrawalsRes, bankRes, bookingsRes] =
      await Promise.allSettled([
        vendorFinanceService.getOverview(),
        vendorFinanceService.getTransactions(),
        vendorFinanceService.getWithdrawals(),
        userService.getBankAccount(),
        user?.id ? marketplaceService.getBookings({ vendorId: user.id }) : Promise.resolve([])
      ]);

    const financeFailures = [overviewRes, transactionsRes, withdrawalsRes, bookingsRes].filter(
      (r) => r.status === 'rejected'
    );

    if (overviewRes.status === 'fulfilled') {
      setOverview(overviewRes.value.data || null);
    } else {
      setOverview(null);
    }

    if (transactionsRes.status === 'fulfilled') {
      setRawTransactions(Array.isArray(transactionsRes.value.data) ? transactionsRes.value.data : []);
    } else {
      setRawTransactions([]);
      setTransactionsError(true);
    }

    if (withdrawalsRes.status === 'fulfilled') {
      setWithdrawals(Array.isArray(withdrawalsRes.value.data) ? withdrawalsRes.value.data : []);
    } else {
      setWithdrawals([]);
    }

    if (bankRes.status === 'fulfilled') {
      setBankInfo(bankRes.value.data || null);
    } else {
      setBankInfo(null);
    }

    if (bookingsRes.status === 'fulfilled') {
      setBookings(Array.isArray(bookingsRes.value) ? bookingsRes.value : []);
    } else {
      setBookings([]);
    }

    if (financeFailures.length > 0) {
      const firstErr = financeFailures[0].reason;
      const errMsg =
        firstErr?.apiError?.message ||
        firstErr?.response?.data?.message ||
        firstErr?.message ||
        'Không thể tải dữ liệu tài chính';
      setLoadError(errMsg);
      toast.error(errMsg);
    }

    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    loadFinanceData();
    const unsub = marketplaceService.subscribeBookings(loadFinanceData);
    return () => unsub();
  }, [loadFinanceData]);

  // Mapped transactions list from API
  const transactionList = useMemo(() => mapTransactions(rawTransactions), [rawTransactions]);

  // Chart data calculation from real transactions
  const chartData = useMemo(() => {
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();

    const unpaidShortfalls = bookings.filter(
      (b) => (Number(b.shortfallAmount) || 0) > 0 && !b.shortfallPaidAt
    );

    const sumDebt = (items) =>
      Math.round(items.reduce((sum, b) => sum + (Number(b.shortfallAmount) || 0), 0));

    const debtDate = (b) => {
      const raw = b.settledAt || b.workAcceptedAt || b.updatedAt || b.createdAt;
      return raw ? new Date(raw) : null;
    };

    const sumBucket = (items) => {
      const revenue = items
        .filter((t) => t.status === 'SUCCESS' && INCOME_TYPES.has(t.type))
        .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

      const outflow = items
        .filter((t) => OUTFLOW_TYPES.has(t.type) && ['SUCCESS', 'COMPLETED'].includes(t.status))
        .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

      return { revenue: Math.round(revenue), outflow: Math.round(outflow) };
    };

    if (timeRange === 'week') {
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

        const dayTransactions = rawTransactions.filter((t) => {
          if (!t.createdAt) return false;
          const td = new Date(t.createdAt);
          return td.getFullYear() === y && td.getMonth() === m && td.getDate() === dateNum;
        });

        const dayDebts = unpaidShortfalls.filter((b) => {
          const bd = debtDate(b);
          return bd && bd.getFullYear() === y && bd.getMonth() === m && bd.getDate() === dateNum;
        });

        return {
          name: `${dName} (${dateNum}/${m + 1})`,
          ...sumBucket(dayTransactions),
          debt: sumDebt(dayDebts)
        };
      });
    }

    if (timeRange === 'month') {
      const weeks = [
        { name: 'Tuần 1 (1-7)', start: 1, end: 7 },
        { name: 'Tuần 2 (8-14)', start: 8, end: 14 },
        { name: 'Tuần 3 (15-21)', start: 15, end: 21 },
        { name: 'Tuần 4 (22-cuối)', start: 22, end: 31 }
      ];

      return weeks.map((w) => {
        const wTransactions = rawTransactions.filter((t) => {
          if (!t.createdAt) return false;
          const td = new Date(t.createdAt);
          return (
            td.getFullYear() === currentYear &&
            td.getMonth() === currentMonth &&
            td.getDate() >= w.start &&
            td.getDate() <= w.end
          );
        });

        const wDebts = unpaidShortfalls.filter((b) => {
          const bd = debtDate(b);
          return (
            bd &&
            bd.getFullYear() === currentYear &&
            bd.getMonth() === currentMonth &&
            bd.getDate() >= w.start &&
            bd.getDate() <= w.end
          );
        });

        return {
          name: w.name,
          ...sumBucket(wTransactions),
          debt: sumDebt(wDebts)
        };
      });
    }

    const months = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];
    return months.map((m, idx) => {
      const monthTransactions = rawTransactions.filter((t) => {
        if (!t.createdAt) return false;
        const td = new Date(t.createdAt);
        return td.getFullYear() === currentYear && td.getMonth() === idx;
      });

      const monthDebts = unpaidShortfalls.filter((b) => {
        const bd = debtDate(b);
        return bd && bd.getFullYear() === currentYear && bd.getMonth() === idx;
      });

      return {
        name: m,
        ...sumBucket(monthTransactions),
        debt: sumDebt(monthDebts)
      };
    });
  }, [rawTransactions, bookings, timeRange]);

  const chartMaxValue = useMemo(
    () => Math.max(0, ...chartData.flatMap((d) => [d.revenue || 0, d.outflow || 0, d.debt || 0])),
    [chartData]
  );

  // Outstanding unpaid shortfall owed by organizers on settled bookings
  const unpaidShortfallStats = useMemo(() => {
    let total = 0;
    let count = 0;
    for (const b of bookings) {
      const amount = Number(b.shortfallAmount) || 0;
      if (amount > 0 && !b.shortfallPaidAt) {
        total += amount;
        count += 1;
      }
    }
    return { total, count };
  }, [bookings]);
  // Total deposit currently held in platform escrow (paid deposit, not yet settled/refunded)
  const escrowedDeposit = useMemo(
    () =>
      bookings.reduce(
        (sum, b) => (ESCROWED_BOOKING_STATUSES.has(b.status) ? sum + (Number(b.depositAmount) || 0) : sum),
        0
      ),
    [bookings]
  );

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
      const res = await vendorFinanceService.getWithdrawalProof(withdrawalId);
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
            disabled={loading || !!loadError || (Number(overview?.availableBalance) || 0) <= 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-50 transition cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Yêu cầu rút tiền</span>
          </button>
        </div>
      </div>

      {loading && !overview && !loadError ? (
        <div className="flex flex-col items-center justify-center py-20 rounded-2xl border border-slate-100 bg-white shadow-sm">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-3" />
          <p className="text-sm font-semibold text-slate-600">Đang tải dữ liệu tài chính...</p>
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center py-16 px-6 rounded-2xl border border-rose-200 bg-rose-50/60 text-center"
        >
          <div className="rounded-full bg-rose-100 p-3 text-rose-600 mb-3">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h2 className="text-base font-bold text-slate-900">Không thể tải dữ liệu tài chính</h2>
          <p className="text-xs text-rose-700 mt-1 max-w-md">{loadError}</p>
          <button
            type="button"
            onClick={loadFinanceData}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Thử lại</span>
          </button>
        </div>
      ) : (
        <>
          {/* 2. StatCards Row - Đồng bộ hoàn toàn với Organizer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <StatCard
              title="Số dư khả dụng"
              value={formatCurrency(overview?.availableBalance)}
              trend="up"
              trendValue="Sẵn sàng rút"
              icon={CheckCircle2}
              iconBg="bg-emerald-50"
              iconColor="text-emerald-600"
            />

            <StatCard
              title="Tổng doanh thu"
              value={formatCurrency(overview?.totalRevenue)}
              subtext={escrowedDeposit > 0 ? `Đang ký quỹ: ${formatCurrency(escrowedDeposit)}` : undefined}
              trend="neutral"
              trendValue="Doanh thu gộp"
              icon={Wallet}
              iconBg="bg-indigo-50"
              iconColor="text-indigo-600"
            />

            <StatCard
              title="Doanh thu ròng"
              value={formatCurrency(overview?.netRevenue)}
              trend="neutral"
              trendValue={`Phí sàn: ${formatCurrency(overview?.platformFee)}`}
              icon={Layers}
              iconBg="bg-amber-50"
              iconColor="text-amber-600"
            />

            <StatCard
              title="Doanh thu thiếu hụt"
              value={formatCurrency(unpaidShortfallStats.total)}
              subtext={
                unpaidShortfallStats.count > 0
                  ? `${unpaidShortfallStats.count} đơn BTC chưa đóng bù`
                  : undefined
              }
              trend={unpaidShortfallStats.total > 0 ? 'warning' : 'neutral'}
              trendValue={unpaidShortfallStats.count > 0 ? `${unpaidShortfallStats.count} đơn` : undefined}
              icon={AlertCircle}
              iconBg={unpaidShortfallStats.total > 0 ? 'bg-rose-50' : 'bg-amber-50'}
              iconColor={unpaidShortfallStats.total > 0 ? 'text-rose-600' : 'text-amber-600'}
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
                <linearGradient id="vendorDebt" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#e11d48" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#e11d48" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
              <YAxis
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                width={56}
                tickFormatter={(v) => formatChartAxisAmount(v, chartMaxValue)}
                tick={{ fontSize: 12, fill: '#64748b' }}
              />
              <Tooltip
                itemSorter={(item) => ({ revenue: 1, outflow: 2, debt: 3 }[item.dataKey] ?? 99)}
                formatter={(val, name) => [
                  formatCurrency(val),
                  name === 'revenue'
                    ? 'Doanh thu giải ngân'
                    : name === 'debt'
                    ? 'Doanh thu thiếu hụt'
                    : 'Phí sàn & Rút tiền'
                ]}
                labelStyle={{ fontWeight: 'bold', color: '#0f172a' }}
                contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
              />
              <Area
                type="monotone"
                dataKey="debt"
                stroke="#e11d48"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#vendorDebt)"
                name="debt"
              />
              <Area
                type="monotone"
                dataKey="outflow"
                stroke="#10b981"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#vendorEscrow)"
                name="outflow"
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
                  {Object.entries(BOOKING_STATUS).map(([statusKey, meta]) => (
                    <option key={statusKey} value={statusKey}>
                      {meta.label}
                    </option>
                  ))}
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
                      <th className="py-3 px-4 text-right w-[11%] whitespace-nowrap">Tiền cọc</th>
                      <th className="py-3 px-4 text-right w-[11%] whitespace-nowrap">Phần còn lại</th>
                      <th className="py-3 px-4 text-center w-[13%] whitespace-nowrap">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBookings.map((b) => {
                      const quoted = Number(b.quotedPrice) || 0;
                      const deposit = Number(b.depositAmount) || 0;
                      const remaining = Math.max(0, quoted - deposit);
                      const statusConfig = getBookingStatusMeta(b);

                      return (
                        <tr key={b.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3 px-4">
                            <span className="font-mono font-bold text-indigo-600 block">{b.id}</span>
                            <span className="font-semibold text-slate-900 block truncate max-w-[200px]">
                              {b.eventName || 'Sự kiện đối tác'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {formatBookingDateTime(b.eventDate || b.eventStartAt, 'Theo thỏa thuận')}
                            </span>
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
        </>
      )}

      {/* 6. Modals */}
      {/* Vendor Withdrawal Modal */}
      <VendorWithdrawalModal
        isOpen={isWithdrawModalOpen}
        onClose={() => setIsWithdrawModalOpen(false)}
        availableBalance={overview?.availableBalance ?? 0}
        defaultBank={bankInfo}
        onSuccess={() => {
          loadFinanceData();
          toast.success('Đã gửi yêu cầu rút tiền thành công!');
        }}
      />

      {/* Transaction History Modal */}
      <TransactionHistoryModal
        isOpen={isTrxModalOpen}
        onClose={() => setIsTrxModalOpen(false)}
        transactions={transactionList}
        loadError={transactionsError}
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
