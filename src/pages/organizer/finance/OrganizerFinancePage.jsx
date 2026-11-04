import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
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
  Search
} from 'lucide-react';
import WithdrawalDetailModal from '@/components/modals/WithdrawalDetailModal';
import { financeService } from '@/services/organizer/financeService';
import { eventService } from '@/services/events/eventService';
import { dashboardService } from '@/services/admin/dashboardService';
import TransactionHistoryModal from './components/TransactionHistoryModal';
import WithdrawalModal from './components/WithdrawalModal';

const formatCurrency = (value) => {
  if (value === undefined || value === null) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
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

const mapTransactions = (list) => list.map((t) => ({
  id: t.id,
  type: t.type === 'TICKET_SALE' || t.type === 'INCOME' ? 'Thu nhập'
    : t.type === 'WITHDRAWAL' ? 'Rút tiền'
    : t.type === 'PLATFORM_FEE' ? 'Phí sàn' : 'Hoàn tiền',
  amount: ['WITHDRAWAL', 'REFUND', 'PLATFORM_FEE'].includes(t.type) ? -Math.abs(t.amount) : t.amount,
  date: t.createdAt ? new Date(t.createdAt).toLocaleString('vi-VN') : '--',
  description: t.type === 'WITHDRAWAL' ? 'Rút tiền về tài khoản ngân hàng'
    : t.description || (t.eventTitle ? `Giao dịch - ${t.eventTitle}` : 'Giao dịch')
}));

const OrganizerFinancePage = () => {
  const navigate = useNavigate();
  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
  const [isWithdrawalModalOpen, setIsWithdrawalModalOpen] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [transactionsError, setTransactionsError] = useState(false);
  const [withdrawalsError, setWithdrawalsError] = useState(false);
  const [refreshingRecords, setRefreshingRecords] = useState(false);
  const recordsRequestRef = useRef(0);
  const [withdrawalFilter, setWithdrawalFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'REJECTED'
  const [withdrawalSearchTerm, setWithdrawalSearchTerm] = useState('');
  const [eventsSummary, setEventsSummary] = useState([]);
  const [revenueData, setRevenueData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [selectedWithdrawalDetail, setSelectedWithdrawalDetail] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [toast, setToast] = useState({ message: '', type: 'success', visible: false });

  const filteredWithdrawals = withdrawals.filter((w) => {
    const matchesFilter = withdrawalFilter === 'ALL' || w.status === withdrawalFilter;
    const term = withdrawalSearchTerm.toLowerCase().trim();
    const matchesSearch =
      !term ||
      (w.id && String(w.id).toLowerCase().includes(term)) ||
      (w.bankName && w.bankName.toLowerCase().includes(term)) ||
      (w.bankAccount && w.bankAccount.toLowerCase().includes(term)) ||
      (w.accountOwner && w.accountOwner.toLowerCase().includes(term)) ||
      (w.transferReference && w.transferReference.toLowerCase().includes(term));
    return matchesFilter && matchesSearch;
  });

  const showToast = (message, type = 'success') => {
    setToast({ message, type, visible: true });
    setTimeout(() => setToast((prev) => ({ ...prev, visible: false })), 4000);
  };

  const handleDownloadProof = async (withdrawalId) => {
    try {
      setDownloadingId(withdrawalId);
      const response = await financeService.getWithdrawalProof(withdrawalId);
      const type = response.headers?.['content-type'] || '';
      const extension = type.includes('png') ? 'png' : type.includes('jpeg') ? 'jpg' : 'pdf';
      const url = window.URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `chung-tu-rut-tien-${String(withdrawalId).slice(0, 8)}.${extension}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Download proof error:', err);
      showToast(err.apiError?.message || err.response?.data?.message || 'Không thể tải chứng từ. Vui lòng thử lại.', 'error');
    } finally {
      setDownloadingId(null);
    }
  };
  const [chartLoading, setChartLoading] = useState(true);
  const [activeChartTab, setActiveChartTab] = useState('revenue');
  const [activeBottomTab, setActiveBottomTab] = useState('events'); // 'events' | 'withdrawals'
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [timeRange, setTimeRange] = useState('yearly'); // 'yearly' or 'monthly'

  const [overview, setOverview] = useState({
    totalRevenue: 0,
    availableBalance: 0,
    pendingWithdrawals: 0,
    totalTicketsSold: 0
  });

  const fetchFinanceData = useCallback(async () => {
    const requestId = ++recordsRequestRef.current;
    setRefreshingRecords(false);
    setChartLoading(true);
    setEventsLoading(true);
    setLoading(true);
    try {
      const [overviewRes, transRes, withdrawalsRes, eventsRes, revRes] = await Promise.all([
        financeService.getOverview().catch(() => ({ data: {} })),
        financeService.getTransactions().catch(() => null),
        financeService.getWithdrawals().catch(() => null),
        eventService.getEvents().catch(() => ({ data: [] })),
        dashboardService.getRevenue(timeRange === 'yearly' ? 'month' : 'day').catch(() => ({ data: [] }))
      ]);

      const eventsList = Array.isArray(eventsRes.data) ? eventsRes.data : [];
      const mappedEvents = eventsList.map((e) => {
        const rev = e.revenue || 0;
        return {
          id: e.id,
          name: e.title,
          date: e.startDate ? formatDate(e.startDate) : '--',
          revenue: rev,
          tickets: e.currentAttendees || 0,
          status:
            e.status === 'PUBLISHED' || e.status === 'ON_SALE'
              ? 'Đang mở bán'
              : e.status === 'DRAFT'
              ? 'Sắp diễn ra'
              : 'Hoàn thành'
        };
      });
      setEventsSummary(mappedEvents);

      const rawOverview = overviewRes.data || {};
      setOverview((previous) => ({
        ...(requestId === recordsRequestRef.current ? {
          totalRevenue: rawOverview.totalRevenue || 0,
          availableBalance: rawOverview.availableBalance || 0,
          pendingWithdrawals: rawOverview.pendingWithdrawals || 0
        } : previous),
        totalTicketsSold: mappedEvents.reduce((sum, e) => sum + e.tickets, 0)
      }));

      const transList = Array.isArray(transRes?.data) ? transRes.data : [];
      if (requestId === recordsRequestRef.current) {
        setTransactionsError(!transRes);
        setWithdrawalsError(!withdrawalsRes);
        if (transRes) setTransactions(mapTransactions(transList));
        if (withdrawalsRes) setWithdrawals(Array.isArray(withdrawalsRes.data) ? withdrawalsRes.data : []);
      }

      // Build real chart data without fabricating numbers
      const revList = Array.isArray(revRes.data) ? revRes.data : [];
      let chartData = [];
      if (timeRange === 'yearly') {
        for (let i = 1; i <= 12; i++) {
          const monthStr = `${selectedYear}-${String(i).padStart(2, '0')}`;
          const matchRev = revList.find((r) => r.groupLabel === monthStr);
          const rev = matchRev ? matchRev.revenue : 0;

          const monthTrans = transList.filter((t) => {
            if (!t.createdAt) return false;
            const td = new Date(t.createdAt);
            return td.getFullYear() === selectedYear && td.getMonth() + 1 === i;
          });
          const exp = monthTrans
            .filter((t) => t.type === 'PLATFORM_FEE' || t.type === 'REFUND' || t.type === 'WITHDRAWAL')
            .reduce((sum, t) => sum + Math.abs(t.amount), 0);

          chartData.push({
            name: `T${i}`,
            revenue: rev,
            expenses: exp
          });
        }
      } else {
        const today = new Date();
        for (let i = 29; i >= 0; i--) {
          const d = new Date();
          d.setDate(today.getDate() - i);
          const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
            d.getDate()
          ).padStart(2, '0')}`;

          const matchRev = revList.find((r) => r.groupLabel === dateStr);
          const rev = matchRev ? matchRev.revenue : 0;

          const dayTrans = transList.filter((t) => {
            if (!t.createdAt) return false;
            const td = new Date(t.createdAt);
            return (
              td.getFullYear() === d.getFullYear() &&
              td.getMonth() === d.getMonth() &&
              td.getDate() === d.getDate()
            );
          });
          const exp = dayTrans
            .filter((t) => t.type === 'PLATFORM_FEE' || t.type === 'REFUND' || t.type === 'WITHDRAWAL')
            .reduce((sum, t) => sum + Math.abs(t.amount), 0);

          chartData.push({
            name: `${d.getDate()}/${d.getMonth() + 1}`,
            revenue: rev,
            expenses: exp
          });
        }
      }
      setRevenueData(chartData);
    } catch (error) {
      console.error('Error fetching finance data:', error);
    } finally {
      setLoading(false);
      setEventsLoading(false);
      setChartLoading(false);
    }
  }, [selectedYear, timeRange]);

  const refreshRecords = useCallback(async () => {
    const requestId = ++recordsRequestRef.current;
    setRefreshingRecords(true);
    const [transResult, withdrawalResult, overviewResult] = await Promise.allSettled([
      financeService.getTransactions(),
      financeService.getWithdrawals(),
      financeService.getOverview()
    ]);
    if (requestId !== recordsRequestRef.current) return;
    setTransactionsError(transResult.status === 'rejected');
    setWithdrawalsError(withdrawalResult.status === 'rejected');
    if (transResult.status === 'fulfilled') {
      setTransactions(mapTransactions(Array.isArray(transResult.value.data) ? transResult.value.data : []));
    }
    if (withdrawalResult.status === 'fulfilled') {
      setWithdrawals(Array.isArray(withdrawalResult.value.data) ? withdrawalResult.value.data : []);
    }
    if (overviewResult.status === 'fulfilled') {
      const data = overviewResult.value.data || {};
      setOverview((previous) => ({ ...previous, totalRevenue: data.totalRevenue || 0,
        availableBalance: data.availableBalance || 0, pendingWithdrawals: data.pendingWithdrawals || 0 }));
    }
    setRefreshingRecords(false);
  }, []);

  useEffect(() => {
    fetchFinanceData();
  }, [fetchFinanceData]);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') refreshRecords();
    };
    const interval = window.setInterval(refreshIfVisible, 30000);
    window.addEventListener('focus', refreshIfVisible);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshIfVisible);
      document.removeEventListener('visibilitychange', refreshIfVisible);
      recordsRequestRef.current += 1;
    };
  }, [refreshRecords]);

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 animate-fade-in pb-24 font-sans text-slate-800 dark:text-slate-100">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Tài chính Tổng quan
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm">
            Quản lý doanh thu, quỹ Escrow bảo chứng và số dư khả dụng có thể rút
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsTransactionModalOpen(true)}
            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-2"
          >
            <History className="w-4 h-4" />
            Lịch sử giao dịch
          </button>
          <button
            onClick={() => setIsWithdrawalModalOpen(true)}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black transition shadow-lg shadow-indigo-100 dark:shadow-none flex items-center gap-2"
          >
            <Wallet className="w-4 h-4" />
            Yêu cầu rút tiền
          </button>
        </div>
      </div>

      {/* 4 Financial Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* 1. Số dư khả dụng (Có thể rút) */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-emerald-200 dark:border-emerald-950/60 relative overflow-hidden group hover:shadow-md transition">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Số dư khả dụng
            </span>
            <span className="p-2 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-xl">
              <CheckCircle2 className="w-5 h-5" />
            </span>
          </div>
          <h3 className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono tracking-tight">
            {formatCurrency(overview.availableBalance)}
          </h3>
          <p className="text-[11px] text-slate-400 mt-2 font-medium">
            Có thể tạo lệnh rút về ngân hàng ngay
          </p>
        </div>

        {/* 2. Tổng doanh thu (Escrow) */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 relative overflow-hidden group hover:shadow-md transition">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Tổng doanh thu bán vé
            </span>
            <span className="p-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <Wallet className="w-5 h-5" />
            </span>
          </div>
          <h3 className="text-2xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
            {formatCurrency(overview.totalRevenue)}
          </h3>
          <p className="text-[11px] text-slate-400 mt-2 font-medium">
            Bảo chứng trong Escrow, giải phóng sau sự kiện
          </p>
        </div>

        {/* 3. Tiền đang chờ rút */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 relative overflow-hidden group hover:shadow-md transition">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Đang chờ giải ngân
            </span>
            <span className="p-2 bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-xl">
              <Clock className="w-5 h-5" />
            </span>
          </div>
          <h3 className="text-2xl font-black text-amber-600 dark:text-amber-400 font-mono tracking-tight">
            {formatCurrency(overview.pendingWithdrawals)}
          </h3>
          <p className="text-[11px] text-slate-400 mt-2 font-medium">
            Các lệnh rút đang được Admin xử lý
          </p>
        </div>

        {/* 4. Tổng vé đã bán */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 relative overflow-hidden group hover:shadow-md transition">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Tổng vé bán ra
            </span>
            <span className="p-2 bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 rounded-xl">
              <Layers className="w-5 h-5" />
            </span>
          </div>
          <h3 className="text-2xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
            {overview.totalTicketsSold?.toLocaleString() || '0'}
          </h3>
          <p className="text-[11px] text-slate-400 mt-2 font-medium">
            Tổng số vé qua tất cả các sự kiện
          </p>
        </div>
      </div>

      {/* Chart & Quick Transactions Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Biểu đồ Dòng tiền
              </h2>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                className="bg-slate-100 dark:bg-slate-800 border-none rounded-lg py-1 px-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 outline-none cursor-pointer"
              >
                {[2024, 2025, 2026].map((y) => (
                  <option key={y} value={y}>
                    Năm {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value)}
                className="bg-slate-100 dark:bg-slate-800 border-none rounded-xl py-1.5 px-3 text-xs font-bold text-slate-700 dark:text-slate-300 outline-none cursor-pointer"
              >
                <option value="yearly">Theo 12 tháng</option>
                <option value="monthly">30 ngày gần nhất</option>
              </select>
              <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  onClick={() => setActiveChartTab('revenue')}
                  className={`px-3 py-1 text-xs font-black rounded-lg transition ${
                    activeChartTab === 'revenue'
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Doanh thu
                </button>
                <button
                  onClick={() => setActiveChartTab('expenses')}
                  className={`px-3 py-1 text-xs font-black rounded-lg transition ${
                    activeChartTab === 'expenses'
                      ? 'bg-white dark:bg-slate-700 text-rose-600 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Phí / Đã rút
                </button>
              </div>
            </div>
          </div>

          <div className="h-[280px] w-full relative">
            {chartLoading ? (
              <div className="absolute inset-0 flex items-center justify-center bg-white/60 dark:bg-slate-900/60 backdrop-blur-[2px] z-10 rounded-2xl">
                <div className="w-8 h-8 border-3 border-indigo-500/20 border-t-indigo-600 rounded-full animate-spin"></div>
              </div>
            ) : null}

            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorVal" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor={activeChartTab === 'revenue' ? '#6366f1' : '#f43f5e'}
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="95%"
                      stopColor={activeChartTab === 'revenue' ? '#6366f1' : '#f43f5e'}
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" strokeOpacity={0.6} />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 700 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 700 }}
                  tickFormatter={(val) => `${(val / 1000000).toFixed(0)}M`}
                />
                <Tooltip
                  formatter={(val) => [formatCurrency(val), activeChartTab === 'revenue' ? 'Doanh thu' : 'Chi phí/Rút']}
                  contentStyle={{
                    backgroundColor: '#1e293b',
                    border: 'none',
                    borderRadius: '16px',
                    color: '#fff',
                    fontSize: '12px',
                    fontWeight: 'bold'
                  }}
                />
                <Area
                  type="monotone"
                  dataKey={activeChartTab}
                  stroke={activeChartTab === 'revenue' ? '#6366f1' : '#f43f5e'}
                  strokeWidth={3}
                  fillOpacity={1}
                  fill="url(#colorVal)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Transactions List */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Biến động gần đây
            </h2>
            <div className="flex items-center gap-3">
            <button type="button" onClick={refreshRecords} disabled={refreshingRecords} className="text-xs font-bold text-indigo-600 disabled:opacity-50">
              {refreshingRecords ? 'Đang tải...' : 'Làm mới'}
            </button>
            <button
              onClick={() => setIsTransactionModalOpen(true)}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700"
            >
              Xem tất cả
            </button>
            </div>
          </div>

          <div className="space-y-3 flex-1 overflow-y-auto max-h-[300px] pr-1">
            {transactionsError && <p role="alert" className="text-xs text-rose-600">Không thể tải lịch sử giao dịch. Dữ liệu cũ có thể chưa được cập nhật. <button type="button" onClick={refreshRecords} className="underline">Thử lại</button></p>}
            {transactions.slice(0, 5).map((t, idx) => (
              <div
                key={t.id || idx}
                className="flex items-center justify-between p-3 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition border border-slate-100 dark:border-slate-800"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`p-2 rounded-xl text-xs ${
                      t.amount >= 0
                        ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40'
                        : 'bg-rose-50 text-rose-600 dark:bg-rose-950/40'
                    }`}
                  >
                    {t.amount >= 0 ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownLeft className="w-4 h-4" />}
                  </span>
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 max-w-[140px] truncate">
                      {t.description}
                    </p>
                    <p className="text-[10px] text-slate-400 font-medium">{t.date}</p>
                  </div>
                </div>
                <span
                  className={`text-xs font-black font-mono ${
                    t.amount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {t.amount >= 0 ? `+${formatCurrency(t.amount)}` : formatCurrency(t.amount)}
                </span>
              </div>
            ))}
            {transactions.length === 0 && !loading && !transactionsError && (
              <div className="text-center py-12 text-slate-400 text-xs italic">
                Chưa có giao dịch phát sinh nào.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Switcher: Chi tiết Sự kiện OR Lịch sử Yêu cầu Rút tiền */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Switcher Navigation */}
        <div className="flex items-center border-b border-slate-100 dark:border-slate-800 px-6 pt-4 gap-4">
          <button
            onClick={() => setActiveBottomTab('events')}
            className={`pb-4 px-2 text-sm font-black transition relative ${
              activeBottomTab === 'events'
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            Chi tiết theo sự kiện ({eventsSummary.length})
            {activeBottomTab === 'events' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400 rounded-full" />
            )}
          </button>
          <button
            onClick={() => setActiveBottomTab('withdrawals')}
            className={`pb-4 px-2 text-sm font-black transition relative ${
              activeBottomTab === 'withdrawals'
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            Lịch sử yêu cầu rút tiền ({withdrawals.length})
            {activeBottomTab === 'withdrawals' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400 rounded-full" />
            )}
          </button>
        </div>

        {/* Tab 1: Events Table */}
        {activeBottomTab === 'events' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                  <th className="py-4 px-6 font-bold text-slate-400 uppercase">Sự kiện</th>
                  <th className="py-4 px-6 font-bold text-slate-400 uppercase">Trạng thái</th>
                  <th className="py-4 px-6 font-bold text-slate-400 uppercase text-center">Vé đã bán</th>
                  <th className="py-4 px-6 font-bold text-slate-400 uppercase text-right">Doanh thu</th>
                  <th className="py-4 px-6 font-bold text-slate-400 uppercase text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {eventsLoading ? (
                  [...Array(3)].map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-4 px-6">
                        <div className="h-4 w-40 bg-slate-100 dark:bg-slate-800 rounded"></div>
                      </td>
                      <td className="py-4 px-6">
                        <div className="h-4 w-20 bg-slate-100 dark:bg-slate-800 rounded"></div>
                      </td>
                      <td className="py-4 px-6">
                        <div className="h-4 w-12 bg-slate-100 dark:bg-slate-800 rounded mx-auto"></div>
                      </td>
                      <td className="py-4 px-6">
                        <div className="h-4 w-24 bg-slate-100 dark:bg-slate-800 rounded ml-auto"></div>
                      </td>
                      <td className="py-4 px-6">
                        <div className="h-4 w-16 bg-slate-100 dark:bg-slate-800 rounded mx-auto"></div>
                      </td>
                    </tr>
                  ))
                ) : eventsSummary.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 italic">
                      Bạn chưa tạo sự kiện nào.
                    </td>
                  </tr>
                ) : (
                  eventsSummary.map((ev) => (
                    <tr
                      key={ev.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-4 px-6">
                        <p className="font-extrabold text-slate-900 dark:text-white">{ev.name}</p>
                        <p className="text-[11px] text-slate-400 font-medium">{ev.date}</p>
                      </td>
                      <td className="py-4 px-6">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            ev.status === 'Đang mở bán'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800'
                          }`}
                        >
                          {ev.status}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-center font-bold font-mono">{ev.tickets}</td>
                      <td className="py-4 px-6 text-right font-black font-mono text-slate-900 dark:text-white">
                        {formatCurrency(ev.revenue)}
                      </td>
                      <td className="py-4 px-6 text-center">
                        <button
                          onClick={() => navigate(`/organizer/finance/${ev.id}`)}
                          className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 rounded-lg text-xs font-bold transition"
                        >
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Withdrawals Table */}
        {activeBottomTab === 'withdrawals' && (
          <div className="p-6 space-y-4">
            {withdrawalsError && <p role="alert" className="text-xs text-rose-600">Không thể tải lịch sử yêu cầu rút tiền. Dữ liệu cũ có thể chưa được cập nhật. <button type="button" onClick={refreshRecords} className="underline">Thử lại</button></p>}
            {/* Filter Buttons & Search */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                {['ALL', 'PENDING', 'PROCESSING', 'COMPLETED', 'REJECTED'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setWithdrawalFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition ${
                      withdrawalFilter === st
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
                  value={withdrawalSearchTerm}
                  onChange={(e) => setWithdrawalSearchTerm(e.target.value)}
                  className="pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none focus:border-indigo-500 font-medium"
                />
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              </div>
            </div>

            {/* Withdrawals Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase w-[12%]">Mã yêu cầu</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase w-[14%]">Thời gian</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase w-[25%]">Tài khoản nhận</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center w-[15%]">Số tiền rút</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center w-[14%]">Trạng thái</th>
                    <th className="py-3 px-4 font-bold text-slate-400 uppercase text-center w-[20%]">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredWithdrawals.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 italic">
                        {withdrawalsError ? 'Không thể tải danh sách yêu cầu rút tiền.' : withdrawals.length === 0 ? 'Bạn chưa tạo lệnh rút tiền nào.' : 'Không có yêu cầu rút tiền nào phù hợp.'}
                      </td>
                    </tr>
                  ) : (
                    filteredWithdrawals.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                        <td className="py-3.5 px-4 font-mono font-bold">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedWithdrawalDetail(w);
                              setIsDetailModalOpen(true);
                            }}
                            className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 hover:underline cursor-pointer font-bold transition text-left"
                            title="Xem chi tiết lệnh rút"
                          >
                            #{String(w.id).substring(0, 8).toUpperCase()}
                          </button>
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
                            className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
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
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedWithdrawalDetail(w);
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
                                disabled={downloadingId === w.id}
                                onClick={() => handleDownloadProof(w.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition cursor-pointer disabled:opacity-50"
                                title="Tải tệp chứng từ về máy"
                              >
                                {downloadingId === w.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                                Tải về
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
        )}
      </div>

      {/* Transaction History Modal */}
      <TransactionHistoryModal
        isOpen={isTransactionModalOpen}
        onClose={() => setIsTransactionModalOpen(false)}
        transactions={transactions}
        loadError={transactionsError}
        onRetry={refreshRecords}
      />

      {/* Real Withdrawal Modal */}
      <WithdrawalModal
        isOpen={isWithdrawalModalOpen}
        onClose={() => setIsWithdrawalModalOpen(false)}
        availableBalance={overview.availableBalance || 0}
        onSuccess={() => fetchFinanceData()}
      />

      {/* Withdrawal Detail & Proof Modal */}
      <WithdrawalDetailModal
        isOpen={isDetailModalOpen}
        onClose={() => {
          setIsDetailModalOpen(false);
          setSelectedWithdrawalDetail(null);
        }}
        withdrawal={selectedWithdrawalDetail}
        role="organizer"
      />

      {/* Toast Notification */}
      <AnimatePresence>
        {toast.visible && (
          <Motion.div
            initial={{ opacity: 0, y: 20, x: 20 }}
            animate={{ opacity: 1, y: 0, x: 0 }}
            exit={{ opacity: 0, scale: 0.8, x: 20 }}
            className="fixed bottom-10 right-10 z-[300] flex items-center gap-3 px-6 py-4 bg-slate-900 text-white rounded-2xl shadow-2xl min-w-[320px] border border-slate-800"
          >
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${toast.type === 'error' ? 'bg-rose-500' : 'bg-emerald-500'}`}>
              {toast.type === 'error' ? <AlertCircle className="w-4 h-4 text-white" /> : <CheckCircle2 className="w-4 h-4 text-white" />}
            </div>
            <p className="text-sm font-bold tracking-tight">{toast.message}</p>
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default OrganizerFinancePage;
