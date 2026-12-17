import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  Clock,
  CheckCircle2,
  AlertCircle,
  Receipt,
  History,
  Download,
  Loader2,
  Eye,
  Search,
  Landmark
} from 'lucide-react';
import WithdrawalDetailModal from '@/components/modals/WithdrawalDetailModal';
import StatCard from '@/components/ui/StatCard';
import { financeService } from '@/services/organizer/financeService';
import { useAuth } from '@/stores/useAuth';
import { financeRequests } from './financeRequests';
import { eventService } from '@/services/events/eventService';
import CashFlowChart from './components/CashFlowChart';
import TransactionHistoryModal from './components/TransactionHistoryModal';
import WithdrawalModal from './components/WithdrawalModal';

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

const mapTransactions = (list) => list.filter((t) => t.status === 'SUCCESS').map((t) => ({
  id: t.id,
  timestamp: Date.parse(t.createdAt) || 0,
  type: t.type === 'TICKET_SALE' || t.type === 'INCOME' ? 'Thu nhập'
    : t.type === 'WITHDRAWAL' ? 'Rút tiền'
    : t.type === 'PLATFORM_FEE' ? 'Phí sàn' : 'Hoàn tiền',
  amount: ['WITHDRAWAL', 'REFUND', 'PLATFORM_FEE'].includes(t.type) ? -Math.abs(t.amount) : t.amount,
  date: t.createdAt ? new Date(t.createdAt).toLocaleString('vi-VN') : '--',
  paymentStatus: t.status,
  description: t.type === 'WITHDRAWAL' ? 'Rút tiền về tài khoản ngân hàng'
    : t.description || (t.eventTitle ? `Giao dịch - ${t.eventTitle}` : 'Giao dịch')
}));

