import React, { useState, useEffect } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { Search, Bell, Mail, ChevronRight, Settings, User as UserIcon, LogOut, Check, Menu } from 'lucide-react';
import UserProfileModal from '../../modals/UserProfileModal';
import NotificationDropdown from '../../common/NotificationDropdown';
import { useAuth } from '../../../stores/useAuth';
import { notificationService } from '../../../services/notificationService';

const Header = ({ onToggleSidebar, isSidebarOpen = true }) => {
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const fetchNotifications = async () => {
    try {
      const response = await notificationService.list();
      setNotifications(response.data || []);
    } catch (error) {
      console.error('Lỗi khi tải thông báo:', error);
    }
  };

  useEffect(() => {
    const initialLoad = setTimeout(fetchNotifications, 0);
    const interval = setInterval(fetchNotifications, 30000);
    return () => {
      clearTimeout(initialLoad);
      clearInterval(interval);
    };
  }, []);

  const unreadCount = notifications.filter(n => n.unread).length;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const getInitials = (name) => {
    if (!name) return 'A';
    const parts = name.trim().split(' ');
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  };

  const getBreadcrumbs = () => {
    switch (location.pathname) {
      case '/admin/broadcast':
        return (
          <>
            <span className="text-slate-400 font-medium">Hệ thống</span>
            <ChevronRight className="w-3 h-3 text-slate-300" />
            <span className="text-primary font-black uppercase tracking-wider text-sm">Phát tin toàn cầu</span>
          </>
        );
      case '/admin/feedback':
        return (
          <>
            <span className="text-slate-400 font-medium">Hệ thống</span>
            <ChevronRight className="w-3 h-3 text-slate-300" />
            <span className="text-primary font-black uppercase tracking-wider text-sm">Kiểm duyệt phản hồi</span>
          </>
        );
      case '/admin/settings':
        return (
          <>
            <span className="text-slate-400 font-medium">Hệ thống</span>
            <ChevronRight className="w-3 h-3 text-slate-300" />
            <span className="text-primary font-black uppercase tracking-wider text-sm">Cấu hình hệ thống</span>
          </>
        );
      case '/admin/events':
        return (
          <>
            <span className="text-slate-400 font-medium">Hệ thống</span>
            <ChevronRight className="w-3 h-3 text-slate-300" />
            <span className="text-primary font-black uppercase tracking-wider text-sm">Quản lý Sự kiện</span>
          </>
        );
      case '/admin/dashboard':
        return (
          <>
            <span className="text-slate-400 font-medium">Bảng điều khiển</span>
            <ChevronRight className="w-3 h-3 text-slate-300" />
            <span className="text-primary font-black uppercase tracking-wider text-sm">Tổng quan</span>
          </>
        );
      default:
        return (
          <>
            <span className="text-slate-400 font-medium">Quản trị</span>
            <ChevronRight className="w-3 h-3 text-slate-300" />
            <span className="text-primary font-black uppercase tracking-wider text-sm">Chi tiết</span>
          </>
        );
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/80 backdrop-blur-xl px-5 py-3.5 sm:px-6 lg:px-8 flex items-center justify-between">
        {/* Title / Breadcrumbs */}
        <div className="flex items-center gap-3 text-sm text-slate-500">
          {onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="p-1.5 hover:bg-slate-100 rounded-xl transition-colors text-slate-600 cursor-pointer"
              title={isSidebarOpen ? "Thu gọn menu" : "Mở rộng menu"}
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="flex items-center gap-2">
            {getBreadcrumbs()}
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-3">
          {/* Search Bar */}
          {!['/admin/broadcast', '/admin/settings'].includes(location.pathname) && (
            <div className="hidden w-[280px] items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-2 text-slate-500 md:flex">
              <Search className="w-4 h-4 shrink-0 text-slate-400" />
              <input
                type="text"
                placeholder={location.pathname === '/admin/feedback' ? "Tìm kiếm phản hồi..." : "Tìm kiếm nhanh..."}
                className="w-full bg-transparent border-none text-sm outline-none placeholder:text-slate-400"
              />
            </div>
          )}

          {/* Icons */}
          <div className="flex items-center gap-2 relative">
            <button
              onClick={() => setIsNotifOpen(!isNotifOpen)}
              className={`relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 transition cursor-pointer ${isNotifOpen ? 'bg-primary/10 text-primary border-primary/20' : ''}`}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[9px] font-black min-w-[16px] h-4 rounded-full flex items-center justify-center px-1 border-2 border-white animate-pulse">
                  {unreadCount}
                </span>
              )}
            </button>

            <NotificationDropdown isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} onNotificationStateChanged={fetchNotifications} />


          </div>

          <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block"></div>

          {/* User Profile */}
          <div className="relative">
            <button
              onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
              className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-slate-50 px-2 py-1.5 hover:bg-slate-100 transition shadow-sm cursor-pointer"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-primary to-indigo-600 text-sm font-bold text-white shadow-sm">
                {getInitials(user?.fullName)}
              </div>
              <div className="hidden text-left text-sm md:block pr-1.5">
                <div className="font-semibold text-slate-800 leading-tight">{user?.fullName || 'Quản trị viên'}</div>
                <div className="text-[11px] text-slate-500">Hệ thống Quản trị</div>
              </div>
            </button>

            {/* Floating Dropdown Menu */}
            {isProfileMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsProfileMenuOpen(false)} />
                <div className="absolute right-0 mt-3 w-72 bg-white rounded-2xl shadow-2xl border border-slate-100 py-3 z-40 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full flex items-center justify-center font-black text-base bg-gradient-to-tr from-primary to-indigo-600 text-white shadow-md">
                      {getInitials(user?.fullName)}
                    </div>
                    <div className="overflow-hidden">
                      <h4 className="text-sm font-bold text-slate-955 truncate">
                        {user?.fullName || 'Quản trị viên'}
                      </h4>
                      <p className="text-xs text-slate-400 truncate">{user?.email}</p>
                      {user?.isVerified && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-600 mt-1 bg-emerald-50 px-2 py-0.5 rounded-full">
                          <Check className="w-3 h-3 text-emerald-600" /> Đã xác thực
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="px-2 py-2 border-b border-slate-100">
                    <button
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        setIsProfileModalOpen(true);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-xl transition-colors"
                    >
                      <UserIcon className="text-slate-400 w-4.5 h-4.5" />
                      <span>Hồ sơ cá nhân</span>
                    </button>
                    <button
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        navigate('/admin/settings');
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-xl transition-colors"
                    >
                      <Settings className="text-slate-400 w-4.5 h-4.5" />
                      <span>Cấu hình hệ thống</span>
                    </button>
                  </div>

                  <div className="px-2 pt-2">
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-rose-50 text-rose-600 text-sm font-bold rounded-xl transition-colors"
                    >
                      <LogOut className="text-rose-500 w-4.5 h-4.5" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Profile Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />
    </>
  );
};

export default Header;
