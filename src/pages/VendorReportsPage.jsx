import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  TrendingUp,
  DollarSign,
  ShoppingBag,
  Star,
  Calendar,
  Download,
  Filter,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  Layers,
  Users,
  CheckCircle2,
  Clock,
  ChevronRight,
  Bot,
  PieChart as PieChartIcon
} from 'lucide-react';
import toast from 'react-hot-toast';

// Dữ liệu doanh thu 9 tháng gần nhất
const MONTHLY_DATA = [
  { month: 'T1', revenue: 45, orders: 18, growth: '+5.2%' },
  { month: 'T2', revenue: 52, orders: 20, growth: '+15.5%' },
  { month: 'T3', revenue: 68, orders: 26, growth: '+30.7%' },
  { month: 'T4', revenue: 60, orders: 22, growth: '-11.7%' },
  { month: 'T5', revenue: 75, orders: 29, growth: '+25.0%' },
  { month: 'T6', revenue: 92, orders: 35, growth: '+22.6%' },
  { month: 'T7', revenue: 84, orders: 31, growth: '-8.6%' },
  { month: 'T8', revenue: 110, orders: 42, growth: '+30.9%' },
  { month: 'T9', revenue: 148, orders: 48, growth: '+34.5%' },
];

// Cơ cấu doanh thu theo danh mục
const CATEGORY_DISTRIBUTION = [
  { name: 'Sân khấu & Trang trí', percentage: 42, amount: '₫62.4M', color: 'bg-indigo-600', text: 'text-indigo-600' },
  { name: 'Âm thanh & Ánh sáng', percentage: 31, amount: '₫46.1M', color: 'bg-blue-500', text: 'text-blue-500' },
  { name: 'MC & Hoạt náo', percentage: 16, amount: '₫23.7M', color: 'bg-sky-400', text: 'text-sky-500' },
  { name: 'Tiệc & Ẩm thực', percentage: 11, amount: '₫16.4M', color: 'bg-emerald-500', text: 'text-emerald-500' },
];

// Bảng xếp hạng dịch vụ bán chạy
const TOP_SERVICES = [
  {
    id: 'SRV-001',
    name: 'Gói âm thanh biểu diễn sân khấu ngoài trời (500 khách)',
    category: 'Âm thanh & Ánh sáng',
    ordersCount: 22,
    revenue: '₫40.7M',
    rating: 4.9,
    onTimeRate: '100%',
    status: 'Tăng trưởng mạnh'
  },
  {
    id: 'SRV-002',
    name: 'Gói trang trí Backdrop & Không gian Check-in Floral Luxury',
    category: 'Sân khấu & Trang trí',
    ordersCount: 16,
    revenue: '₫38.4M',
    rating: 5.0,
    onTimeRate: '98.5%',
    status: 'Bán chạy nhất'
  },
  {
    id: 'SRV-003',
    name: 'MC Song ngữ Anh - Việt sự kiện Hội nghị Doanh nghiệp & Gala',
    category: 'MC & Hoạt náo',
    ordersCount: 18,
    revenue: '₫15.3M',
    rating: 4.8,
    onTimeRate: '100%',
    status: 'Ổn định'
  },
  {
    id: 'SRV-005',
    name: 'Tiệc Teabreak bánh ngọt cao cấp & Trà thảo mộc tự nhiên',
    category: 'Tiệc & Ẩm thực',
    ordersCount: 14,
    revenue: '₫11.9M',
    rating: 4.7,
    onTimeRate: '96.2%',
    status: 'Đang mở rộng'
  }
];

// Đánh giá gần nhất từ các Nhà tổ chức sự kiện
const RECENT_REVIEWS = [
  {
    organizer: 'Emma Nguyễn (FPT Telecom)',
    event: 'Gala Dinner Kỷ Niệm 10 Năm FPT Telecom',
    rating: 5,
    comment: 'Hệ thống âm thanh Line Array cực kỳ chắc và trong trẻo, không bị hú rè dù khán phòng rất rộng. Đội kỹ thuật viên hỗ trợ nhiệt tình từ lúc rehearsal đến khi bế mạc.',
    date: '20/09/2026'
  },
  {
    organizer: 'Linh Trần (The Bliss Wedding)',
    event: 'Lễ Cưới Cổ Tích Hoàng Long & Mai Anh',
    rating: 5,
    comment: 'Backdrop hoa tươi xuất sắc ngoài mong đợi, tone màu pastel tinh tế và cực kỳ ăn ảnh. Bàn giao sớm trước giờ đón khách gần 2 tiếng.',
    date: '18/09/2026'
  },
  {
    organizer: 'Vũ Đức Nam (AI Summit VN)',
    event: 'Hội Thảo Công Nghệ AI Summit Vietnam 2026',
    rating: 4.8,
    comment: 'MC phát âm tiếng Anh rất chuẩn, xử lý tình huống phát sinh khéo léo khi có diễn giả ngoại quốc đổi slide phút chót.',
    date: '12/09/2026'
  }
];

