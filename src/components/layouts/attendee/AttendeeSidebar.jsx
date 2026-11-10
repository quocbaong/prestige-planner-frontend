import React, { useState, useEffect, useCallback } from 'react';
import logo from '@/assets/logo.png';
import logoIcon from '@/assets/logo-icon.png';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Calendar,
  Ticket,
  MessageSquare,
  QrCode,
  Star,
  Heart,
  HelpCircle
} from 'lucide-react';
import { useAuth } from '@/stores/useAuth';
import { chatService } from '@/services/core/chatService';

const SidebarItem = ({ icon, label, active = false, isCollapsed = false, badgeCount = 0, onClick }) => (
  <div className="relative group/attendeeitem">
    <button
      type="button"
      onClick={onClick}
      title={isCollapsed ? label : undefined}
      className={`relative w-full flex items-center transition-all duration-200 cursor-pointer rounded-2xl ${
        isCollapsed
          ? 'justify-center p-3 h-12 w-12 mx-auto'
          : 'gap-4 px-5 py-3.5 text-left'
      } ${
        active
          ? 'bg-indigo-50 text-indigo-700 shadow-sm shadow-indigo-100/50 font-extrabold'
          : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900 font-semibold opacity-80 hover:opacity-100'
      }`}
    >
      {React.createElement(icon, {
        className: `w-5 h-5 shrink-0 transition-colors ${
          active ? 'text-indigo-600' : 'text-slate-400 group-hover/attendeeitem:text-slate-600'
        }`,
      })}
      {!isCollapsed && <span className="flex-1 text-[15px] truncate">{label}</span>}
      {badgeCount > 0 && (
        <span
          className={`flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-black ${
            isCollapsed
              ? 'absolute -top-1 -right-1 min-w-[16px] h-4 px-1 border border-white'
              : 'min-w-[20px] h-5 px-1.5'
          }`}
        >
          {badgeCount > 99 ? '99+' : badgeCount}
        </span>
      )}
      {isCollapsed && active && (
        <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-6 bg-indigo-600 rounded-r-full" />
      )}
    </button>

    {isCollapsed && (
      <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-xl backdrop-blur-md opacity-0 pointer-events-none group-hover/attendeeitem:opacity-100 group-hover/attendeeitem:pointer-events-auto transition-all duration-150 whitespace-nowrap z-50 translate-x-1 group-hover/attendeeitem:translate-x-0">
        {label}
        <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-4 border-transparent border-r-slate-900 dark:border-r-slate-800" />
      </div>
    )}
  </div>
);

const AttendeeSidebar = ({ isCollapsed = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [chatUnreadCount, setChatUnreadCount] = useState(0);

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
    const initialTimer = setTimeout(fetchChatUnread, 0);
    window.addEventListener('chat:unread-updated', fetchChatUnread);
    return () => {
      clearTimeout(initialTimer);
      window.removeEventListener('chat:unread-updated', fetchChatUnread);
    };
  }, [fetchChatUnread]);

  const isActive = (path) => location.pathname === path;

  return (
    <aside
      className={`h-screen bg-white border-r border-slate-100 flex flex-col pt-4 pb-6 transition-all duration-300 shrink-0 ${
        isCollapsed ? 'w-20 px-2.5' : 'w-64'
      }`}
    >
      {/* Brand Section */}
      <div className={`transition-all duration-300 ${isCollapsed ? 'mb-6 pt-1 flex justify-center' : 'px-6 mb-8'}`}>
        <div
          onClick={() => navigate('/attendee/dashboard')}
          title="Prestige Planner - Tổng quan"
          className="cursor-pointer hover:opacity-85 transition-opacity flex justify-center items-center"
        >
          {isCollapsed ? (
            <div className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center border border-slate-200 shadow-sm hover:scale-105 transition-transform overflow-hidden p-2">
              <img
                src={logoIcon}
                alt="Prestige Planner"
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <img src={logo} alt="Prestige Planner" className="h-14 w-auto object-contain" />
          )}
        </div>
      </div>

      {/* Main Menu */}
      <nav className={`flex-1 space-y-2 no-scrollbar ${isCollapsed ? 'overflow-visible px-1' : 'overflow-y-auto px-4'}`}>
        <SidebarItem
          icon={LayoutDashboard}
          label="Tổng quan"
          active={isActive('/attendee/dashboard')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/dashboard')}
        />
        <SidebarItem
          icon={Calendar}
          label="Sự kiện của tôi"
          active={isActive('/attendee/events')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/events')}
        />
        <SidebarItem
          icon={Ticket}
          label="Vé"
          active={isActive('/attendee/tickets')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/tickets')}
        />
        <SidebarItem
          icon={MessageSquare}
          label="Tin nhắn"
          active={isActive('/attendee/chat')}
          isCollapsed={isCollapsed}
          badgeCount={chatUnreadCount}
          onClick={() => navigate('/attendee/chat')}
        />
        <SidebarItem
          icon={QrCode}
          label="Check-in QR"
          active={isActive('/attendee/qr')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/qr')}
        />
        <SidebarItem
          icon={Star}
          label="Đánh giá"
          active={isActive('/attendee/reviews')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/reviews')}
        />
        <SidebarItem
          icon={Heart}
          label="Sự kiện yêu thích"
          active={isActive('/attendee/favorites')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/favorites')}
        />
        <SidebarItem
          icon={HelpCircle}
          label="Hỗ trợ"
          active={isActive('/attendee/help')}
          isCollapsed={isCollapsed}
          onClick={() => navigate('/attendee/help')}
        />
      </nav>
    </aside>
  );
};

export default AttendeeSidebar;
