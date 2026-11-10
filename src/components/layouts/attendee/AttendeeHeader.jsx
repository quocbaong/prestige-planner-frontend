import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { Search, Bell, MessageSquare, User as UserIcon, Settings, LogOut, Check, Menu, ChevronRight } from 'lucide-react';
import NotificationDropdown from '../../common/NotificationDropdown';
import { useAuth } from '@/stores/useAuth';
import UserProfileModal from '../../modals/UserProfileModal';
import { notificationService } from '@/services/core/notificationService';
import { chatService } from '@/services/core/chatService';
import { chatSocket } from '@/services/core/chatSocket';

const AttendeeHeader = ({ onToggleSidebar, isSidebarOpen = true }) => {
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const fetchChatUnread = useCallback(async () => {
    if (!user?.id) return;
    try {
      const count = await chatService.getUnreadCount();
      setChatUnreadCount(count);
    } catch {
      // Ignore if chat-service is temporarily unreachable
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return undefined;
    const releaseSocket = chatSocket.acquire(user.id);
    const initialTimer = setTimeout(fetchChatUnread, 0);
    window.addEventListener('chat:unread-updated', fetchChatUnread);
    return () => {
      clearTimeout(initialTimer);
      window.removeEventListener('chat:unread-updated', fetchChatUnread);
      releaseSocket();
    };
  }, [user?.id, fetchChatUnread]);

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

  const navLinks = [
    { label: 'Sự kiện của tôi', path: '/attendee/events' },
    { label: 'Khám phá sự kiện', path: '/attendee/explore' }
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const getInitials = (name) => {
    if (!name) return 'U';
    const parts = name.trim().split(' ');
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  };

  return (
    <>
      <header className="h-[var(--topbar-height)] border-b border-slate-50 bg-white sticky top-0 z-[100] px-8 flex items-center justify-between">
        {/* Left: Toggle & Search Bar */}
        <div className="flex-1 max-w-[440px] flex items-center gap-3">
          {onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer shrink-0"
              title={isSidebarOpen ? "Thu gọn menu" : "Mở rộng menu"}
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="relative w-full group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-slate-400 group-focus-within:text-indigo-600 transition-all" />
            <input
              type="text"
              placeholder="Tìm kiếm sự kiện..."
              className="w-full bg-slate-50 border-none rounded-2xl py-3 pl-12 pr-4 text-[14px] font-medium text-slate-700 placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-100 transition-all outline-none"
            />
          </div>
        </div>

        {/* Middle: Custom Navigation Links for Attendee Header */}
        <nav className="hidden xl:flex items-center gap-10">
          {navLinks.map((link) => (
            <button
              key={link.label}
              onClick={() => navigate(link.path)}
              className={`text-[14px] font-black tracking-tight transition-all pb-1 border-b-2 ${
                location.pathname === link.path
                ? 'text-indigo-600 border-indigo-600'
                : 'text-slate-400 border-transparent hover:text-slate-600'
              }`}
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Right: Actions */}
        <div className="flex items-center gap-4 sm:gap-6">
          {/* Chat / Support Icon */}
          <button
            type="button"
            onClick={() => navigate('/attendee/chat')}
            className={`p-2 rounded-xl transition-all relative cursor-pointer ${
              location.pathname.startsWith('/attendee/chat')
                ? 'text-indigo-600 bg-indigo-50'
                : 'text-slate-400 hover:bg-slate-50 hover:text-indigo-600'
            }`}
            title="Tin nhắn hỗ trợ sự kiện"
          >
            <MessageSquare className="w-6 h-6" />
            {chatUnreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[9px] font-black min-w-[16px] h-4 rounded-full flex items-center justify-center px-1 border border-white">
                {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
              </span>
            )}
          </button>

          {/* Notification Icon */}
          <div className="relative">
            <button
              type="button"
              data-notification-trigger="true"
              onClick={() => setIsNotifOpen(!isNotifOpen)}
              className={`p-2 rounded-xl transition-all relative cursor-pointer ${isNotifOpen ? 'text-indigo-600 bg-indigo-50' : 'text-slate-400 hover:bg-slate-50'}`}
              title="Thông báo"
            >
              <Bell className="w-6 h-6" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[9px] font-black min-w-[16px] h-4 rounded-full flex items-center justify-center px-1 border border-white animate-pulse">
                  {unreadCount}
                </span>
              )}
            </button>
            <NotificationDropdown isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} onNotificationStateChanged={fetchNotifications} />
          </div>



          {/* User Profile Capsule Trigger and Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
              className="flex items-center gap-3 rounded-full border border-slate-200 bg-slate-50 px-2 py-1.5 hover:bg-slate-100 transition cursor-pointer"
            >
              {/* Custom Avatar with premium initials layout */}
              <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm bg-gradient-to-tr from-indigo-500 to-purple-600 text-white ring-2 ring-indigo-100 group-hover:ring-indigo-300 transition-all overflow-hidden shadow-sm">
                {getInitials(user?.fullName)}
              </div>
              <div className="hidden text-left text-sm md:block pr-1.5">
                <div className="font-semibold text-slate-800 leading-tight">{user?.fullName || 'Người tham gia'}</div>
                <div className="text-xs text-slate-500">
                  {user?.role === 'ATTENDEE' ? 'Thành viên Prestige Planner' : 'Khách mời'}
                </div>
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
                      <div className="font-bold text-slate-800 truncate">{user?.fullName || 'Người tham gia'}</div>
                      <div className="text-xs text-slate-500 truncate">{user?.email || 'attendee@prestigeplanner.com'}</div>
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
                        navigate('/attendee/settings');
                      }}
                      className="w-full flex items-center justify-between rounded-xl p-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 transition group"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 group-hover:bg-slate-200 transition">
                          <Settings className="h-4 w-4" />
                        </div>
                        <div>
                          <span className="block text-xs font-bold text-slate-800">Cài đặt hệ thống</span>
                          <span className="block text-[10px] font-normal text-slate-400">Bảo mật tài khoản, thông báo vé, giao diện</span>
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

      {/* Detailed Profile Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        role="ATTENDEE"
      />
    </>
  );
};

export default AttendeeHeader;
