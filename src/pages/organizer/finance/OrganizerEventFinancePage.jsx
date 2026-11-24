import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useNavigate, useParams } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer
} from 'recharts';
import TransactionHistoryModal from './components/TransactionHistoryModal';
import { eventService } from '@/services/events/eventService';
import { financeService } from '@/services/organizer/financeService';

const OrganizerEventFinancePage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
  const [event, setEvent] = useState({ name: 'Đang tải...', date: '---', status: '---', revenue: 0, ticketsSold: 0, maxTickets: 0 });
  const [ticketSales, setTicketSales] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [trafficMetrics, setTrafficMetrics] = useState({ pageViews: 0, completedCount: 0 });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const fetchEventFinance = async () => {
      setLoading(true);
      try {
        const [eventRes, transRes, orderMetricsRes, trafficRes, orderReportRes] = await Promise.allSettled([
          eventService.getEvent(id),
          financeService.getTransactions(),
          financeService.getEventOrderMetrics(id),
          eventService.getEventTrafficMetrics(id),
          financeService.getEventOrderReport(id)
        ]);

        const ev = eventRes.status === 'fulfilled' ? eventRes.value.data : {};
        const tTypes = ev.ticketTypes || [];
        const orderMetrics = orderMetricsRes.status === 'fulfilled' ? orderMetricsRes.value.data : null;
        const traffic = trafficRes.status === 'fulfilled' ? trafficRes.value.data : null;
        const orderReport = orderReportRes.status === 'fulfilled' ? orderReportRes.value.data : null;

        // Breakdown mapping from confirmed order items
        const itemMap = new Map();
        if (Array.isArray(orderReport?.itemBreakdown)) {
          orderReport.itemBreakdown.forEach(item => {
            if (item?.ticketTypeId) {
              itemMap.set(String(item.ticketTypeId), item);
            }
          });
        }

        let fallbackRev = 0;
        let totalSold = 0;
        let totalMax = 0;

        const mappedTicketSales = tTypes.map(t => {
          const reportItem = itemMap.get(String(t.id));
          const sold = reportItem ? Number(reportItem.quantity || 0) : (t.soldQuantity || 0);
          const price = t.price || 0;
          const rev = reportItem ? Number(reportItem.amount || 0) : (sold * price);
          fallbackRev += rev;
          totalSold += sold;
          totalMax += (t.totalQuantity || 0);

          return {
            type: t.name || 'Vé thông thường',
            sold: sold,
            revenue: rev
          };
        });

        const actualRevenue = orderMetrics?.completedAmount != null
          ? Number(orderMetrics.completedAmount)
          : fallbackRev;

        const actualTicketsSold = orderMetrics?.ticketQuantity != null
          ? Number(orderMetrics.ticketQuantity)
          : (totalSold || ev.currentAttendees || 0);

        setEvent({
          name: ev.title || 'Sự kiện không xác định',
          date: ev.startDate ? new Date(ev.startDate).toLocaleDateString('vi-VN') : '--/--/----',
          status: ev.status === 'PUBLISHED' || ev.status === 'ON_SALE' ? 'Đang mở bán' : ev.status === 'DRAFT' ? 'Sắp diễn ra' : 'Hoàn thành',
          revenue: actualRevenue,
          ticketsSold: actualTicketsSold,
          maxTickets: totalMax || ev.maxAttendees || 0
        });

        setTicketSales(mappedTicketSales);

        const pageViews = traffic?.pageViews != null ? Number(traffic.pageViews) : 0;
        const completedCount = traffic?.completedCount != null
          ? Number(traffic.completedCount)
          : (orderMetrics?.confirmedCount != null ? Number(orderMetrics.confirmedCount) : 0);
        setTrafficMetrics({ pageViews, completedCount });

        const transData = transRes.status === 'fulfilled' && Array.isArray(transRes.value?.data)
          ? transRes.value.data
          : [];
        const evTransactions = transData
          .filter(t => String(t.eventId) === String(id) && t.status === 'SUCCESS')
          .map(t => ({
            id: t.id,
            user: t.userName || t.userEmail || 'Khách hàng',
            ticketType: t.description || (t.eventTitle ? `Giao dịch - ${t.eventTitle}` : 'Mua vé'),
            description: t.description || (t.eventTitle ? `Giao dịch - ${t.eventTitle}` : 'Mua vé'),
            type: t.type === 'REFUND' ? 'Hoàn tiền' : t.type === 'PLATFORM_FEE' ? 'Phí sàn' : 'Thu nhập',
            paymentStatus: t.status,
            date: t.createdAt ? new Date(t.createdAt).toLocaleString('vi-VN') : '--',
            amount: t.type === 'WITHDRAWAL' || t.type === 'REFUND' ? -Math.abs(t.amount) : t.amount,
            status: t.type === 'REFUND' ? 'Hoàn tiền' : t.status === 'SUCCESS' ? 'Thành công' : 'Thất bại'
          }));

        setTransactions(evTransactions);
      } catch (err) {
        console.error("Lỗi khi tải dữ liệu tài chính sự kiện:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchEventFinance();
  }, [id]);

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
  };

  const soldPercent = event.maxTickets > 0 ? Math.min(100, Math.round((event.ticketsSold / event.maxTickets) * 100)) : 0;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 animate-fade-in pb-24">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div>
          <button 
            onClick={() => navigate('/organizer/finance')}
            className="flex items-center gap-2 text-slate-500 hover:text-indigo-600 transition-colors mb-4 font-medium text-sm"
          >
            <span className="material-symbols-outlined text-sm">arrow_back</span>
            Trở lại Tổng quan
          </button>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {event.name}
            </h1>
            <span className={`px-3 py-1 rounded-full text-xs font-medium ${
              event.status === 'Hoàn thành' ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
              : event.status === 'Đang mở bán' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
              : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
            }`}>
              {event.status}
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            Ngày tổ chức: <span className="font-semibold text-slate-700 dark:text-slate-300">{event.date}</span>
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={async () => {
              try {
                const res = await financeService.exportFinancialReport('excel');
                const blob = new Blob([res.data]);
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `BaoCao_TaiChinh_${id}.xlsx`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
              } catch (e) {
                console.error('Export error', e);
                toast.error('Không thể tải xuất tệp báo cáo tài chính.');
              }
            }}
            className="px-5 py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl font-medium transition-all shadow-sm flex items-center gap-2 text-sm"
          >
            <span className="material-symbols-outlined text-xl">download</span>
            Xuất báo cáo Excel
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl p-2.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <span className="material-symbols-outlined text-lg">payments</span>
            </div>
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 truncate">Doanh thu sự kiện</p>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
              {formatCurrency(event.revenue)}
            </h3>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl p-2.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <span className="material-symbols-outlined text-lg">local_activity</span>
            </div>
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 truncate">Số vé đã bán</p>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2">
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
              {event.ticketsSold?.toLocaleString()} <span className="text-xs font-normal text-slate-400">/ {event.maxTickets?.toLocaleString()}</span>
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/70">
              {soldPercent}%
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl p-2.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <span className="material-symbols-outlined text-lg">visibility</span>
            </div>
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 truncate">Lượt xem trang</p>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2">
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
              {loading ? '...' : (trafficMetrics.pageViews || 0).toLocaleString()}
            </h3>
            {trafficMetrics.pageViews > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                {((trafficMetrics.completedCount / trafficMetrics.pageViews) * 100).toFixed(1)}%
              </span>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl p-2.5 bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
              <span className="material-symbols-outlined text-lg">currency_exchange</span>
            </div>
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 truncate">Hoàn tiền</p>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
              {formatCurrency(transactions.filter(t => t.status === 'Hoàn tiền').reduce((sum, t) => sum + Math.abs(t.amount), 0))}
            </h3>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ticket Sales Breakdown Chart */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Phân bổ doanh thu theo loại vé</h2>
          <div className="h-[300px] w-full">
            {loading ? (
              <div className="flex items-center justify-center h-full text-slate-400 text-sm italic">Đang tải biểu đồ...</div>
            ) : ticketSales.length === 0 ? (
              <div className="flex items-center justify-center h-full text-slate-400 text-sm italic">Chưa có dữ liệu bán vé.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ticketSales} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                  <XAxis type="number" tickFormatter={(value) => value >= 1000000 ? value / 1000000 + 'M' : value} tick={{fill: '#64748b'}} />
                  <YAxis dataKey="type" type="category" axisLine={false} tickLine={false} tick={{fill: '#475569', fontWeight: 500}} width={80} />
                  <RechartsTooltip 
                    cursor={{fill: 'transparent'}}
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    formatter={(value) => [formatCurrency(value), 'Doanh thu']}
                  />
                  <Bar dataKey="revenue" fill="#6366f1" radius={[0, 4, 4, 0]} barSize={30} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Detailed Ticket Sales Table */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
           <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Thống kê loại vé</h2>
           <div className="overflow-x-auto">
             <table className="w-full text-left border-collapse">
               <thead>
                 <tr className="border-b border-slate-200 dark:border-slate-800">
                   <th className="pb-3 text-sm font-semibold text-slate-500 uppercase">Loại vé</th>
                   <th className="pb-3 text-sm font-semibold text-slate-500 uppercase text-right">Đã bán</th>
                   <th className="pb-3 text-sm font-semibold text-slate-500 uppercase text-right">Doanh thu</th>
                 </tr>
               </thead>
               <tbody>
                 {loading ? (
                   <tr>
                     <td colSpan="3" className="py-8 text-center text-slate-400 text-sm italic">Đang tải dữ liệu...</td>
                   </tr>
                 ) : ticketSales.length === 0 ? (
                   <tr>
                     <td colSpan="3" className="py-8 text-center text-slate-400 text-sm italic">Chưa có loại vé nào được bán</td>
                   </tr>
                 ) : (
                   ticketSales.map((ticket, index) => (
                     <tr key={index} className="border-b border-slate-100 dark:border-slate-800/50 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                       <td className="py-4 font-medium text-slate-900 dark:text-white">{ticket.type}</td>
                       <td className="py-4 text-right text-slate-700 dark:text-slate-300">{ticket.sold?.toLocaleString()}</td>
                       <td className="py-4 text-right font-bold text-indigo-600 dark:text-indigo-400">{formatCurrency(ticket.revenue)}</td>
                     </tr>
                   ))
                 )}
               </tbody>
             </table>
           </div>
        </div>
      </div>

      {/* Recent Event Transactions */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Lịch sử giao dịch</h2>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsTransactionModalOpen(true)}
              className="text-indigo-600 dark:text-indigo-400 text-sm font-medium hover:underline"
            >
              Xem tất cả
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="py-4 px-4 font-semibold text-sm text-slate-500 uppercase">Mã GD</th>
                <th className="py-4 px-4 font-semibold text-sm text-slate-500 uppercase">Người mua</th>
                <th className="py-4 px-4 font-semibold text-sm text-slate-500 uppercase">Nội dung</th>
                <th className="py-4 px-4 font-semibold text-sm text-slate-500 uppercase">Thời gian</th>
                <th className="py-4 px-4 font-semibold text-sm text-slate-500 uppercase text-right">Số tiền</th>
                <th className="py-4 px-4 font-semibold text-sm text-slate-500 uppercase text-center">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-400 text-sm italic">Đang tải lịch sử giao dịch...</td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-400 text-sm italic">Chưa có giao dịch nào cho sự kiện này</td>
                </tr>
              ) : (
                transactions.map((trx, index) => (
                  <tr key={trx.id || index} className="border-b border-slate-100 dark:border-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-4 px-4 font-medium text-slate-900 dark:text-white text-xs truncate max-w-[120px]">{trx.id}</td>
                    <td className="py-4 px-4 text-slate-700 dark:text-slate-300 text-sm font-medium">{trx.user}</td>
                    <td className="py-4 px-4 text-slate-600 dark:text-slate-400 text-sm">{trx.ticketType}</td>
                    <td className="py-4 px-4 text-slate-500 text-xs">{trx.date}</td>
                    <td className={`py-4 px-4 text-right font-bold text-sm ${trx.status === 'Hoàn tiền' ? 'text-red-500' : 'text-slate-900 dark:text-white'}`}>
                      {trx.status === 'Hoàn tiền' ? '' : '+'}{formatCurrency(trx.amount)}
                    </td>
                    <td className="py-4 px-4 text-center">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        trx.status === 'Thành công' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                        : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                      }`}>
                        {trx.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transaction History Modal */}
      <TransactionHistoryModal 
        isOpen={isTransactionModalOpen}
        onClose={() => setIsTransactionModalOpen(false)}
        transactions={transactions}
      />
    </div>
  );
};

export default OrganizerEventFinancePage;
