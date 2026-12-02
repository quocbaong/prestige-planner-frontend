import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  MapPin,
  Search,
  Heart,
  Ticket,
  Users,
  ArrowRight,
  X,
  Sparkles,
  RotateCcw
} from 'lucide-react';
import { eventService } from '@/services/events/eventService';
import { attendeeEventPath } from '@/lib/eventPath';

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

const categories = [
  { label: 'Tất cả', value: null, icon: 'apps' },
  { label: 'Công nghệ', value: 'TECH', icon: 'lan' },
  { label: 'Âm nhạc', value: 'MUSIC', icon: 'music_note' },
  { label: 'Doanh nghiệp', value: 'BUSINESS', icon: 'rocket_launch' },
  { label: 'Ẩm thực', value: 'FOOD', icon: 'restaurant' },
  { label: 'Nghệ thuật', value: 'ART', icon: 'palette' },
  { label: 'Thể thao', value: 'SPORTS', icon: 'sports_soccer' },
  { label: 'Giáo dục', value: 'EDUCATION', icon: 'school' },
  { label: 'Giải trí', value: 'ENTERTAINMENT', icon: 'celebration' }
];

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

const getEventPriceLabel = (event) => {
  if (!event) return 'Miễn phí';

  let minPrice = event.minPrice !== undefined && event.minPrice !== null ? Number(event.minPrice) : null;
  let maxPrice = event.maxPrice !== undefined && event.maxPrice !== null ? Number(event.maxPrice) : null;

  if (Array.isArray(event.ticketTypes) && event.ticketTypes.length > 0) {
    const prices = event.ticketTypes.map(t => Number(t.price) || 0);
    minPrice = Math.min(...prices);
    maxPrice = Math.max(...prices);
  } else if (event.price !== undefined && event.price !== null) {
    minPrice = Number(event.price) || 0;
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

const AttendeeExplorePage = () => {
  const navigate = useNavigate();
  const [featuredEvents, setFeaturedEvents] = useState([]);
  const [events, setEvents] = useState([]);
  const [loadingFeatured, setLoadingFeatured] = useState(true);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [favorites, setFavorites] = useState([]);

  // Search & Filter state
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('Tất cả');
  const [selectedCity, setSelectedCity] = useState('');

  // Load favorites from localStorage
  useEffect(() => {
    const loadFavorites = () => {
      try {
        const favs = JSON.parse(localStorage.getItem('favorites') || '[]');
        setFavorites(favs);
      } catch (err) {
        console.error('Error loading favorites:', err);
      }
    };
    loadFavorites();
    window.addEventListener('storage', loadFavorites);
    return () => window.removeEventListener('storage', loadFavorites);
  }, []);

  const toggleFavorite = (event, e) => {
    e.stopPropagation();
    const isFav = favorites.some(f => f.id === event.id);
    let updated;
    if (isFav) {
      updated = favorites.filter(f => f.id !== event.id);
    } else {
      updated = [...favorites, {
        id: event.id,
        title: event.title,
        slug: event.slug,
        shortDesc: event.shortDesc || event.description,
        description: event.description,
        startDate: event.startDate,
        venue: event.venue,
        city: event.city,
        category: event.category,
        bannerUrl: event.bannerUrl,
        thumbnailUrl: event.thumbnailUrl
      }];
    }
    setFavorites(updated);
    localStorage.setItem('favorites', JSON.stringify(updated));
    window.dispatchEvent(new Event('storage'));
  };

  // Fetch Featured Events
  useEffect(() => {
    const fetchFeatured = async () => {
      try {
        setLoadingFeatured(true);
        const res = await eventService.getPublicFeaturedEvents();
        const rawList = Array.isArray(res?.data) ? res.data : (res?.data?.content || []);
        if (rawList.length > 0) {
          setFeaturedEvents(rawList);
        } else {
          const fallbackRes = await eventService.getPublicEvents({ status: 'PUBLISHED', page: 0, size: 6 });
          const fallbackList = Array.isArray(fallbackRes?.data) ? fallbackRes.data : (fallbackRes?.data?.content || []);
          setFeaturedEvents(fallbackList);
        }
      } catch (err) {
        console.error('Error fetching featured events:', err);
        try {
          const fallbackRes = await eventService.getPublicEvents({ status: 'PUBLISHED', page: 0, size: 6 });
          const fallbackList = Array.isArray(fallbackRes?.data) ? fallbackRes.data : (fallbackRes?.data?.content || []);
          setFeaturedEvents(fallbackList);
        } catch (e) {
          console.error('Error fetching fallback events:', e);
        }
      } finally {
        setLoadingFeatured(false);
      }
    };
    fetchFeatured();
  }, []);

  // Fetch Discover Events with debounce
  useEffect(() => {
    const fetchEvents = async () => {
      try {
        setLoadingEvents(true);
        const catObj = categories.find(c => c.label === activeCategory);
        const categoryValue = catObj ? catObj.value : null;

        const params = {
          status: 'PUBLISHED',
          sort: 'createdAt,desc'
        };

        if (search.trim()) params.search = search.trim();
        if (categoryValue) params.category = categoryValue;
        if (selectedCity) params.city = selectedCity;

        const res = await eventService.getPublicEvents(params);
        setEvents(res.data?.content || []);
      } catch (err) {
        console.error('Error fetching events:', err);
      } finally {
        setLoadingEvents(false);
      }
    };

    const delayDebounce = setTimeout(() => {
      fetchEvents();
    }, 250);

    return () => clearTimeout(delayDebounce);
  }, [search, activeCategory, selectedCity]);

  const hasActiveFilters = useMemo(() => {
    return Boolean(search || selectedCity || activeCategory !== 'Tất cả');
  }, [search, selectedCity, activeCategory]);

  const handleNavigateEvent = (ev) => {
    if (ev) {
      eventService.recordRecentlyViewed(ev);
      navigate(attendeeEventPath(ev));
    }
  };

  const clearAllFilters = () => {
    setSearch('');
    setSelectedCity('');
    setActiveCategory('Tất cả');
  };

  return (
    <div className="p-6 lg:p-10 space-y-10 animate-in fade-in duration-500 bg-[#fbfcff] min-h-screen pb-24">
      
      {/* 1. Header & Search / Filters Toolbar */}
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl lg:text-3xl font-black text-slate-900 tracking-tight">
            Khám phá sự kiện
          </h1>
          <p className="text-xs lg:text-sm font-medium text-slate-500 mt-1">
            Tìm kiếm và tham gia các sự kiện, hội thảo và chương trình hấp dẫn nhất.
          </p>
        </div>

        {/* Unified Search & Filter Bar */}
        <div className="bg-white p-2.5 lg:p-3 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          {/* Keyword Search */}
          <div className="flex-1 flex items-center px-3 py-2 bg-slate-50/70 rounded-lg border border-slate-200/50">
            <Search className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm theo tên sự kiện, chủ đề..."
              className="bg-transparent border-none outline-none text-slate-800 text-xs lg:text-sm font-medium w-full placeholder:text-slate-400"
            />
            {search && (
              <button 
                onClick={() => setSearch('')} 
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* City Selector */}
          <div className="flex items-center px-3 py-2 bg-slate-50/70 rounded-lg border border-slate-200/50 min-w-[180px]">
            <MapPin className="w-4 h-4 text-indigo-500 mr-2 shrink-0" />
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="bg-transparent border-none outline-none text-slate-700 text-xs lg:text-sm font-medium w-full cursor-pointer"
            >
              <option value="">Tất cả địa điểm</option>
              <option value="Hà Nội">Hà Nội</option>
              <option value="Hồ Chí Minh">Hồ Chí Minh</option>
              <option value="Đà Nẵng">Đà Nẵng</option>
              <option value="Cần Thơ">Cần Thơ</option>
              <option value="Hải Phòng">Hải Phòng</option>
            </select>
          </div>

          {/* Reset Filters */}
          {hasActiveFilters && (
            <button
              onClick={clearAllFilters}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-all whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Xóa bộ lọc</span>
            </button>
          )}
        </div>

        {/* Category Pills Bar (Tối giản hóa bộ lọc danh mục) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
          {categories.map((cat) => {
            const isActive = activeCategory === cat.label;
            return (
              <button
                key={cat.label}
                onClick={() => setActiveCategory(cat.label)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-100'
                    : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200/70'
                }`}
              >
                <span className={`material-symbols-outlined text-[15px] ${isActive ? 'text-white' : 'text-slate-400'}`}>
                  {cat.icon}
                </span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Featured Events Section (Show when no heavy search filter) */}
      {!hasActiveFilters && featuredEvents.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <h2 className="text-lg lg:text-xl font-black text-slate-900 tracking-tight">
              Sự kiện nổi bật
            </h2>
          </div>

          {loadingFeatured ? (
            <div className="h-[320px] bg-slate-100 rounded-2xl animate-pulse"></div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Highlight Primary Event */}
              {featuredEvents[0] && (
                <div
                  onClick={() => navigate(attendeeEventPath(featuredEvents[0]))}
                  className="lg:col-span-2 group relative rounded-2xl overflow-hidden cursor-pointer h-[320px] shadow-sm hover:shadow-md transition-all duration-300"
                >
                  {/* Favorite Button */}
                  <button
                    onClick={(e) => toggleFavorite(featuredEvents[0], e)}
                    className="absolute top-4 right-4 z-10 w-9 h-9 bg-white/90 backdrop-blur-md rounded-xl flex items-center justify-center text-rose-500 shadow-sm border border-slate-200/50 hover:bg-white active:scale-90 transition-all"
                    title={favorites.some(f => f.id === featuredEvents[0].id) ? "Bỏ yêu thích" : "Yêu thích"}
                  >
                    <Heart className={`w-4 h-4 ${favorites.some(f => f.id === featuredEvents[0].id) ? 'fill-current' : 'text-slate-400'}`} />
                  </button>

                  {eventService.getEventImageUrl(featuredEvents[0]) ? (
                    <img 
                      src={eventService.getEventImageUrl(featuredEvents[0])} 
                      alt={featuredEvents[0].title} 
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                    />
                  ) : (
                    <div className="w-full h-full bg-slate-900 flex items-center justify-center text-slate-400">
                      <span className="material-symbols-outlined text-5xl">event</span>
                    </div>
                  )}

                  {/* Gradient Overlay & Content */}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent flex flex-col justify-end p-6 lg:p-8">
                    <span className="bg-indigo-600 text-white text-[10px] font-black px-3 py-1 rounded-lg w-fit mb-3 uppercase tracking-wider">
                      {categoryMap[featuredEvents[0].category]?.label || 'Sự kiện'}
                    </span>
                    <h3 className="text-xl lg:text-2xl font-black text-white mb-3 leading-snug line-clamp-2">
                      {featuredEvents[0].title}
                    </h3>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-4 text-white/80 text-xs font-semibold">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-indigo-400" />
                          <span>{formatDate(featuredEvents[0].startDate)}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-indigo-400" />
                          <span>{featuredEvents[0].isOnline || featuredEvents[0].eventFormat === 'ONLINE' ? 'Trực tuyến (Online)' : (featuredEvents[0].venue || featuredEvents[0].city || 'Đang cập nhật')}</span>
                        </div>
                      </div>

                      {/* Prominent Buy Ticket Button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(attendeeEventPath(featuredEvents[0]));
                        }}
                        className="bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-md flex items-center gap-2 transition-all"
                      >
                        <Ticket className="w-4 h-4" />
                        <span>Mua vé ngay</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Side Cards (if available) */}
              <div className="flex flex-col gap-4">
                {featuredEvents.slice(1, 3).map((c) => (
                  <div
                    key={c.id}
                    onClick={() => navigate(attendeeEventPath(c))}
                    className="group relative rounded-2xl overflow-hidden cursor-pointer h-[148px] shadow-sm hover:shadow-md transition-all duration-300"
                  >
                    <button
                      onClick={(e) => toggleFavorite(c, e)}
                      className="absolute top-3 right-3 z-10 w-8 h-8 bg-white/90 backdrop-blur-md rounded-lg flex items-center justify-center text-rose-500 shadow-sm border border-slate-200/50 hover:bg-white active:scale-90 transition-all"
                      title={favorites.some(f => f.id === c.id) ? "Bỏ yêu thích" : "Yêu thích"}
                    >
                      <Heart className={`w-3.5 h-3.5 ${favorites.some(f => f.id === c.id) ? 'fill-current' : 'text-slate-400'}`} />
                    </button>

                    {eventService.getEventImageUrl(c) ? (
                      <img 
                        src={eventService.getEventImageUrl(c)} 
                        alt={c.title} 
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                      />
                    ) : (
                      <div className="w-full h-full bg-slate-900 flex items-center justify-center text-slate-400">
                        <span className="material-symbols-outlined text-3xl">event</span>
                      </div>
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent flex flex-col justify-end p-4">
                      <h4 className="text-sm font-bold text-white mb-1 line-clamp-1 leading-snug">
                        {c.title}
                      </h4>
                      <div className="flex items-center justify-between text-white/70 text-[11px] font-medium">
                        <span>{formatDate(c.startDate)}</span>
                        <span className="text-indigo-400 font-bold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          Đặt vé <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Discover Events List */}
      <div className="space-y-6">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div>
            <h2 className="text-lg lg:text-xl font-black text-slate-900 tracking-tight">
              {activeCategory === 'Tất cả' ? 'Tất cả sự kiện' : `Sự kiện ${activeCategory}`}
            </h2>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Tìm thấy {events.length} sự kiện phù hợp
            </p>
          </div>
        </div>

        {loadingEvents ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-200 h-[360px] animate-pulse flex flex-col overflow-hidden">
                <div className="h-[180px] bg-slate-100"></div>
                <div className="p-5 flex-1 space-y-3">
                  <div className="h-4 bg-slate-100 rounded w-1/3"></div>
                  <div className="h-5 bg-slate-100 rounded w-3/4"></div>
                  <div className="h-4 bg-slate-100 rounded w-1/2"></div>
                  <div className="h-9 bg-slate-100 rounded-xl w-full mt-4"></div>
                </div>
              </div>
            ))}
          </div>
        ) : events.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((event) => {
              const catInfo = categoryMap[event.category] || categoryMap.OTHER;
              const isFav = favorites.some(f => f.id === event.id);
              const priceLabel = getEventPriceLabel(event);

              return (
                <div
                  key={event.id}
                  onClick={() => navigate(attendeeEventPath(event))}
                  className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-300 flex flex-col group cursor-pointer"
                >
                  {/* Banner */}
                  <div className="relative h-[180px] overflow-hidden bg-slate-100">
                    {/* Favorite Heart Button */}
                    <button
                      onClick={(e) => toggleFavorite(event, e)}
                      className="absolute top-3 right-3 z-10 w-8 h-8 bg-white/95 backdrop-blur-md rounded-lg flex items-center justify-center text-rose-500 shadow-sm border border-slate-200/50 hover:bg-white active:scale-90 transition-all"
                      title={isFav ? "Bỏ yêu thích" : "Yêu thích"}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : 'text-slate-400'}`} />
                    </button>

                    {/* Category Tag */}
                    <div className="absolute top-3 left-3 z-10 bg-white/95 backdrop-blur-md border border-slate-200/70 text-slate-800 text-[10px] font-bold px-2.5 py-1 rounded-lg shadow-sm flex items-center gap-1">
                      <span className="material-symbols-outlined text-[13px] text-indigo-600">{catInfo.icon}</span>
                      <span>{catInfo.label}</span>
                    </div>

                    {eventService.getEventImageUrl(event) ? (
                      <img 
                        src={eventService.getEventImageUrl(event)} 
                        alt={event.title} 
                        onError={(e) => { e.target.style.display = 'none'; }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                      />
                    ) : (
                      <div className="w-full h-full bg-slate-900 flex items-center justify-center text-slate-400">
                        <span className="material-symbols-outlined text-4xl">event</span>
                      </div>
                    )}
                  </div>

                  {/* Body Content */}
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      {/* Title */}
                      <h3 
                        className="text-base font-bold text-slate-900 mb-2 line-clamp-2 leading-snug group-hover:text-indigo-600 transition-colors"
                        title={event.title}
                      >
                        {event.title}
                      </h3>

                      {/* Short Description */}
                      <p className="text-slate-500 text-xs font-normal line-clamp-2 mb-4 leading-relaxed">
                        {event.shortDesc || event.description || 'Chưa có thông tin mô tả chi tiết cho sự kiện này.'}
                      </p>

                      {/* Event Metadata */}
                      <div className="space-y-1.5 text-xs text-slate-600 mb-4">
                        <div className="flex items-center gap-2 font-medium">
                          <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span>{formatDate(event.startDate) || 'Đang cập nhật'}</span>
                        </div>
                        <div className="flex items-center gap-2 font-medium">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="line-clamp-1">{event.venue || event.city || 'Địa điểm trực tuyến'}</span>
                        </div>
                        <div className="flex items-center gap-2 font-medium text-slate-500">
                          <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{event.currentAttendees || 0} người tham gia</span>
                        </div>
                      </div>
                    </div>

                    {/* Card Footer: Price & Prominent Buy Button */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase block leading-none mb-1">
                          Giá vé
                        </span>
                        <span className={`text-xs lg:text-sm font-black ${
                          priceLabel === 'Miễn phí' ? 'text-emerald-600' : 'text-slate-900'
                        }`}>
                          {priceLabel}
                        </span>
                      </div>

                      {/* Prominent Buy Ticket CTA */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(attendeeEventPath(event));
                        }}
                        className="bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold text-xs py-2 px-4 rounded-xl shadow-sm shadow-indigo-100 flex items-center gap-1.5 transition-all hover:shadow-md hover:shadow-indigo-200"
                      >
                        <Ticket className="w-3.5 h-3.5" />
                        <span>Mua vé</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-16 bg-white border border-dashed border-slate-200 rounded-2xl p-8">
            <div className="w-12 h-12 bg-slate-50 text-slate-400 rounded-xl flex items-center justify-center mx-auto mb-3">
              <Search className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800 mb-1">
              Không tìm thấy sự kiện nào
            </h3>
            <p className="text-slate-500 text-xs max-w-sm mx-auto mb-4">
              Không có sự kiện nào phù hợp với bộ lọc hiện tại của bạn. Thử tìm kiếm với từ khóa khác hoặc đặt lại bộ lọc.
            </p>
            {hasActiveFilters && (
              <button
                onClick={clearAllFilters}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition-all shadow-sm"
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AttendeeExplorePage;
