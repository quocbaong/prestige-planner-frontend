import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Ticket,
  TrendingUp,
  QrCode,
  MapPin,
  Trash2,
  Clock,
  History,
  X,
  Compass,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '@/stores/useAuth';
import { registrationService } from '@/services/attendee/registrationService';
import { eventService } from '@/services/events/eventService';
import { attendeeEventPath, eventPath } from '@/lib/eventPath';
import ConfirmActionModal from '@/components/modals/ConfirmActionModal';

const categoryMap = {
  MUSIC: { label: 'Âm nhạc', icon: 'music_note' },
  TECH: { label: 'Công nghệ', icon: 'lan' },
  FOOD: { label: 'Ẩm thực', icon: 'restaurant' },
  ART: { label: 'Nghệ thuật', icon: 'palette' },
  BUSINESS: { label: 'Doanh nghiệp', icon: 'rocket_launch' },
  SPORTS: { label: 'Thể thao', icon: 'sports_soccer' },
  EDUCATION: { label: 'Giáo dục', icon: 'school' },
  ENTERTAINMENT: { label: 'Giải trí', icon: 'celebration' },
  OTHER: { label: 'Khác', icon: 'event' }
};

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const formatCurrency = (val) => {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
};

const formatPrice = (price) => {
  if (price === undefined || price === null || Number(price) === 0) return 'Miễn phí';
  return formatCurrency(price);
};

const getItemPriceLabel = (item) => {
  if (!item) return 'Miễn phí';

  let minPrice = item.minPrice !== undefined && item.minPrice !== null ? Number(item.minPrice) : null;
  let maxPrice = item.maxPrice !== undefined && item.maxPrice !== null ? Number(item.maxPrice) : null;

  if (Array.isArray(item.ticketTypes) && item.ticketTypes.length > 0) {
    const prices = item.ticketTypes.map(t => Number(t.price) || 0);
    minPrice = Math.min(...prices);
    maxPrice = Math.max(...prices);
  } else if (item.price !== undefined && item.price !== null) {
    minPrice = Number(item.price) || 0;
    maxPrice = minPrice;
  }

  if (minPrice === null || isNaN(minPrice)) {
    return 'Miễn phí';
  }

  if (minPrice === 0 && (maxPrice === 0 || maxPrice === null || isNaN(maxPrice))) {
    return 'Miễn phí';
  }

  if (minPrice === 0 && maxPrice > 0) {
    return 'Từ 0 ₫';
  }

  if (minPrice === maxPrice) {
    return formatCurrency(minPrice);
  }

  return `Từ ${formatCurrency(minPrice)}`;
};

const AttendeeDashboardPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [stats, setStats] = useState({ upcomingCount: 0, totalTickets: 0 });
  const [recentBookings, setRecentBookings] = useState([]);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [loading, setLoading] = useState(true);

  // Load recently viewed events from localStorage
  const loadRecentlyViewed = () => {
    const list = eventService.getRecentlyViewed();
    setRecentlyViewed(list);
  };

  useEffect(() => {
    loadRecentlyViewed();

    window.addEventListener('recently_viewed_updated', loadRecentlyViewed);
    window.addEventListener('storage', loadRecentlyViewed);
    return () => {
      window.removeEventListener('recently_viewed_updated', loadRecentlyViewed);
      window.removeEventListener('storage', loadRecentlyViewed);
    };
  }, []);

  // Load registration stats and recent bookings
  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        setLoading(true);
        const response = await registrationService.getMyRegistrations();
        const regs = response.data || [];

        const now = new Date();
        let upcoming = 0;
        let ticketsCount = 0;

        regs.forEach(reg => {
          const isCancelled = reg.status === 'CANCELLED' || reg.status === 'REFUNDED';
          const endDate = reg.eventEndDate
            ? new Date(reg.eventEndDate)
            : (reg.eventStartDate ? new Date(reg.eventStartDate) : new Date(reg.createdAt));
          if (!isCancelled && endDate >= now) {
            upcoming++;
          }
          if (reg.status === 'CONFIRMED' && reg.tickets) {
            ticketsCount += reg.tickets.length;
          }
        });

        setStats({
          upcomingCount: upcoming,
          totalTickets: ticketsCount
        });

        // 2 most recent active registrations (or recent overall if no active)
        const activeBookings = regs.filter(r => r.status !== 'CANCELLED' && r.status !== 'REFUNDED');
        setRecentBookings(activeBookings.length > 0 ? activeBookings.slice(0, 2) : regs.slice(0, 2));
      } catch (err) {
        console.error('Error loading attendee dashboard stats:', err);
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
  }, []);

  const [isClearHistoryOpen, setIsClearHistoryOpen] = useState(false);

  const handleClearHistory = () => {
    setIsClearHistoryOpen(true);
  };

  const confirmClearHistory = () => {
    eventService.clearRecentlyViewed();
    setRecentlyViewed([]);
    setIsClearHistoryOpen(false);
  };

  const handleRemoveSingleItem = (id, e) => {
    e.stopPropagation();
    const updated = eventService.removeRecentlyViewed(id);
    setRecentlyViewed(updated);
  };

  const displayName = user?.fullName || user?.email?.split('@')[0] || 'Hội viên';

  return (
    <div className="px-6 lg:px-10 pt-4 lg:pt-6 pb-24 space-y-10 animate-in fade-in duration-500 bg-[#fbfcff] min-h-screen">

      {/* 1. Compact Premium Greeting Section */}
      <div className="relative overflow-hidden bg-slate-900 rounded-[36px] p-8 lg:p-12 text-white shadow-xl shadow-indigo-100/20">
        <div className="absolute top-[-60px] right-[-60px] w-64 h-64 bg-indigo-600/20 blur-[90px] rounded-full pointer-events-none" />

        <div className="relative z-10 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-8">
          {/* Left: Content */}
          <div className="space-y-3 flex-1 min-w-0">
            <h2 className="text-3xl lg:text-4xl font-black leading-tight tracking-tight">
              Chào mừng quay lại,{' '}
              <span className="whitespace-nowrap">
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-purple-300 to-pink-400">{displayName}!</span>&nbsp;<span className="inline-block align-baseline" aria-hidden="true">👋</span>
              </span>
            </h2>
            <p className="text-xs lg:text-sm text-slate-300 font-medium leading-relaxed">
              Theo dõi lịch trình các sự kiện đã đăng ký, tiếp tục đặt vé cho các sự kiện bạn vừa xem gần đây.
            </p>
          </div>

          {/* Right: Modern Stats */}
          <div className="flex gap-4 w-full xl:w-auto shrink-0">
            <div className="flex-1 xl:w-[210px] bg-white/[0.04] border border-white/10 p-5 rounded-2xl group hover:bg-white/[0.07] transition-all">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-[10px] shrink-0 transition-transform group-hover:scale-105">
                  <Calendar className="w-4 h-4" />
                </div>
                <p className="text-[11px] font-black text-white/60 uppercase tracking-wider leading-tight">Sự kiện sắp tới</p>
              </div>
              <div className="flex items-baseline gap-2">
                <h4 className="text-3xl font-black">{loading ? '...' : stats.upcomingCount}</h4>
                {stats.upcomingCount > 0 && (
                  <span className="text-[9px] font-black text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded">MỚI</span>
                )}
              </div>
            </div>

            <div className="flex-1 xl:w-[210px] bg-white/[0.04] border border-white/10 p-5 rounded-2xl group hover:bg-white/[0.07] transition-all">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="p-2 bg-purple-500/20 text-purple-400 rounded-[10px] shrink-0 transition-transform group-hover:scale-105">
                  <Ticket className="w-4 h-4" />
                </div>
                <p className="text-[11px] font-black text-white/60 uppercase tracking-wider leading-tight">Vé đã sở hữu</p>
              </div>
              <h4 className="text-3xl font-black">{loading ? '...' : stats.totalTickets}</h4>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Main Grid Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
        
        {/* Left Column (8 cols): Recently Viewed + Booked Events */}
        <div className="xl:col-span-8 space-y-10">

          {/* SECTION A: SỰ KIỆN ĐÃ XEM GẦN ĐÂY (FEATURED REQUEST) */}
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-lg lg:text-xl font-black text-slate-900 tracking-tight">
                    Đã xem gần đây
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Các sự kiện bạn đã quan tâm và bấm xem chi tiết gần đây.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {recentlyViewed.length > 0 && (
                  <button
                    onClick={handleClearHistory}
                    className="text-xs font-bold text-slate-400 hover:text-rose-600 flex items-center gap-1 transition-colors py-1"
                    title="Xóa lịch sử xem"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa lịch sử</span>
                  </button>
                )}
                <button
                  onClick={() => navigate('/attendee/explore')}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-colors"
                >
                  <span>Khám phá thêm</span>
                </button>
              </div>
            </div>

            {/* List of Recently Viewed Events */}
            {recentlyViewed.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {recentlyViewed.slice(0, 6).map((item) => {
                  const catInfo = categoryMap[item.category] || categoryMap.OTHER;
                  const priceLabel = getItemPriceLabel(item);

                  return (
                    <div
                      key={item.id || item.slug}
                      onClick={() => navigate(attendeeEventPath(item))}
                      className="bg-white rounded-2xl overflow-hidden border border-slate-200/90 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 flex flex-col sm:flex-row group cursor-pointer"
                    >
                      {/* Left Banner */}
                      <div className="relative sm:w-52 md:w-48 lg:w-52 h-36 sm:h-auto shrink-0 overflow-hidden bg-slate-900">
                        {/* Category Tag */}
                        <div className="absolute top-2.5 left-2.5 z-10 bg-white/95 backdrop-blur-md text-slate-800 text-[9px] font-bold px-2 py-0.5 rounded-md shadow-sm border border-slate-200/50 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[11px] text-indigo-600">{catInfo.icon}</span>
                          <span>{catInfo.label}</span>
                        </div>

                        {item.bannerUrl || item.thumbnailUrl ? (
                          <img
                            src={eventService.getEventImageUrl(item) || item.bannerUrl || item.thumbnailUrl}
                            alt={item.title}
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-slate-800 via-indigo-950 to-slate-900 flex flex-col items-center justify-center text-indigo-300/70 p-3 text-center">
                            <Calendar className="w-7 h-7 mb-1.5 opacity-80" />
                            <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                              Sự kiện
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Right Content */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <h4
                              className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-indigo-600 transition-colors"
                              title={item.title}
                            >
                              {item.title}
                            </h4>
                            <button
                              onClick={(e) => handleRemoveSingleItem(item.id, e)}
                              className="w-6 h-6 shrink-0 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all opacity-0 group-hover:opacity-100 cursor-pointer"
                              title="Xóa khỏi danh sách đã xem"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="space-y-1 text-xs text-slate-500">
                            <div className="flex items-center gap-1.5 font-medium">
                              <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              <span className="truncate">{formatDate(item.startDate) || 'Đang cập nhật'}</span>
                            </div>
                            <div className="flex items-center gap-1.5 font-medium">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="line-clamp-1">{item.venue || item.city || 'Địa điểm trực tuyến'}</span>
                            </div>
                          </div>
                        </div>

                        {/* Footer: Price & Buy CTA */}
                        <div className="px-4 py-2.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[9px] text-slate-400 uppercase font-bold block leading-none mb-0.5">Giá</span>
                            <span className={`text-xs font-black ${
                              priceLabel === 'Miễn phí' ? 'text-emerald-600' : 'text-slate-900'
                            }`}>
                              {priceLabel}
                            </span>
                          </div>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(attendeeEventPath(item));
                            }}
                            className="bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold text-xs py-1.5 px-3.5 rounded-lg shadow-sm shadow-indigo-100 flex items-center transition-all cursor-pointer"
                          >
                            <span>Mua vé ngay</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-8 text-center space-y-3">
                <div className="w-12 h-12 bg-indigo-50 text-indigo-500 rounded-xl flex items-center justify-center mx-auto">
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Chưa có sự kiện nào đã xem gần đây</h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                    Khi bạn bấm vào xem chi tiết các sự kiện trên hệ thống, các sự kiện đó sẽ tự động hiển thị tại đây để bạn dễ dàng quay lại đặt vé.
                  </p>
                </div>
                <button
                  onClick={() => navigate('/attendee/explore')}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-sm transition-all inline-flex items-center gap-1.5"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Khám phá sự kiện ngay</span>
                </button>
              </div>
            )}
          </div>

          {/* SECTION B: VÉ & SỰ KIỆN ĐÃ ĐẶT GẦN ĐÂY */}
          <div className="space-y-5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
              <div>
                <h3 className="text-lg lg:text-xl font-black text-slate-900 tracking-tight">
                  Vé & Sự kiện đã đặt
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  Sự kiện bạn đã đăng ký tham gia gần đây nhất.
                </p>
              </div>
              <button
                onClick={() => navigate('/attendee/events')}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-colors"
              >
                <span>Xem tất cả sự kiện của tôi</span>
              </button>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {[1, 2].map((i) => (
                  <div key={i} className="bg-white rounded-2xl border border-slate-100 h-[220px] animate-pulse"></div>
                ))}
              </div>
            ) : recentBookings.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {recentBookings.map((reg) => {
                  const bannerSrc = reg.eventBannerUrl
                    ? eventService.resolveMediaUrl(reg.eventBannerUrl)
                    : null;
                  return (
                    <div
                      key={reg.id}
                      className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col sm:flex-row group"
                    >
                      {/* Left Banner */}
                      <div
                        onClick={() => navigate(attendeeEventPath({ id: reg.eventId, slug: reg.eventSlug }))}
                        className="relative sm:w-52 md:w-48 lg:w-52 h-36 sm:h-auto shrink-0 overflow-hidden bg-slate-900 cursor-pointer"
                      >
                        {bannerSrc ? (
                          <img
                            src={bannerSrc}
                            alt={reg.eventTitle}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-slate-800 via-indigo-950 to-slate-900 flex flex-col items-center justify-center text-indigo-300/70 p-3 text-center">
                            <Calendar className="w-7 h-7 mb-1.5 opacity-80" />
                            <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                              Sự kiện
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Right Content */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div className="p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold flex items-center gap-1 shrink-0 ${
                              reg.status === 'CONFIRMED'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-300'
                            }`}>
                              {reg.status === 'CONFIRMED' ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <AlertCircle className="w-3 h-3" />
                              )}
                              <span>{reg.status === 'CONFIRMED' ? 'Đã xác nhận' : 'Chờ thanh toán'}</span>
                            </span>
                            <span className="text-xs font-bold text-slate-500 shrink-0">
                              {reg.tickets?.length || 1} vé
                            </span>
                          </div>

                          <h4
                            onClick={() => navigate(attendeeEventPath({ id: reg.eventId, slug: reg.eventSlug }))}
                            className="text-sm font-bold text-slate-900 tracking-tight leading-snug line-clamp-2 hover:text-indigo-600 cursor-pointer transition-colors"
                            title={reg.eventTitle}
                          >
                            {reg.eventTitle}
                          </h4>

                          <div className="space-y-1 text-xs text-slate-600">
                            <div className="flex items-center gap-1.5 font-medium">
                              <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              <span className="truncate">{formatDate(reg.eventStartDate)}</span>
                            </div>
                            <div className="flex items-center gap-1.5 font-medium">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="line-clamp-1">{reg.eventVenue || 'Địa điểm trực tuyến'}</span>
                            </div>
                          </div>
                        </div>

                        <div className="px-4 py-2.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end">
                          <button
                            onClick={() => reg.status === 'PENDING'
                              ? navigate(eventPath({ id: reg.eventId, slug: reg.eventSlug }), { state: { pendingRegistrationId: reg.id } })
                              : navigate('/attendee/tickets', { state: { selectedRegId: reg.id } })}
                            className="bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold text-xs py-1.5 px-3.5 rounded-lg shadow-sm shadow-indigo-100 flex items-center transition-all cursor-pointer"
                          >
                            <span>{reg.status === 'PENDING' ? 'Thanh toán ngay' : 'Xem thông tin'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-10 bg-white border border-dashed border-slate-200 rounded-2xl p-6">
                <Ticket className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-slate-600 font-bold text-xs">Bạn chưa có vé sự kiện nào.</p>
                <button 
                  onClick={() => navigate('/attendee/explore')} 
                  className="text-indigo-600 font-bold text-xs mt-2 hover:underline inline-flex items-center gap-1"
                >
                  <span>Khám phá sự kiện ngay</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column (4 cols): Quick Actions & Utilities */}
        <div className="xl:col-span-4 space-y-6">
          {/* Recommendation Card */}
          <div className="bg-gradient-to-br from-indigo-50/80 via-white to-purple-50/50 p-6 rounded-3xl border border-indigo-100 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-[12px] flex items-center justify-center shrink-0 shadow-sm">
                <TrendingUp className="w-5 h-5" />
              </div>
              <h4 className="text-base font-bold text-slate-900 tracking-tight">
                Gợi ý cho bạn
              </h4>
            </div>
            <p className="text-[13px] text-slate-600 leading-relaxed font-medium">
              Khám phá các hội thảo, workshop và sự kiện công nghệ đang được quan tâm nhiều nhất.
            </p>
            <button
              onClick={() => navigate('/attendee/explore')}
              className="w-full bg-white text-indigo-600 py-2.5 rounded-xl font-bold text-xs shadow-sm border border-indigo-200/80 hover:bg-indigo-50/50 transition-all flex items-center justify-center gap-2"
            >
              <span>Xem sự kiện nổi bật</span>
            </button>
          </div>

          {/* Quick Check-in Card */}
          <div className="bg-slate-900 p-6 rounded-3xl text-white shadow-xl shadow-slate-900/10 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white/10 text-white rounded-[12px] flex items-center justify-center shrink-0 border border-white/10">
                <QrCode className="w-5 h-5" />
              </div>
              <h4 className="text-base font-bold tracking-tight">
                Check-in bằng Mã QR
              </h4>
            </div>
            <p className="text-[13px] text-white/60 leading-relaxed font-medium">
              Xuất trình mã QR tại bàn tiếp tân để vào sự kiện dễ dàng và thuận tiện.
            </p>
            <button
              onClick={() => navigate('/attendee/tickets')}
              className="w-full bg-indigo-600 text-white py-2.5 rounded-xl font-bold text-xs shadow-md shadow-indigo-600/30 hover:bg-indigo-500 transition-all flex items-center justify-center gap-2"
            >
              <span>Mở vé & Mã QR</span>
            </button>
          </div>
        </div>

      </div>

      <ConfirmActionModal
        isOpen={isClearHistoryOpen}
        onClose={() => setIsClearHistoryOpen(false)}
        onConfirm={confirmClearHistory}
        actionType="warning"
        badgeText="Xác nhận xóa"
        title="Xóa lịch sử đã xem"
        message="Bạn có chắc muốn xóa toàn bộ lịch sử các sự kiện đã xem gần đây?"
        description="Danh sách các sự kiện đã xem gần đây sẽ được làm trống trên thiết bị này."
        confirmText="Xóa toàn bộ"
      />
    </div>
  );
};

export default AttendeeDashboardPage;
