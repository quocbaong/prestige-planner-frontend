import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { Users, DollarSign, Calendar, CalendarCheck, Plus } from 'lucide-react';
import { dashboardService } from '@/services/admin/dashboardService';
import { eventService } from '@/services/events/eventService';
import { scheduleService } from '@/services/organizer/scheduleService';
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

const OrganizerDashboardPage = () => {
  const [period, setPeriod] = useState('month');
  const [selectedYear, setSelectedYear] = useState(() => String(new Date().getFullYear()));
  const [dateRange, setDateRange] = useState(getDefaultDateRange);

  const [overview, setOverview] = useState({ totalAttendees: 0, totalRevenue: 0, upcomingEvents: 0, totalEvents: 0 });
  const [revenueData, setRevenueData] = useState([]);
  const [recentEvents, setRecentEvents] = useState([]);
  const [upcomingTasks, setUpcomingTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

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

        // Fetch real schedule tasks for the active event
        let tasksList = [];
        const activeEvent = rawEvents.find(e => ['PUBLISHED', 'ON_SALE', 'ONGOING', 'DRAFT'].includes(e.status)) || rawEvents[0];
        if (activeEvent?.id) {
          try {
            const schedRes = await scheduleService.getSchedules(activeEvent.id);
            const schedList = Array.isArray(schedRes?.data) ? schedRes.data : [];
            tasksList = schedList.slice(0, 5).map((s, idx) => ({
              time: s.startTime ? `${s.startTime}${s.endTime ? ' - ' + s.endTime : ''}` : '--:--',
              title: s.title || 'Mốc hoạt động',
              subtitle: activeEvent.title,
              color: idx % 3 === 0 ? 'indigo' : idx % 3 === 1 ? 'purple' : 'orange',
              dotColor: idx % 3 === 0 ? 'bg-indigo-500' : idx % 3 === 1 ? 'bg-purple-500' : 'bg-orange-500'
            }));
          } catch (err) {
            console.warn("Could not load schedules for dashboard:", err);
          }
        }
        setUpcomingTasks(tasksList);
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

          <div className="bg-white p-6 rounded-[2.5rem] shadow-[0_8px_30px_rgb(0,0,0,0.03)] border border-slate-100/80">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-black font-headline text-slate-900 tracking-tight">Sự kiện gần đây</h3>
              <Link to="/organizer/events" className="text-indigo-600 text-sm font-black hover:text-indigo-800 transition-colors bg-indigo-50 px-5 py-2 rounded-xl">Xem tất cả</Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-slate-400 text-[11px] font-black border-b border-slate-50 uppercase tracking-[0.2em]">
                    <th className="pb-6 font-label">Tên sự kiện</th>
                    <th className="pb-6 font-label">Ngày tổ chức</th>
                    <th className="pb-6 font-label">Trạng thái</th>
                    <th className="pb-6 font-label text-right">Thu nhập</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {recentEvents.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-400 text-sm font-medium">
                        Chưa có sự kiện nào gần đây.
                      </td>
                    </tr>
                  ) : (
                    recentEvents.map((event, i) => (
                      <tr key={i} className="hover:bg-slate-50/50 transition-all duration-300 group">
                        <td className="py-6">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-2xl overflow-hidden bg-slate-100 border border-slate-100 shadow-sm transition-transform group-hover:scale-105 duration-500">
                              <img alt={event.name} className="w-full h-full object-cover" src={event.img} />
                            </div>
                            <div>
                              <p className="text-sm font-black text-slate-900 tracking-tight">{event.name}</p>
                              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">{event.type}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-6 text-xs text-slate-500 font-bold">{event.date}</td>
                        <td className="py-6">
                          <span className={`px-4 py-1.5 bg-${event.statusColor}-50 text-${event.statusColor}-600 text-[9px] font-black rounded-full uppercase tracking-widest shadow-sm`}>{event.status}</span>
                        </td>
                        <td className="py-6 text-sm font-black text-slate-900 text-right tabular-nums">{event.income}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="space-y-10">
          <div className="bg-white p-6 rounded-[2.5rem] shadow-[0_8px_30px_rgb(0,0,0,0.03)] border border-slate-100/80 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-20 h-20 bg-indigo-50/50 rounded-full -mr-10 -mt-10"></div>
            <h3 className="text-lg font-black font-headline text-slate-900 mb-5 relative z-10 tracking-tight">Thao tác nhanh</h3>
            <div className="space-y-3 relative z-10">
              {[
                { icon: 'confirmation_number', label: 'Quản lý vé & Sự kiện', color: 'indigo', link: '/organizer/events' },
                { icon: 'person_add', label: 'Danh sách khách mời', color: 'purple', link: '/organizer/attendees' },
                { icon: 'timeline', label: 'Lịch trình sự kiện', color: 'blue', link: '/organizer/schedule/timeline' },
              ].map((action, i) => (
                <Link
                  key={i}
                  to={action.link}
                  className="w-full flex items-center justify-between p-3.5 bg-slate-50/50 hover:bg-white hover:shadow-xl hover:shadow-slate-200/50 border border-transparent hover:border-slate-100 rounded-[1.5rem] transition-all duration-500 group"
                >
                  <div className="flex items-center gap-3">
                    <div className={`p-2 bg-${action.color}-50 rounded-xl group-hover:bg-${action.color}-100 transition-colors duration-300`}>
                      <span className={`material-symbols-outlined text-${action.color}-600 text-base`}>{action.icon}</span>
                    </div>
                    <span className="text-xs font-black text-slate-800 tracking-tight">{action.label}</span>
                  </div>
                  <span className="material-symbols-outlined text-slate-300 text-base group-hover:translate-x-1 transition-transform duration-300">chevron_right</span>
                </Link>
              ))}
            </div>
          </div>

          <div className="bg-white p-6 rounded-[2.5rem] shadow-[0_8px_30px_rgb(0,0,0,0.03)] border border-slate-100/80">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-black font-headline text-slate-900 tracking-tight">Việc cần làm</h3>
              <Link to="/organizer/schedule/timeline" className="text-xs font-bold text-indigo-600 hover:text-indigo-800 transition">
                Xem lịch trình
              </Link>
            </div>
            {upcomingTasks.length > 0 ? (
              <div className="relative space-y-1">
                {/* Refined Timeline Line */}
                <div className="absolute left-[7px] top-2 bottom-2 w-[2px] bg-gradient-to-b from-indigo-500 via-purple-500 to-slate-100 rounded-full"></div>

                {upcomingTasks.map((task, i) => (
                  <div key={i} className="relative pl-10 py-3 rounded-2xl transition-all duration-300 hover:bg-slate-50/80 group cursor-pointer">
                    {/* Glowing Dot */}
                    <div className={`absolute left-0 top-[18px] w-[16px] h-[16px] rounded-full border-4 border-white shadow-lg z-10 transition-all duration-500 group-hover:scale-125 ${task.dotColor} ${task.color === 'indigo' ? 'shadow-indigo-200' : task.color === 'purple' ? 'shadow-purple-200' : 'shadow-orange-200'}`}>
                      <div className={`absolute inset-0 rounded-full animate-ping opacity-20 ${task.dotColor}`}></div>
                    </div>

                    <div className="flex flex-col">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest">{task.time}</span>
                        <div className="h-[1px] w-4 bg-slate-100"></div>
                      </div>
                      <h4 className="text-sm font-black text-slate-800 leading-tight group-hover:text-indigo-600 transition-colors">{task.title}</h4>
                      {task.subtitle && (
                        <p className="text-xs text-slate-400 font-bold mt-1 opacity-70 group-hover:opacity-100 transition-opacity italic">{task.subtitle}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-slate-400">
                <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-2 text-slate-400">
                  <span className="material-symbols-outlined text-lg">event_available</span>
                </div>
                <p className="text-xs font-semibold text-slate-500">Chưa có mốc lịch trình nào cần xử lý</p>
                <Link
                  to="/organizer/schedule/timeline"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-3.5 py-1.5 rounded-xl transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm lịch trình sự kiện
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrganizerDashboardPage;
