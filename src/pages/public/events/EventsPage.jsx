import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { eventService } from '@/services/events/eventService';
import { eventPath } from '@/lib/eventPath';
import LandingNavbar from '@/components/common/LandingNavbar';
import LandingFooter from '@/components/common/LandingFooter';
import { EVENT_IMAGE_PLACEHOLDER } from '@/lib/eventImage';

const categoryMap = {
  MUSIC: { label: 'ÂM NHẠC', icon: 'music_note' },
  TECH: { label: 'CÔNG NGHỆ', icon: 'lan' },
  FOOD: { label: 'ẨM THỰC', icon: 'restaurant' },
  ART: { label: 'NGHỆ THUẬT', icon: 'palette' },
  BUSINESS: { label: 'DOANH NGHIỆP', icon: 'rocket_launch' },
  SPORTS: { label: 'THỂ THAO', icon: 'sports_soccer' },
  EDUCATION: { label: 'GIÁO DỤC', icon: 'school' },
  ENTERTAINMENT: { label: 'GIẢI TRÍ', icon: 'celebration' },
  OTHER: { label: 'KHÁC', icon: 'event' }
};

const discoverTabs = [
  { label: 'Tất cả', category: null },
  { label: 'Âm nhạc', category: 'MUSIC' },
  { label: 'Công nghệ', category: 'TECH' },
  { label: 'Ẩm thực', category: 'FOOD' },
  { label: 'Nghệ thuật', category: 'ART' },
  { label: 'Doanh nghiệp', category: 'BUSINESS' }
];

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
};

const DATE_PRESETS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'today', label: 'Hôm nay' },
  { id: 'week', label: 'Tuần này' },
  { id: 'month', label: 'Tháng này' }
];

const SORT_OPTIONS = [
  { id: 'newest', label: 'Mới nhất' },
  { id: 'soonest', label: 'Sắp diễn ra' },
  { id: 'most_attended', label: 'Nhiều người tham gia' }
];

const INITIAL_FILTERS = {
  search: '',
  datePreset: 'all',
  customStartDate: '',
  customEndDate: '',
  city: '',
  sort: ''
};

const toStartOfDayIso = (date) => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  return d.toISOString();
};

const toEndOfDayIso = (date) => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
  return d.toISOString();
};

const parseLocalDateInput = (value) => {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
};

const computeDateBounds = (datePreset, customStartDate, customEndDate) => {
  const now = new Date();
  if (datePreset === 'today') {
    return {
      startDateFrom: toStartOfDayIso(now),
      startDateTo: toEndOfDayIso(now)
    };
  }
  if (datePreset === 'week') {
    const day = now.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
    const daysUntilSunday = day === 0 ? 0 : 7 - day;
    const endOfWeek = new Date(now);
    endOfWeek.setDate(now.getDate() + daysUntilSunday);
    return {
      startDateFrom: toStartOfDayIso(now),
      startDateTo: toEndOfDayIso(endOfWeek)
    };
  }
  if (datePreset === 'month') {
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return {
      startDateFrom: toStartOfDayIso(now),
      startDateTo: toEndOfDayIso(endOfMonth)
    };
  }
  if (datePreset === 'custom') {
    const fromDate = parseLocalDateInput(customStartDate);
    const toDate = parseLocalDateInput(customEndDate);
    return {
      startDateFrom: fromDate ? toStartOfDayIso(fromDate) : undefined,
      startDateTo: toDate ? toEndOfDayIso(toDate) : undefined
    };
  }
  return { startDateFrom: undefined, startDateTo: undefined };
};

const formatDateLabel = (filters) => {
  if (filters.datePreset === 'custom') {
    if (filters.customStartDate && filters.customEndDate) {
      return `${formatDate(filters.customStartDate)} - ${formatDate(filters.customEndDate)}`;
    }
    if (filters.customStartDate) {
      return `Từ ${formatDate(filters.customStartDate)}`;
    }
    if (filters.customEndDate) {
      return `Đến ${formatDate(filters.customEndDate)}`;
    }
    return 'Ngày';
  }
  const preset = DATE_PRESETS.find((p) => p.id === filters.datePreset);
  return preset && preset.id !== 'all' ? preset.label : 'Ngày';
};

