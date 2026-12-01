import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/stores/useAuth';
import { User, Settings, LogOut, ChevronRight, Check, MessageSquare, Menu } from 'lucide-react';
import UserProfileModal from '../../modals/UserProfileModal';
import NotificationDropdown from '../../common/NotificationDropdown';
import { notificationService } from '@/services/core/notificationService';
import { chatService } from '@/services/core/chatService';
import { chatSocket } from '@/services/core/chatSocket';

const OrganizerHeader = ({ onToggleSidebar, isSidebarOpen = true }) => {
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const [notifications, setNotifications] = useState([]);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const fetchUnreadCount = async () => {
    try {
      const response = await notificationService.list();
      setNotifications(response.data || []);
    } catch (error) {
      console.error('Lỗi khi tải thông báo:', error);
    }
  };

  const fetchChatUnreadCount = async () => {
    try {
      const count = await chatService.getUnreadCount();
      setChatUnreadCount(count);
    } catch {
      // Ignore if chat service is unreachable
    }
  };

  useEffect(() => {
    const initialLoad = setTimeout(() => {
      fetchUnreadCount();
      fetchChatUnreadCount();
    }, 0);
    const handleNotificationState = () => fetchUnreadCount();
    window.addEventListener('notification_state_changed', handleNotificationState);
    window.addEventListener('storage', handleNotificationState);
    // Refresh every 30 seconds for dynamic feel
    const interval = setInterval(() => {
      fetchUnreadCount();
      fetchChatUnreadCount();
    }, 30000);
    const handleChatUnreadUpdated = () => fetchChatUnreadCount();
    window.addEventListener('chat:unread-updated', handleChatUnreadUpdated);
    return () => {
      clearTimeout(initialLoad);
      clearInterval(interval);
      window.removeEventListener('notification_state_changed', handleNotificationState);
      window.removeEventListener('storage', handleNotificationState);
      window.removeEventListener('chat:unread-updated', handleChatUnreadUpdated);
    };
  }, []);

  useEffect(() => {
    if (!user?.id) return undefined;
    return chatSocket.acquire(user.id);
  }, [user?.id]);

  const unreadCount = notifications.filter(n => n.unread).length;

  const getTitle = () => {
    const path = location.pathname;

    // Xử lý tiêu đề cho module Báo cáo với phân cấp
    if (path === '/organizer/reports') return { main: "Báo cáo & Phân tích" };
    if (path === '/organizer/reports/analytics') return { parent: "Báo cáo thống kê", parentPath: "/organizer/reports", child: "Phân tích Chuyên sâu" };
    if (path === '/organizer/reports/templates') return { parent: "Báo cáo thống kê", parentPath: "/organizer/reports", child: "Thư viện Mẫu Báo cáo" };

    // Check for dynamic path /organizer/events/:id/attendees
    if (path.startsWith('/organizer/events/') && path.endsWith('/attendees')) {
      return { main: "Quản lý Sự kiện" };
    }

    const items = [
      { path: "/organizer/dashboard", label: "Tổng quan" },
      { path: "/organizer/events", label: "Quản lý Sự kiện" },
      { path: "/organizer/services", label: "Chợ Dịch Vụ Sự Kiện" },
      { path: "/organizer/chat", label: "Hộp thư & Trao đổi" },
      { path: "/organizer/attendees", label: "Danh sách Khách mời" },
      { path: "/organizer/schedule", label: "Quản lý Dòng thời gian" },
      { path: "/organizer/timeline", label: "Quản lý Lịch trình" },
      { path: "/organizer/finance", label: "Quản lý tài chính" },
      { path: "/organizer/knowledge", label: "Nguồn tri thức AI" },
      { path: "/organizer/settings", label: "Cài đặt Hệ thống" },
      { path: "/organizer/help", label: "Trung tâm Hỗ trợ" },
    ];
    const current = items.find(item => item.path === path || path.startsWith(item.path + '/'));
    return { main: current ? current.label : "Quản lý Sự kiện" };
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };



  const getInitials = (name) => {
    if (!name) return 'PP';
    return name
      .split(' ')
      .filter(Boolean)
      .map(n => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  };

  return (
    <>
      <header className="sticky top-0 z-50 w-full bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl shadow-sm border-b border-slate-200/50">
        <div className="flex items-center justify-between px-8 py-4">
          {/* Page Title / Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            {onToggleSidebar && (
              <button
                type="button"
                onClick={onToggleSidebar}
                className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                title={isSidebarOpen ? "Thu gọn menu" : "Mở rộng menu"}
              >
                <Menu className="h-4 w-4" />
              </button>
            )}

            <div className="flex items-center gap-2 text-sm text-slate-500 min-w-0">
              {getTitle().parent ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigate(getTitle().parentPath)}
                    className="whitespace-nowrap hover:text-primary transition-colors cursor-pointer"
                  >
                    {getTitle().parent}
                  </button>
                  <ChevronRight className="h-4 w-4 shrink-0" />
                  <span className="font-semibold text-primary truncate">
                    {getTitle().child}
                  </span>
                </>
              ) : (
                <>
                  <span className="whitespace-nowrap">Tổng quan</span>
                  <ChevronRight className="h-4 w-4 shrink-0" />
                  <span className="font-semibold text-primary truncate">
                    {getTitle().main === 'Tổng quan' ? 'Bảng điều khiển' : getTitle().main}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Chat Icon Button - Opens Full Screen Chat */}
            <button
              type="button"
              onClick={() => navigate('/organizer/chat')}
              className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-all relative cursor-pointer"
              title="Hộp thư & Trao đổi"
            >
              <MessageSquare className="w-5 h-5 text-slate-600 dark:text-slate-400" />
              {chatUnreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-indigo-600 text-white text-[9px] font-black min-w-[16px] h-4 rounded-full flex items-center justify-center px-1 border border-white">
                  {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2 relative">
              <button
                type="button"
                data-notification-trigger="true"
                onClick={() => setIsNotifOpen(!isNotifOpen)}
                className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-all relative cursor-pointer"
                title="Thông báo"
              >
                <span className="material-symbols-outlined">notifications</span>
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[9px] font-black min-w-[16px] h-4 rounded-full flex items-center justify-center px-1 border border-white animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </button>

              <NotificationDropdown isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} onNotificationStateChanged={fetchUnreadCount} />
            </div>

            {/* User Profile Capsule Trigger and Dropdown */}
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
                  <div className="font-semibold text-slate-800 leading-tight">{user?.fullName || 'Ban Tổ Chức'}</div>
                  <div className="text-xs text-slate-500">Ban tổ chức sự kiện</div>
                </div>
              </button>

              {isProfileMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsProfileMenuOpen(false)} />
                  <div className="absolute right-0 z-50 mt-3 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl animate-fade-in">
                    <div className="flex items-center gap-3 border-b border-slate-100 pb-3 px-1">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-primary to-blue-500 font-bold text-white shadow-md text-base">
                        {getInitials(user?.fullName)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-slate-800 truncate">{user?.fullName || 'Ban Tổ Chức Sự Kiện'}</div>
                        <div className="text-xs text-slate-500 truncate">{user?.email || 'organizer@prestigeplanner.com'}</div>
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
                            <User className="h-4 w-4" />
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
                          navigate('/organizer/settings');
                        }}
                        className="w-full flex items-center justify-between rounded-xl p-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 transition group"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 group-hover:bg-slate-200 transition">
                            <Settings className="h-4 w-4" />
                          </div>
                          <div>
                            <span className="block text-xs font-bold text-slate-800">Cài đặt hệ thống</span>
                            <span className="block text-[10px] font-normal text-slate-400">Thanh toán, vé, thông báo</span>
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
        </div>
      </header>

      {/* Detailed Profile Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        role="ORGANIZER"
      />
    </>
  );
};

export default OrganizerHeader;
