import React, { useState, useEffect } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { Bell, Mail, ChevronRight, Settings, User as UserIcon, LogOut, Check, Menu } from 'lucide-react';
import UserProfileModal from '../../modals/UserProfileModal';
import NotificationDropdown from '../../common/NotificationDropdown';
import { useAuth } from '@/stores/useAuth';
import { notificationService } from '@/services/core/notificationService';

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
    const handleNotificationState = () => fetchNotifications();
    window.addEventListener('notification_state_changed', handleNotificationState);
    window.addEventListener('storage', handleNotificationState);
    const interval = setInterval(fetchNotifications, 30000);
    return () => {
      clearTimeout(initialLoad);
      window.removeEventListener('notification_state_changed', handleNotificationState);
      window.removeEventListener('storage', handleNotificationState);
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
      case '/admin/services':
        return (
          <>
            <span className="text-slate-400 font-medium">Hệ thống</span>
            <ChevronRight className="w-3 h-3 text-slate-300" />
            <span className="text-primary font-black uppercase tracking-wider text-sm">Duyệt Dịch Vụ Sàn</span>
          </>
        );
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
            <span className="text-primary font-black uppercase tracking-wider text-sm">Xử lý phản hồi</span>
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
      case '/admin/knowledge':
        return (
          <>
            <span className="text-slate-400 font-medium">Hệ thống</span>
            <ChevronRight className="w-3 h-3 text-slate-300" />
            <span className="text-primary font-black uppercase tracking-wider text-sm">Nguồn tri thức AI</span>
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
      case '/admin/users':
        return (
          <>
            <span className="text-slate-400 font-medium">Hệ thống</span>
            <ChevronRight className="w-3 h-3 text-slate-300" />
            <span className="text-primary font-black uppercase tracking-wider text-sm">Quản lý người dùng</span>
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
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur-xl px-5 py-3.5 sm:px-6 lg:px-8 flex items-center justify-between">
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


          {/* Icons */}
          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              data-notification-trigger="true"
              onClick={() => setIsNotifOpen(!isNotifOpen)}
              className={`relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 transition cursor-pointer ${isNotifOpen ? 'bg-primary/10 text-primary border-primary/20' : ''}`}
              title="Thông báo"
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
              type="button"
              onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
              className="flex items-center gap-3 rounded-full border border-slate-200 bg-slate-50 px-2 py-1.5 hover:bg-slate-100 transition cursor-pointer"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-primary to-blue-500 text-sm font-bold text-white shadow-sm">
                {getInitials(user?.fullName)}
              </div>
              <div className="hidden text-left text-sm md:block pr-1.5">
                <div className="font-semibold text-slate-800 leading-tight">{user?.fullName || 'Quản trị viên'}</div>
                <div className="text-xs text-slate-500">Quản trị viên hệ thống</div>
              </div>
            </button>

            {/* Floating Dropdown Menu */}
            {isProfileMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsProfileMenuOpen(false)} />
                <div className="absolute right-0 z-50 mt-3 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl animate-fade-in">
                  <div className="flex items-center gap-3 border-b border-slate-100 pb-3 px-1">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-primary to-blue-500 font-bold text-white shadow-md text-base">
                      {getInitials(user?.fullName)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-slate-800 truncate">{user?.fullName || 'Quản trị viên'}</div>
                      <div className="text-xs text-slate-500 truncate">{user?.email || 'admin@prestigeplanner.com'}</div>
                      <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-600">
                        <Check className="h-3 w-3" />
                        Đã xác thực
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 space-y-1">
                    {/* Item: Thông tin tài khoản */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        setIsProfileModalOpen(true);
                      }}
                      className="w-full flex items-center justify-between rounded-xl p-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-primary/5 hover:text-primary transition group"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-primary group-hover:bg-primary group-hover:text-white transition">
                          <UserIcon className="h-4 w-4" />
                        </div>
                        <div>
                          <span className="block text-xs font-bold text-slate-800 group-hover:text-primary">Thông tin tài khoản</span>
                          <span className="block text-[10px] font-normal text-slate-400">Xem và chỉnh sửa thông tin</span>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-primary transition" />
                    </button>

                    {/* Item: Cài đặt hệ thống */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        navigate('/admin/settings');
                      }}
                      className="w-full flex items-center justify-between rounded-xl p-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 transition group"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 group-hover:bg-slate-200 transition">
                          <Settings className="h-4 w-4" />
                        </div>
                        <div>
                          <span className="block text-xs font-bold text-slate-800">Cài đặt hệ thống</span>
                          <span className="block text-[10px] font-normal text-slate-400">Bảo mật hệ thống, API, cấu hình</span>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-600 transition" />
                    </button>

                    <div className="my-1 border-t border-slate-100" />

                    {/* Item: Đăng xuất */}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 rounded-xl p-2.5 text-left text-xs font-bold text-red-600 hover:bg-red-50 transition"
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
        </div>
      </header>

      {/* Profile Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        role="ADMIN"
      />
    </>
  );
};

export default Header;