const FilterSection = ({ filters, onUpdateFilters, onResetFilters }) => {
  const [localQuery, setLocalQuery] = useState(filters.search);
  const [cityInput, setCityInput] = useState(filters.city);
  const [cities, setCities] = useState([]);
  const [openMenu, setOpenMenu] = useState(null); // 'date' | 'city' | 'advanced' | null
  const debounceTimerRef = useRef(null);
  const cityDebounceTimerRef = useRef(null);
  const filterContainerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const fetchCities = async () => {
      try {
        const response = await eventService.getPublicEventCities();
        if (!cancelled && Array.isArray(response.data)) {
          setCities(response.data);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Error fetching event cities:', error);
        }
      }
    };
    fetchCities();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (filterContainerRef.current && !filterContainerRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (cityDebounceTimerRef.current) clearTimeout(cityDebounceTimerRef.current);
    };
  }, []);

  const triggerSearchNow = (value) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    onUpdateFilters({ search: value.trim() });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      triggerSearchNow(localQuery);
    }
  };

  const handleChange = (e) => {
    const value = e.target.value;
    setLocalQuery(value);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (value.trim() === '') {
      onUpdateFilters({ search: '' });
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      onUpdateFilters({ search: value.trim() });
    }, 400);
  };

  const handleCityInputChange = (e) => {
    const value = e.target.value;
    setCityInput(value);

    if (cityDebounceTimerRef.current) {
      clearTimeout(cityDebounceTimerRef.current);
    }

    if (value.trim() === '') {
      onUpdateFilters({ city: '' });
      return;
    }

    cityDebounceTimerRef.current = setTimeout(() => {
      onUpdateFilters({ city: value.trim() });
    }, 400);
  };

  const handleCitySelect = (selectedCity) => {
    if (cityDebounceTimerRef.current) {
      clearTimeout(cityDebounceTimerRef.current);
      cityDebounceTimerRef.current = null;
    }
    setCityInput(selectedCity);
    onUpdateFilters({ city: selectedCity });
    setOpenMenu(null);
  };

  const handleCityKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleCitySelect(cityInput.trim());
    }
  };

  const handleResetAll = () => {
    if (cityDebounceTimerRef.current) {
      clearTimeout(cityDebounceTimerRef.current);
      cityDebounceTimerRef.current = null;
    }
    setCityInput('');
    onResetFilters();
  };

  const isDateActive =
    filters.datePreset !== 'all' &&
    (filters.datePreset !== 'custom' || Boolean(filters.customStartDate || filters.customEndDate));
  const isCityActive = Boolean(filters.city);
  const advancedCount = filters.sort ? 1 : 0;
  const hasAnyActiveFilter = isDateActive || isCityActive || advancedCount > 0;

  const filteredCities = cityInput.trim()
    ? cities.filter((c) => c.toLowerCase().includes(cityInput.trim().toLowerCase()))
    : cities;

  const activeSortLabel = SORT_OPTIONS.find((s) => s.id === filters.sort)?.label;

  return (
    <div ref={filterContainerRef} className="max-w-[1400px] mx-auto px-6 mt-8 mb-12">
      <div className="bg-white border border-slate-200/80 rounded-[16px] p-1.5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] flex flex-col md:flex-row md:items-center gap-1.5">
        {/* Search */}
        <div className="flex-1 flex items-center h-11 px-3.5 rounded-[12px] focus-within:bg-slate-50/80 transition-colors">
          <span
            className="material-symbols-outlined text-slate-400 mr-2.5 text-[20px] cursor-pointer hover:text-[#5c46e5] transition-colors"
            onClick={() => triggerSearchNow(localQuery)}
          >
            search
          </span>
          <input
            type="text"
            value={localQuery}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder="Tìm kiếm sự kiện, hội thảo, buổi hòa nhạc..."
            className="bg-transparent border-none outline-none text-slate-800 w-full placeholder:text-slate-400 font-medium text-sm"
          />
          {localQuery && (
            <button
              type="button"
              onClick={() => {
                setLocalQuery('');
                triggerSearchNow('');
              }}
              aria-label="Xóa từ khóa tìm kiếm"
              className="text-slate-400 hover:text-slate-600 ml-2 p-1 rounded-[8px] hover:bg-slate-200/60 flex items-center transition cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          )}
        </div>

        <div className="hidden md:block h-6 w-px bg-slate-200/80 shrink-0" />

        {/* Filter Controls */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
          {/* Date Filter */}
          <div className="relative flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'date' ? null : 'date')}
              className={`w-full sm:w-auto h-11 inline-flex items-center justify-between sm:justify-start gap-2 rounded-[12px] px-3.5 text-sm font-medium transition cursor-pointer ${
                isDateActive || openMenu === 'date'
                  ? 'bg-[#5c46e5]/10 text-[#5c46e5]'
                  : 'text-slate-700 hover:bg-slate-100/80'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <span className={`material-symbols-outlined text-[18px] ${isDateActive || openMenu === 'date' ? 'text-[#5c46e5]' : 'text-slate-400'}`}>
                  calendar_today
                </span>
                <span className="whitespace-nowrap max-w-[150px] truncate">
                  {formatDateLabel(filters)}
                </span>
              </span>
              <span className={`material-symbols-outlined text-[18px] transition-transform duration-200 ${openMenu === 'date' ? 'rotate-180 text-[#5c46e5]' : 'text-slate-400'}`}>
                expand_more
              </span>
            </button>

            {openMenu === 'date' && (
              <div className="absolute left-0 md:right-0 md:left-auto top-full mt-2.5 w-[360px] max-w-[calc(100vw-3rem)] bg-white rounded-[16px] shadow-[0_16px_48px_rgba(15,23,42,0.12)] border border-slate-200/80 overflow-hidden z-40">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-[#5c46e5]">calendar_month</span>
                    <span className="text-[13px] font-bold text-slate-800">Thời gian diễn ra</span>
                  </div>
                  {isDateActive && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateFilters({ datePreset: 'all', customStartDate: '', customEndDate: '' })
                      }
                      className="text-xs font-semibold text-[#5c46e5] hover:text-[#4330c9] cursor-pointer"
                    >
                      Đặt lại
                    </button>
                  )}
                </div>

                <div className="p-4 space-y-4">
                  {/* Segmented Quick Presets */}
                  <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100/90 rounded-[12px]">
                    {DATE_PRESETS.map((preset) => {
                      const active = filters.datePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            onUpdateFilters({
                              datePreset: preset.id,
                              customStartDate: '',
                              customEndDate: ''
                            });
                            setOpenMenu(null);
                          }}
                          className={`py-2 px-1.5 rounded-[9px] text-xs font-semibold text-center transition cursor-pointer ${
                            active
                              ? 'bg-white text-[#5c46e5] shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Date Range */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Khoảng ngày tùy chỉnh
                    </p>
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Từ ngày</label>
                        <input
                          type="date"
                          value={filters.customStartDate}
                          max={filters.customEndDate || undefined}
                          onChange={(e) =>
                            onUpdateFilters({
                              datePreset: e.target.value || filters.customEndDate ? 'custom' : 'all',
                              customStartDate: e.target.value
                            })
                          }
                          className="w-full h-9 px-2.5 text-xs font-medium text-slate-700 bg-slate-50/80 border border-slate-200 rounded-[10px] outline-none focus:border-[#5c46e5] focus:ring-2 focus:ring-[#5c46e5]/10 focus:bg-white transition"
                        />
                      </div>
                      <span className="text-slate-300 mt-5 text-sm select-none">—</span>
                      <div className="flex-1">
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Đến ngày</label>
                        <input
                          type="date"
                          value={filters.customEndDate}
                          min={filters.customStartDate || undefined}
                          onChange={(e) =>
                            onUpdateFilters({
                              datePreset: filters.customStartDate || e.target.value ? 'custom' : 'all',
                              customEndDate: e.target.value
                            })
                          }
                          className="w-full h-9 px-2.5 text-xs font-medium text-slate-700 bg-slate-50/80 border border-slate-200 rounded-[10px] outline-none focus:border-[#5c46e5] focus:ring-2 focus:ring-[#5c46e5]/10 focus:bg-white transition"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end px-4 py-2.5 bg-slate-50/70 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setOpenMenu(null)}
                    className="px-4 py-1.5 rounded-[10px] bg-[#5c46e5] text-white text-xs font-semibold hover:bg-[#4d38da] transition shadow-sm shadow-[#5c46e5]/20 cursor-pointer"
                  >
                    Xong
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="hidden sm:block h-6 w-px bg-slate-200/80 shrink-0" />

          {/* Location Filter */}
          <div className="relative flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'city' ? null : 'city')}
              className={`w-full sm:w-auto h-11 inline-flex items-center justify-between sm:justify-start gap-2 rounded-[12px] px-3.5 text-sm font-medium transition cursor-pointer ${
                isCityActive || openMenu === 'city'
                  ? 'bg-[#5c46e5]/10 text-[#5c46e5]'
                  : 'text-slate-700 hover:bg-slate-100/80'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <span className={`material-symbols-outlined text-[18px] ${isCityActive || openMenu === 'city' ? 'text-[#5c46e5]' : 'text-slate-400'}`}>
                  location_on
                </span>
                <span className="whitespace-nowrap max-w-[140px] truncate">
                  {filters.city || 'Vị trí'}
                </span>
              </span>
              <span className={`material-symbols-outlined text-[18px] transition-transform duration-200 ${openMenu === 'city' ? 'rotate-180 text-[#5c46e5]' : 'text-slate-400'}`}>
                expand_more
              </span>
            </button>

            {openMenu === 'city' && (
              <div className="absolute left-0 md:right-0 md:left-auto top-full mt-2.5 w-80 max-w-[calc(100vw-3rem)] bg-white rounded-[16px] shadow-[0_16px_48px_rgba(15,23,42,0.12)] border border-slate-200/80 overflow-hidden z-40">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-[#5c46e5]">location_on</span>
                    <span className="text-[13px] font-bold text-slate-800">Vị trí tổ chức</span>
                  </div>
                  {isCityActive && (
                    <button
                      type="button"
                      onClick={() => handleCitySelect('')}
                      className="text-xs font-semibold text-[#5c46e5] hover:text-[#4330c9] cursor-pointer"
                    >
                      Xóa lọc
                    </button>
                  )}
                </div>

                <div className="p-3.5">
                  <div className="flex items-center h-9 bg-slate-50/80 border border-slate-200 rounded-[10px] px-3 mb-3 focus-within:border-[#5c46e5] focus-within:ring-2 focus-within:ring-[#5c46e5]/10 focus-within:bg-white transition">
                    <span className="material-symbols-outlined text-slate-400 text-[18px] mr-2">search</span>
                    <input
                      type="text"
                      value={cityInput}
                      onChange={handleCityInputChange}
                      onKeyDown={handleCityKeyDown}
                      placeholder="Nhập thành phố hoặc địa điểm..."
                      className="bg-transparent outline-none text-[13px] font-medium text-slate-700 w-full placeholder:text-slate-400"
                    />
                    {cityInput && (
                      <button
                        type="button"
                        onClick={() => handleCitySelect('')}
                        aria-label="Xóa vị trí"
                        className="text-slate-400 hover:text-slate-600 flex items-center cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">close</span>
                      </button>
                    )}
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-1">
                    <button
                      type="button"
                      onClick={() => handleCitySelect('')}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-[10px] text-[13px] transition cursor-pointer ${
                        !filters.city
                          ? 'bg-[#5c46e5]/10 text-[#5c46e5] font-semibold'
                          : 'text-slate-700 font-medium hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className={`material-symbols-outlined text-[16px] ${!filters.city ? 'text-[#5c46e5]' : 'text-slate-400'}`}>
                          public
                        </span>
                        Tất cả vị trí
                      </span>
                      {!filters.city && <span className="material-symbols-outlined text-[16px]">check</span>}
                    </button>

                    {filteredCities.map((cityName) => {
                      const active = filters.city.toLowerCase() === cityName.toLowerCase();
                      return (
                        <button
                          key={cityName}
                          type="button"
                          onClick={() => handleCitySelect(cityName)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-[10px] text-[13px] transition cursor-pointer ${
                            active
                              ? 'bg-[#5c46e5]/10 text-[#5c46e5] font-semibold'
                              : 'text-slate-700 font-medium hover:bg-slate-50'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className={`material-symbols-outlined text-[16px] shrink-0 ${active ? 'text-[#5c46e5]' : 'text-slate-400'}`}>
                              location_on
                            </span>
                            <span className="truncate">{cityName}</span>
                          </span>
                          {active && <span className="material-symbols-outlined text-[16px] shrink-0">check</span>}
                        </button>
                      );
                    })}

                    {filteredCities.length === 0 && cityInput.trim() && (
                      <button
                        type="button"
                        onClick={() => handleCitySelect(cityInput.trim())}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] text-[13px] font-medium text-[#5c46e5] bg-[#5c46e5]/[0.06] hover:bg-[#5c46e5]/10 transition cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">search</span>
                        <span className="truncate">Tìm theo &ldquo;{cityInput.trim()}&rdquo;</span>
                      </button>
                    )}

                    {filteredCities.length === 0 && !cityInput.trim() && (
                      <p className="text-xs text-slate-400 px-3 py-2">
                        Nhập tên thành phố hoặc địa điểm để lọc nhanh.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Advanced Filter */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'advanced' ? null : 'advanced')}
              aria-label="Bộ lọc nâng cao"
              className={`h-11 inline-flex items-center justify-center gap-2 px-4 rounded-[12px] text-sm font-semibold transition cursor-pointer ${
                advancedCount > 0 || openMenu === 'advanced'
                  ? 'bg-[#5c46e5] text-white shadow-sm shadow-[#5c46e5]/25'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">tune</span>
              <span className="hidden sm:inline">Bộ lọc</span>
              {advancedCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[#5c46e5] text-[11px] font-bold">
                  {advancedCount}
                </span>
              )}
            </button>

            {openMenu === 'advanced' && (
              <div className="absolute right-0 top-full mt-2.5 w-80 max-w-[calc(100vw-3rem)] bg-white rounded-[16px] shadow-[0_16px_48px_rgba(15,23,42,0.12)] border border-slate-200/80 overflow-hidden z-40">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-[#5c46e5]">tune</span>
                    <span className="text-[13px] font-bold text-slate-800">Bộ lọc &amp; Sắp xếp</span>
                  </div>
                  {hasAnyActiveFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        handleResetAll();
                        setOpenMenu(null);
                      }}
                      className="text-xs font-semibold text-[#5c46e5] hover:text-[#4330c9] cursor-pointer"
                    >
                      Đặt lại
                    </button>
                  )}
                </div>

                <div className="p-4">
                  <p className="text-xs font-semibold text-slate-500 mb-2">
                    Sắp xếp theo
                  </p>
                  <div className="space-y-1">
                    {SORT_OPTIONS.map((option) => {
                      const active = filters.sort === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => onUpdateFilters({ sort: active ? '' : option.id })}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[10px] text-[13px] transition cursor-pointer ${
                            active
                              ? 'bg-[#5c46e5]/10 text-[#5c46e5] font-semibold'
                              : 'text-slate-700 font-medium hover:bg-slate-50'
                          }`}
                        >
                          <span>{option.label}</span>
                          {active && <span className="material-symbols-outlined text-[16px]">check</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 px-4 py-3 bg-slate-50/70 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setOpenMenu(null)}
                    className="px-4 py-2 rounded-[10px] bg-[#5c46e5] text-white text-xs font-semibold hover:bg-[#4d38da] transition shadow-sm shadow-[#5c46e5]/20 cursor-pointer"
                  >
                    Xong
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Active filter chips */}
      {hasAnyActiveFilter && (
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {isDateActive && (
            <span className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full bg-[#5c46e5]/[0.07] border border-[#5c46e5]/15 text-[#5c46e5] text-xs font-semibold">
              <span>{formatDateLabel(filters)}</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateFilters({ datePreset: 'all', customStartDate: '', customEndDate: '' })
                }
                aria-label="Xóa lọc ngày"
                className="p-0.5 rounded-full hover:bg-[#5c46e5]/15 text-[#5c46e5]/80 hover:text-[#3e2bb8] flex items-center justify-center transition cursor-pointer"
              >
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </span>
          )}
          {isCityActive && (
            <span className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full bg-[#5c46e5]/[0.07] border border-[#5c46e5]/15 text-[#5c46e5] text-xs font-semibold">
              <span>{filters.city}</span>
              <button
                type="button"
                onClick={() => handleCitySelect('')}
                aria-label="Xóa lọc vị trí"
                className="p-0.5 rounded-full hover:bg-[#5c46e5]/15 text-[#5c46e5]/80 hover:text-[#3e2bb8] flex items-center justify-center transition cursor-pointer"
              >
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </span>
          )}
          {filters.sort && (
            <span className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full bg-[#5c46e5]/[0.07] border border-[#5c46e5]/15 text-[#5c46e5] text-xs font-semibold">
              <span>{activeSortLabel}</span>
              <button
                type="button"
                onClick={() => onUpdateFilters({ sort: '' })}
                aria-label="Xóa sắp xếp"
                className="p-0.5 rounded-full hover:bg-[#5c46e5]/15 text-[#5c46e5]/80 hover:text-[#3e2bb8] flex items-center justify-center transition cursor-pointer"
              >
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={handleResetAll}
            title="Xóa tất cả bộ lọc"
            aria-label="Xóa tất cả bộ lọc"
            className="w-7 h-7 rounded-full border border-slate-200 bg-white text-slate-500 hover:text-[#5c46e5] hover:border-[#5c46e5]/30 hover:bg-[#5c46e5]/[0.05] inline-flex items-center justify-center transition cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
};

const FeaturedEvents = () => {
  const navigate = useNavigate();
  const [featured, setFeatured] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchFeatured = async () => {
      try {
        const response = await eventService.getPublicFeaturedEvents();
        setFeatured(response.data || []);
      } catch (error) {
        console.error('Error fetching featured events:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchFeatured();
  }, []);

  if (loading) {
    return (
      <div className="max-w-[1400px] mx-auto px-6 mb-16 animate-pulse">
        <div className="h-8 bg-slate-200 rounded-lg w-48 mb-8"></div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[480px]">
          <div className="lg:col-span-2 bg-slate-200 rounded-3xl"></div>
          <div className="flex flex-col gap-6">
            <div className="flex-1 bg-slate-200 rounded-3xl"></div>
            <div className="flex-1 bg-slate-200 rounded-3xl"></div>
          </div>
        </div>
      </div>
    );
  }

  if (featured.length === 0) return null;

  const mainEvent = featured[0];
  const sideEvents = featured.slice(1, 3);

  return (
    <div className="max-w-[1400px] mx-auto px-6 mb-16">
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-slate-900 mb-2 font-headline">Sự kiện nổi bật</h2>
        <p className="text-slate-500 font-medium">Những trải nghiệm độc đáo được đề xuất riêng cho bạn.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-auto">
        {/* Big Card */}
        {mainEvent && (
          <div 
            className="lg:col-span-2 group relative rounded-3xl overflow-hidden cursor-pointer h-[400px] lg:h-[480px]"
            onClick={() => navigate(eventPath(mainEvent))}
          >
            <img
              src={eventService.getEventImageUrl(mainEvent) || EVENT_IMAGE_PLACEHOLDER}
              alt={mainEvent.title}
              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent flex flex-col justify-end p-8">
              <span className="bg-[#5c46e5] text-white text-xs font-bold px-3 py-1.5 rounded-full w-fit mb-4 tracking-wide uppercase">
                {categoryMap[mainEvent.category]?.label || 'HỘI THẢO'}
              </span>
              <h3 className="text-3xl md:text-4xl font-bold text-white mb-4 leading-tight">
                {mainEvent.title}
              </h3>
              <div className="flex items-center gap-6 text-slate-200 text-sm font-medium">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">calendar_month</span>
                  {formatDate(mainEvent.startDate)}
                </div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">location_on</span>
                  {mainEvent.isOnline || mainEvent.eventFormat === 'ONLINE'
                    ? 'Trực tuyến (Online)'
                    : (mainEvent.venue || mainEvent.city || 'Đang cập nhật')}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Small Cards Stack */}
        <div className="flex flex-col gap-6 h-[480px] lg:h-[480px]">
          {sideEvents.map((event) => (
            <div 
              key={event.id}
              className="flex-1 group relative rounded-3xl overflow-hidden cursor-pointer"
              onClick={() => navigate(eventPath(event))}
            >
              <img
                src={eventService.getEventImageUrl(event) || EVENT_IMAGE_PLACEHOLDER}
                alt={event.title}
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent flex flex-col justify-end p-6">
                <h3 className="text-xl font-bold text-white mb-2 leading-snug">
                  {event.title}
                </h3>
                <p className="text-slate-300 text-xs font-medium">
                  {formatDate(event.startDate)} • {event.isOnline || event.eventFormat === 'ONLINE' ? 'Trực tuyến (Online)' : (event.venue || event.city || 'Đang cập nhật')}
                </p>
              </div>
            </div>
          ))}
          {sideEvents.length === 0 && !loading && (
            <div className="flex-1 bg-slate-50 border border-dashed border-slate-200 rounded-3xl flex items-center justify-center text-slate-400 text-sm font-medium">
              Không có thêm sự kiện nổi bật
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const DiscoverEvents = ({ filters, page, onPageChange }) => {
  const navigate = useNavigate();
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    let cancelled = false;

    const fetchEvents = async () => {
      try {
        setLoading(true);
        const { startDateFrom, startDateTo } = computeDateBounds(
          filters.datePreset,
          filters.customStartDate,
          filters.customEndDate
        );
        const params = {
          page: page - 1, // Spring Boot is 0-indexed
          size: 6,
          search: filters.search || undefined,
          category: discoverTabs[activeTabIndex].category || undefined,
          city: filters.city || undefined,
          startDateFrom,
          startDateTo,
          sort: filters.sort || undefined
        };
        const response = await eventService.getPublicEvents(params);
        if (!cancelled) {
          setEvents(response.data.content || []);
          setTotalPages(response.data.totalPages || 1);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Error fetching public events:', error);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchEvents();
    return () => {
      cancelled = true;
    };
  }, [
    activeTabIndex,
    page,
    filters.search,
    filters.city,
    filters.datePreset,
    filters.customStartDate,
    filters.customEndDate,
    filters.sort
  ]);

  const handleTabChange = (index) => {
    setActiveTabIndex(index);
    onPageChange(1);
  };

  return (
    <div className="max-w-[1400px] mx-auto px-6 mb-20 relative">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between mb-8 gap-6 pt-10">
        <h2 className="text-3xl font-bold text-slate-900 font-headline whitespace-nowrap">Khám phá mọi sự kiện</h2>
        <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar pb-2 xl:pb-0 w-full xl:w-auto relative pr-12">
          {discoverTabs.map((tab, index) => (
            <button
              key={tab.label}
              onClick={() => handleTabChange(index)}
              className={`px-5 py-2.5 rounded-full text-sm font-semibold whitespace-nowrap transition-all ${activeTabIndex === index
                ? 'bg-slate-900 text-white shadow-md'
                : 'bg-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white rounded-[24px] overflow-hidden border border-slate-100 h-[420px] animate-pulse flex flex-col">
              <div className="h-[220px] bg-slate-200"></div>
              <div className="p-6 flex-1 space-y-4">
                <div className="h-4 bg-slate-200 rounded w-1/4"></div>
                <div className="h-6 bg-slate-200 rounded w-3/4"></div>
                <div className="h-10 bg-slate-200 rounded w-full"></div>
              </div>
            </div>
          ))}
        </div>
      ) : events.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {events.map((event) => {
            const catInfo = categoryMap[event.category] || categoryMap.OTHER;
            return (
              <div 
                key={event.id} 
                className="bg-white rounded-[24px] overflow-hidden shadow-sm border border-slate-100 hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] hover:-translate-y-1 transition-all duration-300 group cursor-pointer flex flex-col h-full"
                onClick={() => navigate(eventPath(event))}
              >
                <div className="relative h-[220px] overflow-hidden">
                  <img
                    src={eventService.getEventImageUrl(event) || EVENT_IMAGE_PLACEHOLDER}
                    alt={event.title}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  {event.isFeatured && (
                    <div className="absolute top-4 right-4 bg-white/90 backdrop-blur-sm text-slate-800 text-xs font-bold px-3 py-1.5 rounded-full shadow-sm">
                      Nổi bật
                    </div>
                  )}
                </div>
                <div className="p-6 flex flex-col flex-1">
                  <div className="flex items-center gap-1.5 text-[#5c46e5] text-xs font-bold uppercase tracking-wider mb-3">
                    <span className="material-symbols-outlined text-[16px]">{catInfo.icon}</span>
                    {catInfo.label}
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 mb-3 group-hover:text-[#5c46e5] transition-colors leading-snug line-clamp-2">
                    {event.title}
                  </h3>
                  <p className="text-slate-500 text-sm mb-6 flex-1 line-clamp-2 leading-relaxed">
                    {event.shortDesc || event.description}
                  </p>
                  <div className="flex items-center justify-between mt-auto pt-4 border-t border-slate-100">
                    <div className="flex items-center gap-2 text-slate-500 text-sm font-medium">
                      <span className="material-symbols-outlined text-[18px]">group</span>
                      {event.currentAttendees || 0} / {event.maxAttendees || '∞'} tham gia
                    </div>
                    <div className="text-sm font-bold text-indigo-600 bg-indigo-50 px-3 py-1 rounded-lg">
                      Xem vé
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-20 border border-dashed border-slate-200 rounded-3xl">
          <span className="material-symbols-outlined text-6xl text-slate-300 mb-4">event_busy</span>
          <h3 className="text-xl font-bold text-slate-700 mb-2">Không có sự kiện</h3>
          <p className="text-slate-500">Hiện chưa có sự kiện nào phù hợp với bộ lọc.</p>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex justify-center mt-12 gap-2">
          <button 
            onClick={() => onPageChange(Math.max(page - 1, 1))}
            disabled={page === 1}
            className="w-10 h-10 rounded-full border border-slate-200 flex items-center justify-center text-slate-400 hover:border-slate-300 hover:text-slate-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            <span className="material-symbols-outlined text-[20px]">chevron_left</span>
          </button>
          
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => onPageChange(p)}
              className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold transition ${
                page === p
                  ? 'bg-[#5c46e5] text-white shadow-md shadow-[#5c46e5]/20'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {p}
            </button>
          ))}

          <button 
            onClick={() => onPageChange(Math.min(page + 1, totalPages))}
            disabled={page === totalPages}
            className="w-10 h-10 rounded-full border border-slate-200 flex items-center justify-center text-slate-600 hover:border-slate-300 hover:text-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            <span className="material-symbols-outlined text-[20px]">chevron_right</span>
          </button>
        </div>
      )}
    </div>
  );
};

const EventsPage = () => {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);

  const handleUpdateFilters = (patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters((prev) => ({ ...INITIAL_FILTERS, search: prev.search }));
    setPage(1);
  };

  return (
    <div className="min-h-screen bg-[#fafafc] font-sans selection:bg-[#5c46e5]/20 flex flex-col">
      <LandingNavbar />
      <main className="pt-24 lg:pt-[100px] flex-1">
        <FilterSection
          filters={filters}
          onUpdateFilters={handleUpdateFilters}
          onResetFilters={handleResetFilters}
        />
        <FeaturedEvents />
        <DiscoverEvents filters={filters} page={page} onPageChange={setPage} />
      </main>
      <LandingFooter />
    </div>
  );
};

export default EventsPage;