const VendorReportsPage = () => {
  const [timeRange, setTimeRange] = useState('month');
  const [activeTab, setActiveTab] = useState('revenue'); // revenue, services, reviews

  const handleExportReport = () => {
    toast.success('Báo cáo thống kê kinh doanh tháng 9/2026 đã được xuất file thành công!');
  };

  return (
    <div className="space-y-8 pb-12">
      {/* 1. Header Banner & Quick Controls */}
      <section className="relative overflow-hidden rounded-[32px] border border-slate-200 bg-gradient-to-br from-indigo-700 via-blue-600 to-sky-500 p-6 text-white shadow-xl shadow-indigo-500/15 sm:p-8">
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-blue-100 backdrop-blur-md">
              <BarChart3 className="h-3.5 w-3.5" />
              Trung Tâm Báo Cáo & Phân Tích
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-4xl">
              Báo cáo hiệu suất kinh doanh
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-blue-100 sm:text-base">
              Theo dõi chi tiết tốc độ tăng trưởng doanh thu, hiệu quả từng gói dịch vụ, tỷ lệ chuyển đổi và phản hồi từ các Nhà tổ chức sự kiện (Organizer).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-2xl bg-white/15 px-3 py-2 text-xs font-bold text-white backdrop-blur-md border border-white/20">
              <Calendar className="h-4 w-4" />
              <select
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value)}
                className="bg-transparent text-white font-bold outline-none cursor-pointer"
              >
                <option value="month" className="text-slate-800">Tháng này (T9/2026)</option>
                <option value="quarter" className="text-slate-800">Quý 3 / 2026</option>
                <option value="year" className="text-slate-800">Cả năm 2026</option>
              </select>
            </div>

            <button
              onClick={handleExportReport}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-primary shadow-lg shadow-blue-950/20 transition-all hover:bg-blue-50 active:translate-y-0"
            >
              <Download className="h-4 w-4" />
              Xuất báo cáo
            </button>
          </div>
        </div>

        {/* 4 Chỉ số KPI Tăng trưởng chính */}
        <div className="relative z-10 mt-8 grid grid-cols-2 gap-3 border-t border-white/15 pt-6 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-blue-200">Tổng doanh thu chốt</span>
              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                <ArrowUpRight className="h-3 w-3" /> +18.2%
              </span>
            </div>
            <p className="mt-2 text-2xl font-black">₫148.6M</p>
            <p className="mt-1 text-[11px] text-blue-200">Tăng ₫22.8M so với T8</p>
          </div>

          <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-blue-200">Đơn đã phục vụ</span>
              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                <ArrowUpRight className="h-3 w-3" /> +14.3%
              </span>
            </div>
            <p className="mt-2 text-2xl font-black">48 đơn</p>
            <p className="mt-1 text-[11px] text-blue-200">Hoàn thành 100% đúng hẹn</p>
          </div>

          <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-blue-200">Giá trị trung bình/đơn</span>
              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                <ArrowUpRight className="h-3 w-3" /> +5.4%
              </span>
            </div>
            <p className="mt-2 text-2xl font-black">₫3.1M</p>
            <p className="mt-1 text-[11px] text-blue-200">Cao hơn trung bình sàn 12%</p>
          </div>

          <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-blue-200">Điểm đánh giá uy tín</span>
              <span className="inline-flex items-center gap-0.5 text-amber-300 text-xs font-bold">
                <Star className="h-3.5 w-3.5 fill-current" /> 4.9/5
              </span>
            </div>
            <p className="mt-2 text-2xl font-black">98.5%</p>
            <p className="mt-1 text-[11px] text-blue-200">Đánh giá 5 sao từ Organizer</p>
          </div>
        </div>
      </section>

      {/* 2. Biểu đồ Doanh thu & Phân bổ danh mục */}
      <section className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        {/* Biểu đồ Cột doanh thu qua các tháng */}
        <div className="rounded-[30px] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Biểu đồ doanh thu 9 tháng năm 2026</h2>
              <p className="text-xs text-slate-500">Doanh thu tăng trưởng liên tục đặc biệt trong quý 3 mùa cao điểm</p>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-600 border border-emerald-200">
              Đạt 118% chỉ tiêu Q3
            </span>
          </div>

          {/* Vẽ biểu đồ dạng Bar chart tương tác */}
          <div className="flex h-64 items-end gap-3 pt-6 border-b border-slate-100">
            {MONTHLY_DATA.map((item) => {
              const maxRev = 160;
              const heightPercent = Math.round((item.revenue / maxRev) * 100);
              const isCurrentMonth = item.month === 'T9';

              return (
                <div key={item.month} className="group relative flex flex-1 flex-col items-center gap-2 h-full justify-end">
                  {/* Tooltip hiển thị khi hover */}
                  <div className="absolute -top-10 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-800 text-white text-[10px] font-bold rounded-lg py-1 px-2 pointer-events-none whitespace-nowrap shadow-lg z-20">
                    ₫{item.revenue}M • {item.orders} đơn
                  </div>

                  {/* Thanh cột */}
                  <div
                    className={`w-full rounded-t-2xl transition-all duration-300 group-hover:brightness-110 ${
                      isCurrentMonth
                        ? 'bg-gradient-to-t from-primary to-blue-400 shadow-md shadow-primary/20'
                        : 'bg-gradient-to-t from-indigo-100 to-indigo-200 group-hover:from-indigo-300 group-hover:to-indigo-400'
                    }`}
                    style={{ height: `${heightPercent}%` }}
                  />

                  {/* Tên tháng */}
                  <span
                    className={`text-xs font-bold ${
                      isCurrentMonth ? 'text-primary' : 'text-slate-400'
                    }`}
                  >
                    {item.month}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <span>Trung bình: <strong>₫83.1M / tháng</strong></span>
            <span>Tháng cao nhất: <strong>Tháng 9 (₫148M)</strong></span>
          </div>
        </div>

        {/* Phân bổ tỷ trọng theo Danh mục dịch vụ */}
        <div className="rounded-[30px] border border-slate-200 bg-white p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Cơ cấu danh mục</h2>
              <PieChartIcon className="h-5 w-5 text-slate-400" />
            </div>
            <p className="text-xs text-slate-500 mb-6">
              Tỷ trọng đóng góp doanh thu theo ngành hàng dịch vụ trong tháng 9.
            </p>

            {/* Thanh thanh phần trăm trực quan */}
            <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-100 mb-6">
              {CATEGORY_DISTRIBUTION.map((cat) => (
                <div
                  key={cat.name}
                  className={`h-full ${cat.color}`}
                  style={{ width: `${cat.percentage}%` }}
                  title={`${cat.name}: ${cat.percentage}%`}
                />
              ))}
            </div>

            {/* Danh sách phân rã */}
            <div className="space-y-3.5">
              {CATEGORY_DISTRIBUTION.map((cat) => (
                <div key={cat.name} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className={`h-3 w-3 rounded-full ${cat.color}`} />
                    <span className="font-semibold text-slate-700">{cat.name}</span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-slate-900">{cat.amount}</span>
                    <span className="text-slate-400 ml-1.5">({cat.percentage}%)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 rounded-2xl bg-indigo-50/60 p-3.5 text-xs text-indigo-900 border border-indigo-100">
            <span className="font-bold block">💡 Gợi ý tăng trưởng:</span>
            Gói <strong>Sân khấu & Trang trí</strong> đang chiếm doanh thu chủ lực. Nên kết hợp tạo combo với <strong>Âm thanh & Ánh sáng</strong> để nâng AOV.
          </div>
        </div>
      </section>

      {/* 3. Phễu chuyển đổi & Đánh giá Organizer */}
      <section className="grid gap-6 xl:grid-cols-[1fr_1.2fr]">
        {/* Phễu chuyển đổi trên Sàn */}
        <div className="rounded-[30px] border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900 mb-1">Phễu chuyển đổi đơn đặt Sàn</h2>
          <p className="text-xs text-slate-500 mb-6">Từ lượt xem hồ sơ đến hợp đồng chốt cọc thành công</p>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700">1. Lượt xem dịch vụ của bạn</span>
                <strong className="text-slate-900">2,450 lượt</strong>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-indigo-500 rounded-full" style={{ width: '100%' }} />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700">2. Yêu cầu báo giá & tư vấn</span>
                <strong className="text-slate-900">380 yêu cầu (15.5%)</strong>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-blue-500 rounded-full" style={{ width: '60%' }} />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700">3. Đặt cọc ký quỹ qua Sàn</span>
                <strong className="text-emerald-600">48 đơn cọc (12.6%)</strong>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full" style={{ width: '38%' }} />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700">4. Nghiệm thu & Nhận 100% thanh toán</span>
                <strong className="text-primary font-bold">46 đơn hoàn tất (95.8%)</strong>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-primary to-blue-500 rounded-full" style={{ width: '36%' }} />
              </div>
            </div>
          </div>
        </div>

        {/* Đánh giá gần nhất từ Organizer */}
        <div className="rounded-[30px] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Phản hồi gần nhất từ Organizer</h2>
              <p className="text-xs text-slate-500">Đánh giá thực tế sau khi nghiệm thu dịch vụ sự kiện</p>
            </div>
            <div className="flex items-center gap-1 text-amber-500 font-bold text-sm">
              <Star className="h-4 w-4 fill-current" />
              <span>4.9 / 5</span>
            </div>
          </div>

          <div className="space-y-3">
            {RECENT_REVIEWS.map((rev, idx) => (
              <div key={idx} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <strong className="text-slate-900 font-bold">{rev.organizer}</strong>
                    <p className="text-[11px] text-primary font-semibold">{rev.event}</p>
                  </div>
                  <div className="text-right">
                    <div className="flex items-center gap-0.5 text-amber-500 justify-end">
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} className="h-3 w-3 fill-current" />
                      ))}
                    </div>
                    <span className="text-[10px] text-slate-400">{rev.date}</span>
                  </div>
                </div>
                <p className="text-slate-600 leading-relaxed italic">
                  "{rev.comment}"
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Bảng chi tiết hiệu suất từng gói dịch vụ */}
      <section className="rounded-[30px] border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Bảng xếp hạng hiệu suất dịch vụ</h2>
            <p className="text-xs text-slate-500">Doanh thu, số lượt booking và tỷ lệ hoàn thành đúng giờ theo từng gói</p>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            Tổng cộng: {TOP_SERVICES.length} gói dịch vụ chủ lực
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 uppercase tracking-wider font-semibold">
                <th className="pb-3 pl-2">Gói dịch vụ</th>
                <th className="pb-3">Danh mục</th>
                <th className="pb-3 text-center">Số đơn</th>
                <th className="pb-3 text-right">Doanh thu</th>
                <th className="pb-3 text-center">Đánh giá</th>
                <th className="pb-3 text-center">Bàn giao đúng hẹn</th>
                <th className="pb-3 text-right pr-2">Đánh giá xu hướng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {TOP_SERVICES.map((srv) => (
                <tr key={srv.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-4 pl-2">
                    <span className="font-mono text-[10px] text-slate-400 block">{srv.id}</span>
                    <strong className="text-slate-900 text-sm">{srv.name}</strong>
                  </td>
                  <td className="py-4">
                    <span className="rounded-md bg-slate-100 px-2 py-1 font-bold text-slate-700">
                      {srv.category}
                    </span>
                  </td>
                  <td className="py-4 text-center font-bold text-slate-800">
                    {srv.ordersCount}
                  </td>
                  <td className="py-4 text-right font-black text-slate-900 text-sm">
                    {srv.revenue}
                  </td>
                  <td className="py-4 text-center">
                    <span className="inline-flex items-center gap-1 text-amber-500 font-bold">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      {srv.rating}
                    </span>
                  </td>
                  <td className="py-4 text-center">
                    <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {srv.onTimeRate}
                    </span>
                  </td>
                  <td className="py-4 text-right pr-2">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 border border-indigo-100">
                      {srv.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. Gợi ý thông minh từ AI Vendor */}
      <section className="rounded-[30px] border border-primary/20 bg-gradient-to-r from-indigo-50/80 via-blue-50/50 to-sky-50/80 p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="rounded-2xl bg-primary p-3 text-white shadow-md shadow-primary/30">
            <Bot className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                AI Business Assistant Insights
              </span>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                Mùa lễ hội Q4/2026
              </span>
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Cơ hội tăng trưởng doanh thu 35% trong quý tới
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed max-w-4xl">
              Dữ liệu tìm kiếm từ các Organizer trên sàn cho thấy nhu cầu tổ chức <strong>Tiệc Tất Niên (Year End Party)</strong> và <strong>Lễ Tri Ân Khách Hàng</strong> đang tăng <strong>+65%</strong> so với cùng kỳ. Đề xuất: Vendor nên ra mắt sớm combo <em>"Âm thanh biểu diễn + Ánh sáng sân khấu + MC song ngữ"</em> với ưu đãi cọc sớm để chiếm lĩnh lịch phục vụ tháng 11 & 12.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};

export default VendorReportsPage;