const OrganizerFinancePage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
  const [isWithdrawalModalOpen, setIsWithdrawalModalOpen] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [transactionsError, setTransactionsError] = useState(false);
  const [withdrawalsError, setWithdrawalsError] = useState(false);
  const recordsRequestRef = useRef(0);
  const [withdrawalFilter, setWithdrawalFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'REJECTED'
  const [withdrawalSearchTerm, setWithdrawalSearchTerm] = useState('');
  const [eventsSummary, setEventsSummary] = useState([]);
  const [eventSpending, setEventSpending] = useState(null);
  const [monthlyRevenue, setMonthlyRevenue] = useState(null);
  const [dailyRevenue, setDailyRevenue] = useState(null);
  const [pending, setPending] = useState({
    transactions: true, monthlyRevenue: true, dailyRevenue: true, expenses: true, withdrawals: true
  });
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
  const [activeBottomTab, setActiveBottomTab] = useState('events'); // 'events' | 'withdrawals'
  const [overview, setOverview] = useState({
    totalRevenue: 0,
    availableBalance: 0,
    pendingWithdrawals: 0
  });

  const loadRecords = useCallback((refresh) => {
    const requestId = ++recordsRequestRef.current;
    const requests = financeRequests(user, refresh);
    const current = () => requestId === recordsRequestRef.current;

    // Commit each series independently. Slower event and balance calls never block the chart.
    const receive = async (key, apply) => {
      const value = await requests[key].catch(() => null);
      if (!current()) return;
      apply(value);
      setPending(previous => previous[key] ? { ...previous, [key]: false } : previous);
    };
    receive('monthlyRevenue', setMonthlyRevenue);
    receive('dailyRevenue', setDailyRevenue);
    receive('transactions', rows => {
      setTransactionsError(!Array.isArray(rows));
      if (Array.isArray(rows)) setTransactions(mapTransactions(rows));
    });
    receive('withdrawals', rows => {
      setWithdrawalsError(!Array.isArray(rows));
      if (Array.isArray(rows)) setWithdrawals(rows);
    });
    receive('expenses', setEventSpending);

    financeService.getOverview().then(({ data }) => {
      if (current()) setOverview({
        totalRevenue: data?.totalRevenue || 0,
        availableBalance: data?.availableBalance || 0,
        pendingWithdrawals: data?.pendingWithdrawals || 0
      });
    }).catch(error => console.error('Error fetching finance overview:', error));
  }, [user]);

  const refreshRecords = useCallback(() => loadRecords(true), [loadRecords]);

  useEffect(() => {
    loadRecords(false);
    let active = true;
    eventService.getEvents().then(({ data }) => {
      if (!active || !Array.isArray(data)) return;
      setEventsSummary(data.map(e => ({
        id: e.id,
        name: e.title,
        date: e.startDate ? formatDate(e.startDate) : '--',
        revenue: e.revenue || 0,
        tickets: e.currentAttendees || 0,
        status: e.status === 'PUBLISHED' || e.status === 'ON_SALE'
          ? 'Đang mở bán' : e.status === 'DRAFT' ? 'Sắp diễn ra' : 'Hoàn thành',
      })));
    }).catch(error => console.error('Error fetching finance events:', error))
      .finally(() => { if (active) setEventsLoading(false); });
    return () => { active = false; };
  }, [loadRecords]);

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
        <StatCard
          title="Số dư khả dụng"
          value={formatCurrency(overview.availableBalance)}
          trend="up"
          trendValue="Sẵn sàng rút"
          icon={CheckCircle2}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
        />
        <StatCard
          title="Tổng doanh thu bán vé"
          value={formatCurrency(overview.totalRevenue)}
          trend="neutral"
          trendValue="Escrow bảo chứng"
          icon={Wallet}
          iconBg="bg-indigo-50"
          iconColor="text-indigo-600"
        />
        <StatCard
          title="Đang chờ giải ngân"
          value={formatCurrency(overview.pendingWithdrawals)}
          trend={Number(overview.pendingWithdrawals) > 0 ? "warning" : "neutral"}
          trendValue={Number(overview.pendingWithdrawals) > 0 ? "Đang xử lý" : "Đã duyệt hết"}
          icon={Clock}
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
        />
        <StatCard
          title="Chi phí"
          value={eventSpending
            ? formatCurrency([...eventSpending.totals.values()].reduce((sum, amount) => sum + amount, 0))
            : '—'}
          icon={Receipt}
          iconBg="bg-rose-50"
          iconColor="text-rose-600"
        />
      </div>

      {/* Chart & Quick Transactions Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <CashFlowChart
          monthlyRevenue={monthlyRevenue}
          dailyRevenue={dailyRevenue}
          spending={eventSpending}
          withdrawals={withdrawals}
          withdrawalsError={withdrawalsError}
          pending={pending}
          onRetry={refreshRecords}
        />

        {/* Recent Transactions List */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Biến động gần đây
            </h2>
            <button
              onClick={() => setIsTransactionModalOpen(true)}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700"
            >
              Xem tất cả
            </button>
          </div>

          <div className="space-y-3 flex-1">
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
            {transactions.length === 0 && !pending.transactions && !transactionsError && (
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
                  <th className="py-4 px-6 font-bold text-slate-400 uppercase text-right whitespace-nowrap"
                      title="Cọc đã quyết toán, tiền vé trích trả dịch vụ và khoản đã đóng bù">Chi phí</th>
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
                        <div className="h-4 w-24 bg-slate-100 dark:bg-slate-800 rounded ml-auto"></div>
                      </td>
                      <td className="py-4 px-6">
                        <div className="h-4 w-16 bg-slate-100 dark:bg-slate-800 rounded mx-auto"></div>
                      </td>
                    </tr>
                  ))
                ) : eventsSummary.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 italic">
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
                      <td className="py-4 px-6 text-right font-black font-mono whitespace-nowrap text-slate-900 dark:text-white">
                        {eventSpending
                          ? formatCurrency(eventSpending.totals.get(String(ev.id)) ?? 0)
                          : <span title="Không tải được chi phí dịch vụ" className="text-slate-400">—</span>}
                      </td>
                      <td className="py-4 px-6 text-center">
                        <button
                          onClick={() =>
                            navigate(`/organizer/finance/${ev.id}`, {
                              state: {
                                from: '/organizer/finance',
                                backLabel: 'Quay lại',
                              },
                            })
                          }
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
            {withdrawalsError && (
              <p role="alert" className="text-xs text-rose-600">
                Không thể tải lịch sử yêu cầu rút tiền. Dữ liệu cũ có thể chưa được cập nhật.{' '}
                <button type="button" onClick={refreshRecords} className="underline">
                  Thử lại
                </button>
              </p>
            )}

            {/* Search & Status Filter */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Tìm theo mã lệnh, ngân hàng, số tài khoản..."
                  value={withdrawalSearchTerm}
                  onChange={(e) => setWithdrawalSearchTerm(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 pr-4 py-2 text-xs text-slate-800 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 font-semibold">Trạng thái:</span>
                <select
                  value={withdrawalFilter}
                  onChange={(e) => setWithdrawalFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:bg-white dark:focus:bg-slate-800 focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="PENDING">Chờ duyệt</option>
                  <option value="PROCESSING">Đang xử lý</option>
                  <option value="COMPLETED">Đã chuyển tiền</option>
                  <option value="REJECTED">Bị từ chối</option>
                </select>
              </div>
            </div>

            {/* Withdrawals Table */}
            {filteredWithdrawals.length === 0 ? (
              <div className="py-12 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                <Landmark className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {withdrawalsError
                    ? 'Không thể tải danh sách yêu cầu rút tiền.'
                    : withdrawals.length === 0
                    ? 'Chưa có yêu cầu rút tiền nào'
                    : 'Không tìm thấy yêu cầu rút tiền phù hợp'}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">Bấm "Yêu cầu rút tiền" ở trên để gửi lệnh rút.</p>
              </div>
            ) : (
              <div className="w-full">
                <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300 border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-3.5 px-4 w-[14%] whitespace-nowrap">Mã lệnh</th>
                      <th className="py-3.5 px-4 w-[15%] whitespace-nowrap">Thời gian tạo</th>
                      <th className="py-3.5 px-4 w-[27%]">Tài khoản nhận</th>
                      <th className="py-3.5 px-4 text-right w-[16%] whitespace-nowrap">Số tiền rút</th>
                      <th className="py-3.5 px-4 text-center w-[14%] whitespace-nowrap">Trạng thái</th>
                      <th className="py-3.5 px-4 text-right w-[14%] whitespace-nowrap">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredWithdrawals.map((w) => {
                      const isCompleted = w.status === 'COMPLETED';
                      const isPending = w.status === 'PENDING';
                      const isProcessing = w.status === 'PROCESSING';

                      const statusBadge = isCompleted
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50'
                        : isPending
                        ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50'
                        : isProcessing
                        ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900/50'
                        : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/50';

                      const statusLabel = isCompleted
                        ? 'Đã chuyển tiền'
                        : isPending
                        ? 'Chờ duyệt'
                        : isProcessing
                        ? 'Đang xử lý'
                        : 'Bị từ chối';

                      return (
                        <tr key={w.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3.5 px-4">
                            <span className="font-mono font-bold text-xs text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md border border-slate-200/70 dark:border-slate-700 inline-block whitespace-nowrap">
                              #{String(w.id).substring(0, 8).toUpperCase()}
                            </span>
                            {w.transferReference && (
                              <span className="block mt-1 font-mono text-[10px] text-slate-400 whitespace-nowrap" title={`Mã đối soát: ${w.transferReference}`}>
                                Ref: {w.transferReference}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 block whitespace-nowrap">
                              {formatDate(w.requestedAt || w.createdAt)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-800 dark:text-white truncate max-w-[240px]" title={w.bankName}>
                              {w.bankName}
                            </p>
                            <p className="font-mono text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 truncate max-w-[240px]">
                              STK: <strong className="text-slate-700 dark:text-slate-300">{w.bankAccount}</strong> · <span className="uppercase text-slate-700 dark:text-slate-300 font-semibold">{w.accountOwner}</span>
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <span className="font-black font-mono text-slate-900 dark:text-white text-sm whitespace-nowrap">
                              {formatCurrency(w.amount)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold border whitespace-nowrap ${statusBadge}`}
                            >
                              {isCompleted ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : isPending ? (
                                <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              ) : null}
                              {statusLabel}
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
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 hover:border-slate-300 transition shadow-2xs cursor-pointer whitespace-nowrap"
                                title="Xem chi tiết"
                              >
                                <Eye className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                                <span>Chi tiết</span>
                              </button>

                              {(w.hasProof || isCompleted) && (
                                <button
                                  type="button"
                                  disabled={downloadingId === w.id}
                                  onClick={() => handleDownloadProof(w.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition shadow-2xs cursor-pointer whitespace-nowrap disabled:opacity-50"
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

      {/* Transaction History Modal */}
      <TransactionHistoryModal
        isOpen={isTransactionModalOpen}
        onClose={() => setIsTransactionModalOpen(false)}
        transactions={transactions}
        expenses={eventSpending?.rows ?? null}
        loadError={transactionsError}
        onRetry={refreshRecords}
      />

      {/* Real Withdrawal Modal */}
      <WithdrawalModal
        isOpen={isWithdrawalModalOpen}
        onClose={() => setIsWithdrawalModalOpen(false)}
        availableBalance={overview.availableBalance || 0}
        onSuccess={refreshRecords}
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
