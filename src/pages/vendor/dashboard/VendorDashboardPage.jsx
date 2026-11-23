import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarRange,
  ChartColumnBig,
  MessageSquare,
  ShoppingBag,
  Star,
  TrendingUp,
  Users,
  Layers,
  Lightbulb,
  Loader2,
  Plus
} from 'lucide-react';
import { marketplaceService } from '@/services/vendor/marketplaceService';
import { getBookingStatusMeta, formatBookingDateTime } from '@/services/vendor/bookingStatus';
import { useAuth } from '@/stores/useAuth';

const quickActions = [
  { title: 'Đăng ký dịch vụ mới', desc: 'Mở gói kinh doanh mới cho mùa lễ hội', icon: BriefcaseBusiness },
  { title: 'Xem chat với organizer', desc: 'Trao đổi trực tiếp yêu cầu với ban tổ chức', icon: MessageSquare },
  { title: 'Tối ưu giá và lịch', desc: 'Cập nhật giá và lịch phục vụ phù hợp', icon: CalendarRange },
];

const VendorDashboardPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [services, setServices] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadDashboardData = useCallback(async () => {
    try {
      // 1. Fetch vendor bookings
      let fetchedBookings = [];
      if (user?.id) {
        try {
          fetchedBookings = await marketplaceService.getBookings({ vendorId: user.id });
        } catch (e) {
          console.warn('Get bookings by vendorId error:', e);
        }
      }
      if (!fetchedBookings || fetchedBookings.length === 0) {
        const allBookings = await marketplaceService.getBookings();
        if (user?.id || user?.email) {
          const filtered = (allBookings || []).filter(
            (b) => b.vendorId === user?.id || (user?.email && b.vendorEmail === user?.email)
          );
          fetchedBookings = filtered.length > 0 ? filtered : allBookings;
        } else {
          fetchedBookings = allBookings || [];
        }
      }
      setBookings(Array.isArray(fetchedBookings) ? fetchedBookings : []);

      // 2. Fetch vendor services
      try {
        const vendorServices = await marketplaceService.getVendorServices(null, user?.id);
        setServices(Array.isArray(vendorServices) ? vendorServices : []);
      } catch (e) {
        console.warn('Get vendor services error:', e);
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, user?.email]);

  useEffect(() => {
    loadDashboardData();
    const unsubBookings = marketplaceService.subscribeBookings(loadDashboardData);
    const unsubServices = marketplaceService.subscribe(loadDashboardData);
    return () => {
      unsubBookings();
      unsubServices();
    };
  }, [loadDashboardData]);

  // Revenue is earned only once the organizer accepts the work; requested, unpaid, expired or
  // disputed bookings are not revenue. Matches the vendor finance page's total revenue.
  const acceptedBookings = useMemo(
    () => bookings.filter((b) => b.status === 'WORK_ACCEPTED'),
    [bookings]
  );

  // Compute metrics from real data
  const metrics = useMemo(() => {
    const totalRev = acceptedBookings.reduce((sum, b) => sum + (Number(b.quotedPrice) || 0), 0);

    const totalOrders = bookings.length;

    const uniqueClients = new Set(
      bookings.map((b) => b.organizerId || b.organizerName).filter(Boolean)
    ).size;

    const activeServicesCount = services.filter((s) => s.status === 'ACTIVE').length;

    const formattedRev =
      totalRev >= 1000000000
        ? `${(totalRev / 1000000000).toFixed(1)}B đ`
        : totalRev >= 1000000
        ? `${(totalRev / 1000000).toFixed(1)}M đ`
        : `${totalRev.toLocaleString('vi-VN')} đ`;

    return [
      {
        label: 'Doanh thu dịch vụ',
        value: formattedRev,
        change: `${acceptedBookings.length} đơn đã nghiệm thu`,
        icon: TrendingUp,
        tone: 'bg-indigo-100 text-indigo-600'
      },
      {
        label: 'Tổng đơn đặt',
        value: String(totalOrders),
        change: totalOrders > 0 ? `+${totalOrders}` : '0',
        icon: ShoppingBag,
        tone: 'bg-emerald-100 text-emerald-600'
      },
      {
        label: 'Nhà tổ chức',
        value: String(uniqueClients),
        change: uniqueClients > 0 ? `+${uniqueClients}` : '0',
        icon: Users,
        tone: 'bg-sky-100 text-sky-600'
      },
      {
        label: 'Gói đang hoạt động',
        value: String(activeServicesCount),
        change: `${services.length} tổng`,
        icon: Layers,
        tone: 'bg-amber-100 text-amber-600'
      }
    ];
  }, [bookings, services, acceptedBookings]);

  // Mapped recent orders
  const recentOrders = useMemo(() => {
    return bookings.slice(0, 5).map((b) => {
      const statusMeta = getBookingStatusMeta(b);
      const rawDate = b.eventDate || b.eventStartAt;
      let dateStr = 'Trong ngày';
      if (rawDate) {
        dateStr =
          typeof rawDate === 'string' && rawDate.includes('(')
            ? rawDate.split('(')[0].trim()
            : formatBookingDateTime(rawDate, 'Trong ngày');
      }

      const price = Number(b.quotedPrice) || 0;
      const formattedPrice =
        price >= 1000000 ? `${(price / 1000000).toFixed(1)}M đ` : `${price.toLocaleString('vi-VN')} đ`;

      return {
        id: b.id,
        client: b.organizerName || 'Nhà tổ chức sự kiện',
        item: b.serviceName || 'Gói dịch vụ',
        date: dateStr,
        amount: formattedPrice,
        status: statusMeta.label,
        statusClass: `${statusMeta.badge} border`
      };
    });
  }, [bookings]);

  // Biểu đồ doanh thu 7 tháng gần nhất từ dữ liệu thực
  const chartData = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const months = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), currentMonth - i, 1);
      months.push({
        label: `T${d.getMonth() + 1}`,
        year: d.getFullYear(),
        month: d.getMonth() + 1,
        total: 0,
        orders: 0,
        isCurrent: i === 0,
      });
    }

    const parseDate = (val) => {
      if (!val) return null;
      if (Array.isArray(val)) {
        return new Date(val[0], (val[1] || 1) - 1, val[2] || 1, val[3] || 0, val[4] || 0, val[5] || 0);
      }
      const d = new Date(val);
      return !isNaN(d.getTime()) ? d : null;
    };

    acceptedBookings.forEach((b) => {
      const d = parseDate(b.settledAt) || parseDate(b.createdAt) || parseDate(b.created_at);
      if (d) {
        const y = d.getFullYear();
        const m = d.getMonth() + 1;
        const target = months.find((entry) => entry.year === y && entry.month === m);
        if (target) {
          target.total += Number(b.quotedPrice) || 0;
          target.orders += 1;
        }
      }
    });

    const maxTotal = Math.max(...months.map((m) => m.total), 10000000);
    return months.map((m) => {
      const height =
        maxTotal > 0 && m.total > 0
          ? Math.max(Math.round((m.total / maxTotal) * 100), 16)
          : m.isCurrent ? 8 : 4;
      const formatted =
        m.total >= 1000000000
          ? `${(m.total / 1000000000).toFixed(1)}B đ`
          : m.total >= 1000000
          ? `${(m.total / 1000000).toFixed(1)}M đ`
          : m.total > 0
          ? `${m.total.toLocaleString('vi-VN')} đ`
          : '0 đ';
      return {
        ...m,
        height,
        formatted
      };
    });
  }, [acceptedBookings]);

  // Until the first load returns, every count would read 0 ("Gói dịch vụ của bạn (0)"), which looks
  // like real data. Later refreshes keep the numbers on screen instead of flashing the loader.
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 rounded-2xl border border-slate-100 bg-white shadow-sm">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-3" />
        <p className="text-sm font-semibold text-slate-600">Đang tải bảng điều khiển...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      <section className="relative overflow-hidden rounded-[32px] border border-white/15 bg-gradient-to-br from-indigo-900 via-indigo-800 to-blue-900 p-7 sm:p-9 text-white shadow-2xl shadow-indigo-950/25">
        {/* Ambient background depth elements */}
        <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="pointer-events-none absolute right-1/3 -bottom-16 h-64 w-64 rounded-full bg-sky-400/15 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.08),transparent_70%)]" />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3">
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl lg:text-4xl text-white">
              Chào mừng trở lại, <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-indigo-100 to-sky-200">{user?.fullName || 'Đối Tác Vendor'}</span>
            </h1>

            <p className="max-w-2xl text-xs sm:text-sm text-indigo-100/90 leading-relaxed font-medium">
              Trung tâm điều phối dịch vụ và theo dõi doanh thu thực tế. Quản lý gói cung ứng và kết nối trực tiếp cùng các Ban Tổ Chức sự kiện trên nền tảng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => navigate('/vendor/orders')}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-xs sm:text-sm font-bold text-white backdrop-blur-md transition-all hover:bg-white/20 active:scale-95 cursor-pointer shadow-sm"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Xem đơn đặt ({bookings.length})</span>
            </button>

            <button
              onClick={() => navigate('/vendor/services')}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-xs sm:text-sm font-bold text-indigo-900 shadow-lg shadow-black/15 transition-all hover:bg-slate-50 hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              <Plus className="h-4 w-4 text-indigo-600" />
              <span>Tạo gói dịch vụ</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4 Chỉ số KPIs từ dữ liệu thật */}
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div className={`rounded-2xl p-2 ${item.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-600">
                  <ArrowUpRight className="h-3 w-3" />
                  {item.change}
                </span>
              </div>
              <p className="text-sm font-medium text-slate-500">{item.label}</p>
              <h3 className="mt-2 text-3xl font-bold text-slate-900">{item.value}</h3>
            </div>
          );
        })}
      </section>

      {/* Khối nội dung chính 2 cột: Cột trái (Biểu đồ + Gói dịch vụ) & Cột phải (Hành động + Đơn hàng + Mẹo) */}
      <section className="grid gap-6 xl:grid-cols-[1.5fr_1fr] items-start">
        {/* Cột trái */}
        <div className="space-y-6">
          {/* Doanh thu & Tiến độ */}
          <div className="rounded-[30px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Doanh thu & Tiến độ</h2>
                <p className="text-sm text-slate-500">Tăng trưởng dịch vụ theo chu kỳ</p>
              </div>
              <button
                onClick={() => navigate('/vendor/reports')}
                className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200 transition cursor-pointer"
              >
                Chi tiết báo cáo
              </button>
            </div>

            {/* Biểu đồ thanh doanh thu 7 tháng gần nhất */}
            <div className="flex h-56 items-end gap-3 sm:gap-4 pt-6 border-b border-slate-100">
              {chartData.map((item, index) => (
                <div
                  key={index}
                  className="group relative flex flex-1 flex-col items-center gap-2 h-full justify-end"
                >
                  {/* Tooltip khi hover */}
                  <div className="absolute -top-10 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none z-20">
                    <span className="bg-slate-900 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg shadow-md whitespace-nowrap">
                      {item.formatted} {item.orders > 0 ? `• ${item.orders} đơn` : ''}
                    </span>
                  </div>

                  {/* Cột biểu đồ */}
                  <div
                    className={`w-full rounded-t-2xl transition-all duration-500 group-hover:brightness-110 ${
                      item.total > 0
                        ? 'bg-gradient-to-t from-indigo-600 via-indigo-500 to-sky-400 shadow-md shadow-indigo-500/25'
                        : item.isCurrent
                        ? 'bg-indigo-100/70 border-t-2 border-indigo-400'
                        : 'bg-slate-100 hover:bg-slate-200'
                    }`}
                    style={{ height: `${item.height}%` }}
                  />

                  {/* Nhãn tháng */}
                  <span
                    className={`text-[11px] font-bold transition-colors ${
                      item.isCurrent
                        ? 'text-indigo-600 font-extrabold'
                        : 'text-slate-400 group-hover:text-slate-700'
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between text-xs text-slate-500 font-medium">
              <span>
                Tổng đơn: <strong className="text-slate-800">{acceptedBookings.length} đơn đã nghiệm thu</strong>
              </span>
              <span>
                Tháng này ({chartData.find((m) => m.isCurrent)?.label}): <strong className="text-indigo-600 font-bold">{chartData.find((m) => m.isCurrent)?.formatted || '0 đ'}</strong>
              </span>
            </div>
          </div>

          {/* Gói dịch vụ của bạn */}
          <div className="rounded-[30px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">
                Gói dịch vụ của bạn ({services.length})
              </h2>
              <button
                onClick={() => navigate('/vendor/services')}
                className="text-sm font-semibold text-primary hover:underline cursor-pointer"
              >
                Xem tất cả
              </button>
            </div>

            <div className="space-y-4">
              {services.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Bạn chưa đăng ký gói dịch vụ nào. Bấm "+ Tạo gói dịch vụ" để bắt đầu.
                </div>
              ) : (
                services.slice(0, 3).map((service) => (
                  <div key={service.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-base font-bold text-slate-800">{service.name}</h3>
                        <p className="mt-1 text-xs font-medium text-emerald-600">
                          {service.status === 'ACTIVE'
                            ? 'Đang hoạt động'
                            : service.status === 'PENDING'
                            ? 'Chờ duyệt'
                            : 'Tạm ẩn'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-slate-500">Đơn giá niêm yết</p>
                        <p className="text-lg font-bold text-slate-900">
                          {(service.price || 0).toLocaleString('vi-VN')} đ
                        </p>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-500">
                        <span>Lượt đặt: {service.bookingsCount || 0} lần</span>
                        <span>Đánh giá: 5.0 ⭐</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200">
                        <div
                          className="h-2 rounded-full bg-gradient-to-r from-indigo-500 to-blue-400"
                          style={{ width: `${Math.min(100, Math.max(20, (service.bookingsCount || 1) * 25))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Cột phải */}
        <div className="space-y-6">
          {/* Hành động nhanh */}
          <div className="rounded-[30px] border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Hành động nhanh</h3>
              <ChartColumnBig className="h-5 w-5 text-slate-400" />
            </div>
            <div className="space-y-3">
              {quickActions.map(({ title, desc, icon: Icon }) => (
                <div
                  key={title}
                  onClick={() => {
                    if (title === 'Đăng ký dịch vụ mới') navigate('/vendor/services');
                    else if (title === 'Xem chat với organizer') navigate('/vendor/chat');
                  }}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-3 transition hover:bg-slate-100 hover:border-slate-300 cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className="rounded-xl bg-indigo-100 p-2 text-indigo-600">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{title}</p>
                      <p className="mt-1 text-xs text-slate-500">{desc}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Đơn hàng mới */}
          <div className="rounded-[30px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Đơn hàng mới</h2>
              <button
                onClick={() => navigate('/vendor/orders')}
                className="text-sm font-semibold text-primary hover:underline cursor-pointer"
              >
                Xem tất cả
              </button>
            </div>
            <div className="space-y-3">
              {recentOrders.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Chưa có đơn đặt dịch vụ nào. Khi khách hàng đặt lịch sẽ hiển thị tại đây.
                </div>
              ) : (
                recentOrders.map((order) => (
                  <div
                    key={order.id}
                    onClick={() => navigate('/vendor/orders')}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-3 transition hover:bg-slate-100 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-slate-800">{order.item}</p>
                        <p className="mt-1 text-xs text-slate-500">{order.client}</p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${order.statusClass}`}>
                        {order.status}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                      <span className="font-mono font-semibold">{order.id}</span>
                      <span>{order.date}</span>
                    </div>
                    <div className="mt-2 text-right text-sm font-bold text-slate-900">{order.amount}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Mẹo cho nhà cung cấp */}
          <div className="rounded-[30px] border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-lg font-bold text-slate-900">Mẹo cho nhà cung cấp</h3>
            <div className="rounded-2xl bg-gradient-to-r from-indigo-50 to-sky-50 p-4">
              <div className="flex items-center gap-2 text-primary">
                <Lightbulb className="h-4 w-4" />
                <span className="text-xs font-bold uppercase tracking-[0.12em]">Mẹo chung</span>
              </div>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                Thêm hình ảnh thực tế chất lượng cao và các gói âm thanh ánh sáng cho mùa sự kiện cuối năm để khách hàng dễ hình dung dịch vụ hơn.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default VendorDashboardPage;
