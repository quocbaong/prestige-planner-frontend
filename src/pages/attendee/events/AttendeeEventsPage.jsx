import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Calendar, 
  MapPin, 
  Plus, 
  ArrowRight, 
  QrCode,
  Ticket,
  CheckCircle2,
  Clock,
  AlertCircle,
  Search,
  X,
  Compass,
  ExternalLink
} from 'lucide-react';
import { registrationService } from '@/services/attendee/registrationService';
import { attendeeEventPath, eventPath } from '@/lib/eventPath';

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
    month: '2-digit',
    year: 'numeric'
  });
};

const AttendeeEventsPage = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('upcoming');
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const fetchRegistrations = async () => {
      try {
        setLoading(true);
        const response = await registrationService.getMyRegistrations();
        setRegistrations(response.data || []);
      } catch (err) {
        console.error('Error fetching registered events:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchRegistrations();
  }, []);

  const now = useMemo(() => new Date(), []);

  // Helper check if event has concluded in the past
  const isEventEnded = (reg) => {
    if (reg.eventEndDate) {
      return new Date(reg.eventEndDate).getTime() < now.getTime();
    }
    if (reg.eventStartDate) {
      const start = new Date(reg.eventStartDate);
      const endOfDay = new Date(start);
      endOfDay.setHours(23, 59, 59, 999);
      return endOfDay.getTime() < now.getTime();
    }
    return new Date(reg.createdAt).getTime() < now.getTime();
  };

  // Sắp diễn ra: Vé hợp lệ (CONFIRMED / PENDING) và sự kiện chưa kết thúc
  const upcomingEvents = useMemo(() => {
    return registrations
      .filter((reg) => {
        const isCancelled = reg.status === 'CANCELLED' || reg.status === 'REFUNDED';
        if (isCancelled) return false;
        return !isEventEnded(reg);
      })
      .sort((a, b) => {
        const dateA = a.eventStartDate ? new Date(a.eventStartDate).getTime() : 0;
        const dateB = b.eventStartDate ? new Date(b.eventStartDate).getTime() : 0;
        return dateA - dateB;
      });
  }, [registrations, now]);

  // Đã tham gia: Vé hợp lệ đã xác nhận và sự kiện đã kết thúc trong quá khứ
  const joinedEvents = useMemo(() => {
    return registrations
      .filter((reg) => {
        const isCancelled = reg.status === 'CANCELLED' || reg.status === 'REFUNDED';
        if (isCancelled) return false;
        return isEventEnded(reg) && reg.status === 'CONFIRMED';
      })
      .sort((a, b) => {
        const dateA = a.eventStartDate ? new Date(a.eventStartDate).getTime() : 0;
        const dateB = b.eventStartDate ? new Date(b.eventStartDate).getTime() : 0;
        return dateB - dateA;
      });
  }, [registrations, now]);

  // Đã hủy: Các lượt đăng ký / vé đã bị hủy hoặc hoàn tiền
  const cancelledEvents = useMemo(() => {
    return registrations
      .filter((reg) => reg.status === 'CANCELLED' || reg.status === 'REFUNDED')
      .sort((a, b) => {
        const dateA = a.cancelledAt ? new Date(a.cancelledAt).getTime() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
        const dateB = b.cancelledAt ? new Date(b.cancelledAt).getTime() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
        return dateB - dateA;
      });
  }, [registrations]);

  const currentList = useMemo(() => {
    if (activeTab === 'upcoming') return upcomingEvents;
    if (activeTab === 'joined') return joinedEvents;
    if (activeTab === 'cancelled') return cancelledEvents;
    return upcomingEvents;
  }, [activeTab, upcomingEvents, joinedEvents, cancelledEvents]);

  const displayedEvents = useMemo(() => {
    if (!searchQuery.trim()) return currentList;
    const q = searchQuery.toLowerCase().trim();
    return currentList.filter(reg => 
      reg.eventTitle?.toLowerCase().includes(q) ||
      reg.eventVenue?.toLowerCase().includes(q) ||
      reg.eventCategory?.toLowerCase().includes(q)
    );
  }, [currentList, searchQuery]);

  const getStatusConfig = (status) => {
    switch (status) {
      case 'CONFIRMED':
        return {
          label: 'Đã xác nhận',
          icon: CheckCircle2,
          badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
          dotBg: 'bg-emerald-500'
        };
      case 'PENDING':
        return {
          label: 'Chờ thanh toán',
          icon: Clock,
          badgeBg: 'bg-amber-50 text-amber-700 border-amber-300',
          dotBg: 'bg-amber-500'
        };
      case 'CANCELLED':
        return {
          label: 'Đã hủy',
          icon: AlertCircle,
          badgeBg: 'bg-rose-50 text-rose-700 border-rose-200',
          dotBg: 'bg-rose-500'
        };
      case 'REFUNDED':
        return {
          label: 'Đã hoàn tiền',
          icon: AlertCircle,
          badgeBg: 'bg-slate-50 text-slate-700 border-slate-200',
          dotBg: 'bg-slate-400'
        };
      default:
        return {
          label: status || 'Chờ xử lý',
          icon: Clock,
          badgeBg: 'bg-slate-50 text-slate-700 border-slate-200',
          dotBg: 'bg-slate-500'
        };
    }
  };

  return (
    <div className="p-6 lg:p-10 space-y-8 animate-in fade-in duration-500 bg-[#fbfcff] min-h-screen pb-20">
      
      {/* 1. Header Section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-6 border-b border-slate-200/80">
        <div>
          <h1 className="text-2xl lg:text-3xl font-black text-slate-900 tracking-tight">
            Sự kiện của tôi
          </h1>
          <p className="text-xs lg:text-sm font-medium text-slate-500 mt-1">
            Theo dõi vé tham dự và quản lý các sự kiện bạn đã đăng ký.
          </p>
        </div>
        
        <button 
          onClick={() => navigate('/attendee/explore')}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white px-5 py-2.5 rounded-xl font-bold text-xs shadow-sm shadow-indigo-100 hover:shadow-md transition-all whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Khám phá sự kiện</span>
        </button>
      </div>

      {/* 2. Filter & Tabs Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        {/* Tabs Switcher */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/60 w-fit">
          <button 
            type="button"
            onClick={() => setActiveTab('upcoming')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
              activeTab === 'upcoming' 
                ? 'bg-white text-indigo-700 shadow-sm' 
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Sắp diễn ra</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              activeTab === 'upcoming' ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-200 text-slate-600'
            }`}>
              {upcomingEvents.length}
            </span>
          </button>
          
          <button 
            type="button"
            onClick={() => setActiveTab('joined')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
              activeTab === 'joined' 
                ? 'bg-white text-indigo-700 shadow-sm' 
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Đã tham gia</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              activeTab === 'joined' ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-200 text-slate-600'
            }`}>
              {joinedEvents.length}
            </span>
          </button>

          <button 
            type="button"
            onClick={() => setActiveTab('cancelled')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
              activeTab === 'cancelled' 
                ? 'bg-white text-rose-700 shadow-sm' 
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Đã hủy</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              activeTab === 'cancelled' ? 'bg-rose-50 text-rose-600' : 'bg-slate-200 text-slate-600'
            }`}>
              {cancelledEvents.length}
            </span>
          </button>
        </div>

        {/* Quick Search */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên sự kiện, địa điểm..."
            className="w-full bg-white border border-slate-200 rounded-lg pl-9 pr-8 py-2 text-xs font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all shadow-sm"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 3. Events Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white rounded-2xl border border-slate-200 h-[380px] animate-pulse flex flex-col overflow-hidden">
              <div className="h-[190px] bg-slate-100"></div>
              <div className="p-5 flex-1 space-y-3">
                <div className="h-5 bg-slate-100 rounded-md w-3/4"></div>
                <div className="h-4 bg-slate-100 rounded-md w-1/2"></div>
                <div className="h-9 bg-slate-100 rounded-xl w-full mt-6"></div>
              </div>
            </div>
          ))}
        </div>
      ) : displayedEvents.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayedEvents.map((reg) => {
            const catInfo = categoryMap[reg.eventCategory] || categoryMap.OTHER;
            const statusConfig = getStatusConfig(reg.status);
            const StatusIcon = statusConfig.icon;
            const ticketCount = reg.tickets?.length || 1;

            return (
              <div 
                key={reg.id} 
                className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col group"
              >
                {/* Banner with Badges */}
                <div className="relative h-[190px] overflow-hidden bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 flex items-center justify-center text-slate-400">
                  <span className="material-symbols-outlined text-4xl text-indigo-300/40">event</span>
                  {reg.eventBannerUrl && (
                    <img 
                      src={reg.eventBannerUrl} 
                      alt={reg.eventTitle || 'Sự kiện'} 
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 z-0" 
                    />
                  )}

                  {/* Top-left: Category Badge */}
                  <div className="absolute top-3 left-3 bg-white/95 backdrop-blur-md border border-slate-200/80 text-slate-800 px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wide shadow-sm flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[13px] text-indigo-600">{catInfo.icon}</span>
                    <span>{catInfo.label}</span>
                  </div>

                  {/* Top-right: Prominent Status Badge */}
                  <div className={`absolute top-3 right-3 px-3 py-1 rounded-lg text-[10px] font-black tracking-wider uppercase shadow-sm border flex items-center gap-1.5 backdrop-blur-md ${statusConfig.badgeBg}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dotBg}`}></span>
                    <StatusIcon className="w-3.5 h-3.5" />
                    <span>{statusConfig.label}</span>
                  </div>
                </div>
                
                {/* Card Content */}
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    {/* Event Title */}
                    <h3 
                      onClick={() => navigate(attendeeEventPath({ id: reg.eventId, slug: reg.eventSlug }))}
                      className="text-base font-bold text-slate-900 leading-snug line-clamp-2 cursor-pointer hover:text-indigo-600 transition-colors mb-3"
                      title={reg.eventTitle}
                    >
                      {reg.eventTitle}
                    </h3>

                    {/* Event Details */}
                    <div className="space-y-2 mb-4 text-xs text-slate-600">
                      <div className="flex items-center gap-2 font-medium">
                        <Calendar className="w-4 h-4 text-indigo-600 shrink-0" /> 
                        <span>{formatDate(reg.eventStartDate) || 'Đang cập nhật ngày'}</span>
                      </div>
                      <div className="flex items-center gap-2 font-medium">
                        <MapPin className="w-4 h-4 text-slate-400 shrink-0" /> 
                        <span className="line-clamp-1">{reg.eventVenue || 'Địa điểm trực tuyến / Đang cập nhật'}</span>
                      </div>
                      <div className="flex items-center gap-2 font-medium text-slate-500">
                        <Ticket className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span>{ticketCount} vé đã đặt</span>
                      </div>
                    </div>
                  </div>

                  {/* Card Action Section (Prominent CTA) */}
                  <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
                    {reg.status === 'CONFIRMED' ? (
                      <button
                        onClick={() => navigate('/attendee/tickets', { state: { selectedRegId: reg.id } })}
                        className="w-full bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white font-bold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-sm shadow-indigo-100 transition-all hover:shadow-md"
                      >
                        <QrCode className="w-4 h-4" />
                        <span>Xem vé & Mã QR</span>
                      </button>
                    ) : reg.status === 'PENDING' ? (
                      <button
                        onClick={() => navigate(eventPath({ id: reg.eventId, slug: reg.eventSlug }), {
                          state: { pendingRegistrationId: reg.id }
                        })}
                        className="w-full bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white font-bold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-sm shadow-amber-100 transition-all hover:shadow-md"
                      >
                        <span>Thanh toán ngay</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        onClick={() => navigate('/attendee/tickets', { state: { selectedRegId: reg.id } })}
                        className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <span>Xem chi tiết vé</span>
                      </button>
                    )}

                    <button
                      onClick={() => navigate(attendeeEventPath({ id: reg.eventId, slug: reg.eventSlug }))}
                      className="text-[11px] font-semibold text-slate-400 hover:text-indigo-600 transition-colors flex items-center justify-center gap-1 py-0.5 cursor-pointer"
                    >
                      <span>Trang thông tin sự kiện</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-16 bg-white border border-dashed border-slate-200 rounded-2xl p-8">
          <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <Ticket className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-800 mb-1">
            {searchQuery ? 'Không tìm thấy sự kiện phù hợp' : 'Chưa có sự kiện nào trong mục này'}
          </h3>
          <p className="text-slate-500 text-xs max-w-md mx-auto mb-5">
            {searchQuery 
              ? 'Thử thay đổi từ khóa tìm kiếm hoặc xóa bộ lọc để xem toàn bộ danh sách.' 
              : activeTab === 'upcoming' 
                ? 'Bạn chưa đăng ký sự kiện nào sắp tới. Hãy khám phá và mua vé tham gia ngay!' 
                : activeTab === 'joined'
                  ? 'Bạn chưa có lịch sử tham gia sự kiện nào đã kết thúc.'
                  : 'Bạn chưa có sự kiện nào bị hủy.'}
          </p>
          {searchQuery ? (
            <button
              onClick={() => setSearchQuery('')}
              className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
            >
              Xóa tìm kiếm
            </button>
          ) : (
            <button
              onClick={() => navigate('/attendee/explore')}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-sm transition-all cursor-pointer"
            >
              Khám phá sự kiện ngay
            </button>
          )}
        </div>
      )}

      {/* 4. Bottom Support Widgets */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
        {/* Explore Card */}
        <div 
          onClick={() => navigate('/attendee/explore')}
          className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all cursor-pointer flex items-center gap-4"
        >
          <div className="w-11 h-11 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
            <Compass className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-bold text-slate-900">Khám phá sự kiện mới</h4>
            <p className="text-xs text-slate-500 mt-0.5">Tìm kiếm hội thảo, workshop và sự kiện giải trí hấp dẫn.</p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600" />
        </div>

        {/* Fast QR Check-in */}
        <div 
          onClick={() => navigate('/attendee/tickets')}
          className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all cursor-pointer flex items-center gap-4"
        >
          <div className="w-11 h-11 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shrink-0">
            <QrCode className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-bold text-slate-900">Mã vé & QR Check-in</h4>
            <p className="text-xs text-slate-500 mt-0.5">Xuất trình mã QR tại bàn tiếp tân để vào sự kiện nhanh chóng.</p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600" />
        </div>
      </div>

      <footer className="pt-8 flex justify-center text-slate-400 font-bold text-[11px] opacity-60">
        <p>© 2026 Prestige Planner. Nền tảng quản lý sự kiện thông minh.</p>
      </footer>
    </div>
  );
};

export default AttendeeEventsPage;
