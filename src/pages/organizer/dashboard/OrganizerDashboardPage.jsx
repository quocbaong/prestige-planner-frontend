import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { Users, DollarSign, Calendar, CalendarCheck, Plus, X, Eye } from 'lucide-react';
import { dashboardService } from '@/services/admin/dashboardService';
import { eventService } from '@/services/events/eventService';
import { financeService } from '@/services/organizer/financeService';
import { useAuth } from '@/stores/useAuth';
import StatCard from '@/components/ui/StatCard';
import CreateEventMenu from '@/components/organizer/CreateEventMenu';
import { EVENT_IMAGE_PLACEHOLDER } from '@/lib/eventImage';

const getDatesInRange = (fromStr, toStr) => {
  const dates = [];
  const current = new Date(fromStr);
  const end = new Date(toStr);
  for (let i = 0; i < 31; i++) {
    if (current > end) break;
    dates.push(new Date(current));
    current.setDate(current.getDate() + 1);
  }
  return dates;
};

const formatWeekday = (date) => {
  const day = date.getDay();
  const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dayNames[day]} (${dd}/${mm})`;
};

const formatDateKey = (date) => {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const normalizeDayKey = (key) => (key ? String(key).slice(0, 10) : '');
const normalizeMonthKey = (key) => (key ? String(key).slice(0, 7) : '');

const getDefaultDateRange = () => {
  const now = new Date();
  const day = now.getDay();
  // Monday of the current week (Sunday is 0)
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    from: formatDateKey(monday),
    to: formatDateKey(sunday)
  };
};

const STATUS_BADGE_CLASSES = {
  emerald: 'bg-emerald-50 text-emerald-700 border border-emerald-200/70',
  amber: 'bg-amber-50 text-amber-700 border border-amber-200/70',
  rose: 'bg-rose-50 text-rose-700 border border-rose-200/70',
  slate: 'bg-white text-slate-600 border border-slate-200/80',
};

const OrganizerDashboardPage = () => {
  const [period, setPeriod] = useState('month');
  const [selectedYear, setSelectedYear] = useState(() => String(new Date().getFullYear()));
  const [dateRange, setDateRange] = useState(getDefaultDateRange);

  const [overview, setOverview] = useState({ totalAttendees: 0, totalRevenue: 0, upcomingEvents: 0, totalEvents: 0 });
  const [revenueData, setRevenueData] = useState([]);
  const [recentEvents, setRecentEvents] = useState([]);
  const [isRecentEventsModalOpen, setIsRecentEventsModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  useEffect(() => {
    if (!isRecentEventsModalOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsRecentEventsModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isRecentEventsModalOpen]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const apiPeriod = period === 'week' ? 'day' : period;

        const [revenueRes, eventsRes, eventRevenueRes, financeOverviewRes] = await Promise.all([
          dashboardService.getRevenue(apiPeriod),
          eventService.getEvents(),
          dashboardService.getRevenue('event'),
          financeService.getOverview().catch(() => ({ data: {} }))
        ]);

        let revenueList = Array.isArray(revenueRes?.data) ? revenueRes.data : (revenueRes?.data?.data || []);
        let calculatedRevenue = 0;
        let calculatedAttendees = 0;

        if (period === 'week') {
          const dates = getDatesInRange(dateRange.from, dateRange.to);
          const revenueMap = new Map();
          const countMap = new Map();

          revenueList.forEach((item) => {
            const rawKey = item.groupKey || item.groupLabel || item.bucket;
            const normKey = normalizeDayKey(rawKey);
            if (normKey) {
              revenueMap.set(normKey, (revenueMap.get(normKey) || 0) + Number(item.revenue || 0));
              countMap.set(normKey, (countMap.get(normKey) || 0) + Number(item.count || 0));
            }
          });

          revenueList = dates.map(date => {
            const key = formatDateKey(date);
            const label = formatWeekday(date);
            const rev = revenueMap.get(key) || 0;
            const cnt = countMap.get(key) || 0;
            calculatedRevenue += rev;
            calculatedAttendees += cnt;
            return {
              groupKey: key,
              groupLabel: label,
              revenue: rev,
              count: cnt
            };
          });
        } else if (period === 'month') {
          const revenueMap = new Map();
          const countMap = new Map();

          revenueList.forEach((item) => {
            const rawKey = item.groupKey || item.groupLabel || item.bucket;
            const normKey = normalizeMonthKey(rawKey);
            if (normKey && normKey.startsWith(selectedYear)) {
              revenueMap.set(normKey, (revenueMap.get(normKey) || 0) + Number(item.revenue || 0));
              countMap.set(normKey, (countMap.get(normKey) || 0) + Number(item.count || 0));
            }
          });

          const monthsData = Array.from({ length: 12 }, (_, i) => {
            const m = String(i + 1).padStart(2, '0');
            const key = `${selectedYear}-${m}`;
            const rev = revenueMap.get(key) || 0;
            const cnt = countMap.get(key) || 0;
            calculatedRevenue += rev;
            calculatedAttendees += cnt;
            return {
              groupKey: key,
              groupLabel: `Th ${i + 1}`,
              revenue: rev,
              count: cnt
            };
          });
          revenueList = monthsData;
        }

        const rawEvents = Array.isArray(eventsRes?.data) ? eventsRes.data : (eventsRes?.data?.data || []);
        const eventAttendeesSum = rawEvents.reduce((sum, e) => sum + Number(e.currentAttendees || 0), 0);
        const realTotalRevenue = financeOverviewRes?.data?.totalRevenue != null && Number(financeOverviewRes.data.totalRevenue) > 0
          ? Number(financeOverviewRes.data.totalRevenue)
          : calculatedRevenue;

        setOverview({
          totalAttendees: eventAttendeesSum > 0 ? eventAttendeesSum : calculatedAttendees,
          totalRevenue: realTotalRevenue,
          upcomingEvents: rawEvents.filter(event => ['DRAFT', 'PUBLISHED', 'ON_SALE'].includes(event.status)).length,
          totalEvents: rawEvents.length
        });

        const colors = ['from-indigo-500 to-indigo-600', 'from-blue-500 to-indigo-500', 'from-indigo-400 to-indigo-500', 'from-indigo-600 to-indigo-700', 'from-indigo-700 to-indigo-800'];
        const maxRev = Math.max(...revenueList.map(r => Number(r.revenue) || 0), 0);
        const mappedRevenue = revenueList.map((item, i) => {
          const revVal = Number(item.revenue) || 0;
          const height = maxRev > 0 ? Math.max((revVal / maxRev) * 100, revVal > 0 ? 12 : 5) : 5;
          return {
            label: item.groupLabel,
            height: height,
            color: colors[i % colors.length],
            value: new Intl.NumberFormat('vi-VN').format(revVal),
            percent: maxRev > 0 && revVal > 0 ? `${Math.round((revVal / maxRev) * 100)}%` : '0%'
          };
        });
        setRevenueData(mappedRevenue);

        const rawEventRevenues = Array.isArray(eventRevenueRes?.data) ? eventRevenueRes.data : (eventRevenueRes?.data?.data || []);
        const eventRevenues = rawEventRevenues.reduce((acc, curr) => {
          const k = curr.groupKey || curr.groupLabel || curr.bucket;
          if (k) acc[k] = Number(curr.revenue) || 0;
          return acc;
        }, {});

        const sortedEvents = rawEvents
          .slice()
          .sort((a, b) => new Date(b.createdAt || b.startDate) - new Date(a.createdAt || a.startDate))
          .slice(0, 5)
          .map(e => ({
             id: e.id,
             detailPath: `/organizer/events/${e.id}${e.slug ? `/${e.slug}` : ''}`,
             name: e.title,
             type: e.category || 'Sự kiện',
             date: e.startDate ? new Date(e.startDate).toLocaleDateString('vi-VN') : '--',
             // A cancelled event used to fall through to "Hoàn thành".
             status: e.status === 'PUBLISHED' || e.status === 'ON_SALE' ? 'Đang bán vé' : e.status === 'DRAFT' ? 'Sắp diễn ra' : e.status === 'CANCELLED' ? 'Đã huỷ' : 'Hoàn thành',
             statusColor: e.status === 'PUBLISHED' || e.status === 'ON_SALE' ? 'emerald' : e.status === 'DRAFT' ? 'amber' : e.status === 'CANCELLED' ? 'rose' : 'slate',
             income: (e.revenue || eventRevenues[e.id]) ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(e.revenue || eventRevenues[e.id]) : '0 ₫',
             img: e.bannerUrl || e.thumbnailUrl || EVENT_IMAGE_PLACEHOLDER
          }));
        setRecentEvents(sortedEvents);
      } catch (error) {
        console.error("Failed to fetch dashboard data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [period, dateRange, selectedYear]);

  const currentData = revenueData;

  return (
    <div className="p-8 min-h-screen bg-[#fcfdff] animate-in fade-in duration-700">
      {/* Header Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Chào, {user?.fullName || 'Nhà tổ chức'}! 👋
          </h1>
          <p className="text-slate-500 text-xs sm:text-sm font-medium mt-1">
            Dưới đây là tóm tắt những gì đang diễn ra với các sự kiện của bạn.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <CreateEventMenu
            label="Tạo sự kiện mới"
            icon={<Plus className="w-4 h-4" />}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white rounded-xl text-xs font-bold transition shadow-md shadow-indigo-600/20 active:scale-95 cursor-pointer"
          />
        </div>
      </div>

      {/* 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <StatCard
          title="Tổng người tham dự"
          value={loading ? '...' : overview.totalAttendees.toLocaleString('vi-VN')}
          icon={Users}
          iconBg="bg-indigo-50"
          iconColor="text-indigo-600"
        />
        <StatCard
          title="Doanh thu tổng"
          value={loading ? '...' : `${Number(overview.totalRevenue || 0).toLocaleString('vi-VN')} đ`}
          trend="up"
          icon={DollarSign}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
          valueColor="text-emerald-600"
        />
        <StatCard
          title="Tổng số sự kiện"
          value={loading ? '...' : overview.totalEvents.toString()}
          icon={CalendarCheck}
          iconBg="bg-sky-50"
          iconColor="text-sky-600"
        />
        <StatCard
          title="Sự kiện sắp tới"
          value={loading ? '...' : overview.upcomingEvents.toString()}
          trend={overview.upcomingEvents > 0 ? "warning" : "neutral"}
          icon={Calendar}
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <div className="bg-white p-8 pb-6 rounded-[2.5rem] shadow-[0_8px_30px_rgb(0,0,0,0.03)] border border-slate-100/80 overflow-hidden">
            <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-5 mb-6">
              <div>
                <h3 className="text-xl font-black font-headline text-slate-900 tracking-tight">Biểu đồ tăng trưởng</h3>
                <p className="text-xs text-slate-400 font-bold opacity-70">Theo dõi hiệu suất kinh doanh qua thời gian</p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {period === 'month' ? (
                  <div className="relative group">
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(e.target.value)}
                      className="appearance-none bg-slate-50 border border-slate-100 text-slate-700 text-[10px] font-black py-2.5 pl-4 pr-10 rounded-lg focus:outline-none focus:ring-4 focus:ring-indigo-500/10 cursor-pointer transition-all hover:bg-white hover:border-indigo-200"
                    >
                      {[new Date().getFullYear(), new Date().getFullYear() - 1, new Date().getFullYear() - 2].map((y) => (
                        <option key={y} value={String(y)}>Năm {y}</option>
                      ))}
                    </select>
                    <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-base pointer-events-none group-hover:scale-110 transition-transform">event</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 bg-slate-50 p-1.5 rounded-2xl border border-slate-100 shadow-sm animate-in slide-in-from-right-4 duration-300">
                    <input
                      type="date"
                      value={dateRange.from}
                      onChange={(e) => setDateRange({ ...dateRange, from: e.target.value })}
                      className="bg-white border-none text-[9px] font-black text-indigo-600 px-2.5 py-1.5 rounded-lg shadow-sm focus:ring-2 focus:ring-indigo-500/20 outline-none"
                    />
                    <span className="text-slate-300 font-black text-xs">→</span>
                    <input
                      type="date"
                      value={dateRange.to}
                      onChange={(e) => setDateRange({ ...dateRange, to: e.target.value })}
                      className="bg-white border-none text-[9px] font-black text-indigo-600 px-2.5 py-1.5 rounded-lg shadow-sm focus:ring-2 focus:ring-indigo-500/20 outline-none"
                    />
                  </div>
                )}

                <div className="flex bg-slate-100/50 p-1 rounded-2xl border border-slate-200/50">
                  <button
                    onClick={() => setPeriod('week')}
                    className={`text-[9px] font-black px-5 py-2 rounded-xl transition-all duration-300 uppercase tracking-wider ${period === 'week' ? 'bg-white text-indigo-600 shadow-md' : 'text-slate-500 hover:text-slate-700'}`}
                  >
                    Tuần
                  </button>
                  <button
                    onClick={() => setPeriod('month')}
                    className={`text-[9px] font-black px-5 py-2 rounded-xl transition-all duration-300 uppercase tracking-wider ${period === 'month' ? 'bg-white text-indigo-600 shadow-md' : 'text-slate-500 hover:text-slate-700'}`}
                  >
                    Tháng
                  </button>
                </div>
              </div>
            </div>

            <div className="h-96 w-full flex items-end justify-between relative px-4 mt-6">
              {/* Grid Background Lines */}
              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-4">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="w-full border-t border-slate-50 h-0"></div>
                ))}
              </div>

              <AnimatePresence mode="wait">
                <Motion.div
                  key={period}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                  className="w-full flex items-end justify-between gap-2 h-full z-10 pb-2"
                >
                  {currentData.map((item, i) => (
                    <div key={i} className="flex-1 flex flex-col items-center group relative h-full justify-end">
                      {/* Floating Data Label */}
                      <div className="absolute -top-12 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-2 group-hover:translate-y-0 z-20 flex flex-col items-center pointer-events-none">
                        <span className="bg-slate-900 text-white text-[10px] font-black px-3 py-1.5 rounded-xl shadow-2xl whitespace-nowrap">
                          {item.value}{period === 'week' ? ' VND' : ' VND'}
                        </span>
                        <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1 shadow-2xl"></div>
                      </div>

                      {/* The Slim Bar (Neon Style) */}
                      <div className="w-full h-full flex flex-col justify-end items-center relative">
                        <Motion.div
                          initial={{ height: 0 }}
                          animate={{ height: `${item.height}%` }}
                          transition={{ delay: i * 0.04, duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
                          className={`w-4 sm:w-6 bg-gradient-to-t ${item.color} rounded-full relative group-hover:w-6 sm:group-hover:w-9 transition-all duration-500 shadow-[0_10px_30px_rgba(79,70,229,0.15)]`}
                        >
                          {/* Inner Glow */}
                          <div className="absolute inset-0 rounded-full border border-white/20"></div>

                          {/* Percentage inside */}
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-500 delay-100">
                            <span className="text-[8px] sm:text-[11px] font-black text-white rotate-[-90deg] whitespace-nowrap drop-shadow-md">
                              {item.percent}
                            </span>
                          </div>
                        </Motion.div>
                      </div>

                      <span className="mt-3 text-[9px] sm:text-[11px] font-black text-slate-400 group-hover:text-indigo-600 transition-all duration-300 uppercase tracking-widest">
                        {item.label}
                      </span>
                    </div>
                  ))}
                </Motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white p-6 rounded-[2.5rem] shadow-[0_8px_30px_rgb(0,0,0,0.03)] border border-slate-100/80 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-20 h-20 bg-indigo-50/50 rounded-full -mr-10 -mt-10"></div>
            <div className="flex items-center justify-between gap-3 mb-4 relative z-10">
              <div>
                <h3 className="text-lg font-black font-headline text-slate-900 tracking-tight">Sự kiện gần đây</h3>
                <p className="text-[11px] text-slate-400 font-semibold mt-0.5">
                  {loading ? 'Đang tải...' : `${Math.min(recentEvents.length, 4)} sự kiện mới nhất`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRecentEventsModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-indigo-600 text-xs font-black hover:text-indigo-800 transition-colors bg-indigo-50 hover:bg-indigo-100 px-4 py-2 rounded-xl cursor-pointer shrink-0"
              >
                <Eye className="w-3.5 h-3.5" />
                Xem
              </button>
            </div>

            <div className="space-y-2.5 relative z-10">
              {recentEvents.length === 0 ? (
                <div className="py-6 text-center text-slate-400 text-xs font-medium bg-slate-50/50 rounded-2xl">
                  Chưa có sự kiện nào gần đây.
                </div>
              ) : (
                recentEvents.slice(0, 4).map((event, i) => (
                  <Link
                    key={event.id || i}
                    to={event.detailPath}
                    className="w-full h-[84px] text-left flex items-stretch bg-slate-100/80 hover:bg-indigo-50/60 hover:shadow-md hover:shadow-indigo-100/50 border border-slate-200/80 hover:border-indigo-200 rounded-2xl overflow-hidden transition-all duration-300 group cursor-pointer"
                  >
                    <div className="w-24 shrink-0 bg-slate-200 overflow-hidden">
                      <img
                        alt={event.name}
                        className="w-full h-full object-cover rounded-none"
                        src={event.img}
                      />
                    </div>
                    <div className="flex-1 min-w-0 flex items-center justify-between gap-3 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-black text-slate-900 leading-snug break-words group-hover:text-indigo-600 transition-colors">
                          {event.name}
                        </p>
                        <p className="text-[10px] text-slate-500 font-bold mt-0.5">{event.date}</p>
                      </div>
                      <span className={`px-2.5 py-1 ${STATUS_BADGE_CLASSES[event.statusColor] || STATUS_BADGE_CLASSES.slate} text-[9px] font-black rounded-full uppercase tracking-wider shrink-0`}>
                        {event.status}
                      </span>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modal Danh sách sự kiện gần đây */}
      <AnimatePresence>
        {isRecentEventsModalOpen && (
          <Motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsRecentEventsModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
          >
            <Motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[85vh] flex flex-col bg-white rounded-[2rem] shadow-2xl border border-slate-100 overflow-hidden"
            >
              <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
                <div>
                  <h3 className="text-xl font-black font-headline text-slate-900 tracking-tight">Sự kiện gần đây</h3>
                  <p className="text-xs text-slate-400 font-semibold mt-0.5">Danh sách các sự kiện mới nhất của bạn</p>
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    to="/organizer/events"
                    onClick={() => setIsRecentEventsModalOpen(false)}
                    className="text-indigo-600 text-xs font-black hover:text-indigo-800 transition-colors bg-indigo-50 hover:bg-indigo-100 px-4 py-2 rounded-xl"
                  >
                    Xem tất cả
                  </Link>
                  <button
                    type="button"
                    onClick={() => setIsRecentEventsModalOpen(false)}
                    aria-label="Đóng"
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="p-6 overflow-y-auto">
                {recentEvents.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-sm font-medium bg-slate-50 rounded-2xl">
                    Chưa có sự kiện nào gần đây.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="hidden sm:flex items-center text-slate-400 text-[11px] font-black uppercase tracking-[0.15em] pb-1">
                      <div className="w-32 shrink-0" />
                      <div className="flex-1 grid grid-cols-12 gap-3 px-4">
                        <span className="col-span-5">Tên sự kiện</span>
                        <span className="col-span-2">Ngày tổ chức</span>
                        <span className="col-span-3">Trạng thái</span>
                        <span className="col-span-2 text-right">Thu nhập</span>
                      </div>
                    </div>

                    {recentEvents.map((event, i) => (
                      <Link
                        key={event.id || i}
                        to={event.detailPath}
                        onClick={() => setIsRecentEventsModalOpen(false)}
                        className="w-full min-h-[84px] flex items-stretch bg-slate-100/80 hover:bg-indigo-50/60 border border-slate-200/80 hover:border-indigo-200 rounded-2xl overflow-hidden transition-all duration-200 group cursor-pointer"
                      >
                        <div className="w-24 sm:w-32 shrink-0 bg-slate-200 overflow-hidden">
                          <img
                            alt={event.name}
                            className="w-full h-full object-cover rounded-none"
                            src={event.img}
                          />
                        </div>
                        <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-3 px-4 py-3">
                          <div className="sm:col-span-5 min-w-0">
                            <p className="text-sm font-black text-slate-900 leading-snug break-words group-hover:text-indigo-600 transition-colors">
                              {event.name}
                            </p>
                            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-0.5">
                              {event.type}
                            </p>
                          </div>
                          <div className="sm:col-span-2 text-xs text-slate-600 font-bold whitespace-nowrap">
                            {event.date}
                          </div>
                          <div className="sm:col-span-3 whitespace-nowrap">
                            <span className={`px-3 py-1 ${STATUS_BADGE_CLASSES[event.statusColor] || STATUS_BADGE_CLASSES.slate} text-[9px] font-black rounded-full uppercase tracking-wider`}>
                              {event.status}
                            </span>
                          </div>
                          <div className="sm:col-span-2 text-sm font-black text-slate-900 sm:text-right tabular-nums whitespace-nowrap">
                            {event.income}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </Motion.div>
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default OrganizerDashboardPage;
