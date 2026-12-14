import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  User,
  Settings,
  LogOut,
  LayoutDashboard,
  ChevronDown,
  ChevronRight,
  Check
} from 'lucide-react';
import logo from '@/assets/logo.png';
import { useAuth } from '@/stores/useAuth';
import UserProfileModal from '../modals/UserProfileModal';

const LandingNavbar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('hero');
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const getInitials = (name) => {
    if (!name) return 'U';
    const parts = name.trim().split(' ').filter(Boolean);
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  };

  const getRoleLabel = (role) => {
    switch (role) {
      case 'ADMIN':
        return 'Quản trị viên';
      case 'ORGANIZER':
        return 'Ban tổ chức';
      case 'VENDOR':
        return 'Đối tác dịch vụ';
      case 'ATTENDEE':
      default:
        return 'Khách tham gia';
    }
  };

  const getDashboardPath = (role) => {
    switch (role) {
      case 'ADMIN':
        return '/admin/dashboard';
      case 'ORGANIZER':
        return '/organizer/dashboard';
      case 'VENDOR':
        return '/vendor/dashboard';
      case 'ATTENDEE':
      default:
        return '/attendee/dashboard';
    }
  };

  const getSettingsPath = (role) => {
    switch (role) {
      case 'ADMIN':
        return '/admin/settings';
      case 'ORGANIZER':
        return '/organizer/settings';
      case 'VENDOR':
        return '/vendor/settings';
      case 'ATTENDEE':
      default:
        return '/attendee/settings';
    }
  };

  const handleLogout = async () => {
    setIsProfileMenuOpen(false);
    await logout();
    navigate('/login');
  };

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Intersection Observer for sections
  useEffect(() => {
    if (location.pathname !== '/') return;

    const observerOptions = {
      root: null,
      rootMargin: '-80px 0px -40% 0px',
      threshold: 0
    };

    const handleIntersect = (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          setActiveSection(entry.target.id);
        }
      });
    };

    const observer = new IntersectionObserver(handleIntersect, observerOptions);
    const sectionIds = ['hero', 'solutions', 'features', 'events', 'workflow'];

    sectionIds.forEach((id) => {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    });

    return () => observer.disconnect();
  }, [location.pathname]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setActiveSection('hero');
  };

  const scrollToId = (id) => {
    if (location.pathname !== '/') {
      navigate('/', { state: { scrollTo: id } });
      return;
    }
    const element = document.getElementById(id);
    if (element) {
      setActiveSection(id);
      const navHeight = document.getElementById('landing-navbar')?.offsetHeight || 80;
      const paddingTop = parseFloat(window.getComputedStyle(element).paddingTop) || 0;
      const contentGap = 12;
      const elementTop = element.getBoundingClientRect().top + window.scrollY;
      const offsetPosition = Math.max(0, elementTop + Math.max(0, paddingTop - contentGap) - navHeight);

      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });
    }
  };

  const navLinks = [
    {
      name: 'Trang chủ',
      id: 'hero',
      onClick: () => { navigate('/'); scrollToTop(); },
      isActive: location.pathname === '/' && activeSection === 'hero',
      hasDropdown: false
    },
    {
      name: 'Giải pháp',
      id: 'solutions',
      onClick: () => scrollToId('solutions'),
      isActive: location.pathname === '/' && activeSection === 'solutions',
      hasDropdown: false
    },
    {
      name: 'Tính năng',
      id: 'features',
      onClick: () => scrollToId('features'),
      isActive: location.pathname === '/' && activeSection === 'features',
      hasDropdown: false
    },
    {
      name: 'Sự kiện',
      id: 'events',
      onClick: () => scrollToId('events'),
      isActive: location.pathname.startsWith('/events') || (location.pathname === '/' && activeSection === 'events'),
      hasDropdown: false
    },
    {
      name: 'Quy trình',
      id: 'workflow',
      onClick: () => scrollToId('workflow'),
      isActive: location.pathname === '/' && activeSection === 'workflow',
      hasDropdown: false
    },
  ];

  return (
    <>
      <nav id="landing-navbar" className={`fixed top-0 left-0 w-full z-50 transition-all duration-500 ${isScrolled
        ? 'bg-white/90 backdrop-blur-xl border-b border-slate-200/60 shadow-[0_8px_30px_rgba(0,0,0,0.04)] py-2.5'
        : 'bg-white border-b border-slate-50 py-2'
        }`}>
        <div className="max-w-7.5xl mx-auto px-6 md:px-15 flex items-center justify-between">

          {/* Brand Logo - Click to Navigate Home */}
          <div
            className="cursor-pointer group flex items-center"
            onClick={() => { navigate('/'); scrollToTop(); }}
          >
            <img
              src={logo}
              alt="Prestige Planner"
              className="h-9 md:h-15 w-auto object-contain transition-all duration-300 group-hover:scale-[1.05]"
            />
          </div>

          {/* Desktop Menu */}
          <div className="hidden lg:flex items-center gap-10">
            {navLinks.map((link) => (
              <div
                key={link.name}
                className="flex items-center gap-1 group cursor-pointer relative py-2"
                onClick={link.onClick}
              >
                <span className={`text-[15px] font-body font-medium transition-all duration-300 ${link.isActive ? 'text-[#e4322a]' : 'text-slate-700 hover:text-[#e4322a]'}`}>
                  {link.name}
                </span>
                {link.hasDropdown && (
                  <span className={`material-symbols-outlined text-[18px] transition-all duration-300 ${link.isActive ? 'text-[#e4322a]' : 'text-slate-400 group-hover:text-[#e4322a] group-hover:rotate-180'}`}>
                    expand_more
                  </span>
                )}
                {/* Subtle underline */}
                <div className={`absolute bottom-0 left-0 h-[2px] bg-[#e4322a] transition-all duration-300 ${link.isActive ? 'w-full' : 'w-0 group-hover:w-full'}`}></div>
              </div>
            ))}
          </div>

          {/* Action Buttons / User Profile */}
          <div className="flex items-center gap-4">
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                  className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-slate-50/80 hover:bg-slate-100 px-2 py-1.5 transition-all duration-200 cursor-pointer shadow-xs group"
                  aria-expanded={isProfileMenuOpen}
                  aria-label="Menu tài khoản"
                >
                  {/* Round Avatar */}
                  <div className="relative shrink-0">
                    {user?.avatar ? (
                      <img
                        src={user.avatar}
                        alt={user?.fullName || 'Avatar'}
                        className="h-9 w-9 rounded-full object-cover ring-2 ring-white shadow-xs"
                      />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#e4322a] to-[#ff6b52] text-xs font-bold text-white shadow-xs ring-2 ring-white">
                        {getInitials(user?.fullName)}
                      </div>
                    )}
                    <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                  </div>

                  {/* User name & role label */}
                  <div className="hidden sm:block text-left pr-1">
                    <div className="font-semibold text-slate-800 text-xs sm:text-sm leading-tight max-w-[130px] truncate">
                      {user?.fullName || 'Tài khoản'}
                    </div>
                    <div className="text-[11px] text-slate-500 leading-tight">
                      {getRoleLabel(user?.role)}
                    </div>
                  </div>

                  {/* Dropdown Chevron */}
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 group-hover:text-slate-600 transition-transform duration-200 ${
                      isProfileMenuOpen ? 'rotate-180 text-[#e4322a]' : ''
                    }`}
                  />
                </button>

                {/* Floating Dropdown Menu */}
                {isProfileMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsProfileMenuOpen(false)}
                    />
                    <div className="absolute right-0 z-50 mt-2.5 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl animate-fade-in origin-top-right">
                      {/* Dropdown Header: User Info */}
                      <div className="flex items-center gap-3 border-b border-slate-100 pb-3 px-1">
                        {user?.avatar ? (
                          <img
                            src={user.avatar}
                            alt={user?.fullName || 'Avatar'}
                            className="h-12 w-12 rounded-full object-cover shadow-sm ring-2 ring-slate-100 shrink-0"
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#e4322a] to-[#ff6b52] font-bold text-white shadow-md text-base shrink-0">
                            {getInitials(user?.fullName)}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-slate-800 truncate text-sm">
                            {user?.fullName || 'Người dùng'}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {user?.email || 'user@prestigeplanner.com'}
                          </div>
                          <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-600 border border-emerald-100">
                            <Check className="h-3 w-3" />
                            <span>{getRoleLabel(user?.role)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Action Items */}
                      <div className="mt-2 space-y-1">
                        {/* Trang cá nhân */}
                        <button
                          type="button"
                          onClick={() => {
                            setIsProfileMenuOpen(false);
                            setIsProfileModalOpen(true);
                          }}
                          className="w-full flex items-center justify-between rounded-xl p-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-[#e4322a]/5 hover:text-[#e4322a] transition group cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-[#e4322a] group-hover:bg-[#e4322a] group-hover:text-white transition">
                              <User className="h-4 w-4" />
                            </div>
                            <div>
                              <span className="block text-xs font-bold text-slate-800 group-hover:text-[#e4322a]">
                                Trang cá nhân
                              </span>
                              <span className="block text-[10px] font-normal text-slate-400">
                                Xem và chỉnh sửa thông tin cá nhân
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-[#e4322a] transition" />
                        </button>

                        {/* Trang tổng quan */}
                        <button
                          type="button"
                          onClick={() => {
                            setIsProfileMenuOpen(false);
                            navigate(getDashboardPath(user?.role));
                          }}
                          className="w-full flex items-center justify-between rounded-xl p-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 transition group cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition">
                              <LayoutDashboard className="h-4 w-4" />
                            </div>
                            <div>
                              <span className="block text-xs font-bold text-slate-800 group-hover:text-indigo-600">
                                Trang tổng quan
                              </span>
                              <span className="block text-[10px] font-normal text-slate-400">
                                Truy cập không gian làm việc
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-indigo-600 transition" />
                        </button>

                        {/* Cài đặt */}
                        <button
                          type="button"
                          onClick={() => {
                            setIsProfileMenuOpen(false);
                            navigate(getSettingsPath(user?.role));
                          }}
                          className="w-full flex items-center justify-between rounded-xl p-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 transition group cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 group-hover:bg-slate-200 transition">
                              <Settings className="h-4 w-4" />
                            </div>
                            <div>
                              <span className="block text-xs font-bold text-slate-800">
                                Cài đặt
                              </span>
                              <span className="block text-[10px] font-normal text-slate-400">
                                Bảo mật và tùy chọn tài khoản
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-600 transition" />
                        </button>

                        <div className="my-1 border-t border-slate-100" />

                        {/* Đăng xuất */}
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="w-full flex items-center gap-2.5 rounded-xl p-2.5 text-left text-xs font-bold text-red-600 hover:bg-red-50 transition cursor-pointer"
                        >
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600">
                            <LogOut className="h-4 w-4" />
                          </div>
                          <span>Đăng xuất</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                <button
                  onClick={() => navigate('/login')}
                  className="text-[15px] font-body font-bold text-slate-700 hover:text-[#e4322a] transition-all duration-300 px-4 py-2 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Đăng nhập
                </button>
                <button
                  onClick={() => navigate('/signup')}
                  className="bg-[#e4322a] hover:bg-[#cc2d26] text-white px-7 py-2.5 rounded-lg text-[15px] font-headline font-bold transition-all duration-300 shadow-sm active:scale-95 cursor-pointer"
                >
                  Bắt đầu
                </button>
              </>
            )}
          </div>

        </div>
      </nav>

      {/* Profile Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        role={user?.role}
      />
    </>
  );
};

export default LandingNavbar;
